import { useEffect, useRef } from "react";
import axios from "axios";
import Cookies from "js-cookie";

// Unfinished KYC forms are kept on the server (backend kyc/kycDraft.js), so a seller can leave and continue later.
const DRAFT_URL = `${process.env.REACT_APP_BACKEND_URL}/merchant/verfication/manual-kyc/draft`;
const headers = () => ({ Authorization: `Bearer ${Cookies.get("session")}` });

export const loadDraft = async () => {
  try {
    const res = await axios.get(DRAFT_URL, { headers: headers() });
    return res.data && res.data.draft ? res.data.draft : null;
  } catch (_) {
    return null; // the form simply starts empty
  }
};

export const saveDraft = (body) => axios.post(DRAFT_URL, body, { headers: headers() }).catch(() => {});

// Uploads one document straight away; the final submit then uses it without sending it again.
export const uploadDraftDocument = async (field, file) => {
  const fd = new FormData();
  fd.append(field, file);
  const res = await axios.post(`${DRAFT_URL}/document/${field}`, fd, { headers: headers() });
  return res.data.document;
};

export const removeDraftDocument = (field) => axios.post(`${DRAFT_URL}/document/${field}/remove`, {}, { headers: headers() });

// Saves `payload` shortly after it stops changing, and whenever the seller leaves (another page, Back, refresh, closing
// the tab, switching app). Off until `enabled` (the draft has loaded, so an empty form never overwrites it).
// Leaving uses fetch keepalive, so the browser finishes the save after the page is gone; a save that fails on the
// network / server is retried every few seconds; a refusal (4xx: KYC submitted / under review) stops.
// Server only, never the browser's storage: the form holds Aadhaar, PAN and bank numbers.
export function useDraftAutosave(payload, enabled) {
  const json = JSON.stringify(payload);
  const unsaved = useRef(null);
  const lastSaved = useRef(null);
  const retryTimer = useRef(undefined);

  const flush = (leaving = false) => {
    if (unsaved.current === null) return;
    const body = unsaved.current;
    unsaved.current = null;
    clearTimeout(retryTimer.current);
    if (leaving) {
      try {
        fetch(DRAFT_URL, { method: "POST", keepalive: true, headers: { ...headers(), "Content-Type": "application/json" }, body })
          .then((r) => {
            if (r.ok) { lastSaved.current = body; return; }
            if (r.status >= 400 && r.status < 500 && r.status !== 429) return; // refused: KYC submitted / under review
            throw new Error(String(r.status));
          })
          .catch(() => {
            // not finished (page closing, or no keepalive with a CORS pre-check): retried if the page is still here
            if (unsaved.current === null) unsaved.current = body;
            retryTimer.current = setTimeout(() => flush(), 5000);
          });
      } catch (_) { /* very old browser: nothing more to do while the page closes */ }
      return;
    }
    axios.post(DRAFT_URL, JSON.parse(body), { headers: headers() })
      .then(() => { lastSaved.current = body; })
      .catch((err) => {
        const status = err && err.response && err.response.status;
        if (status && status >= 400 && status < 500 && status !== 429) return; // refused: KYC submitted / under review
        if (unsaved.current === null) unsaved.current = body; // newer typing wins; otherwise keep this one
        retryTimer.current = setTimeout(() => flush(), 5000);
      });
  };
  const flushRef = useRef(flush);
  flushRef.current = flush;

  useEffect(() => {
    if (!enabled) {
      unsaved.current = null;
      return undefined;
    }
    if (json === lastSaved.current) return undefined;
    unsaved.current = json;
    const timer = setTimeout(() => flushRef.current(), 700);
    return () => clearTimeout(timer);
  }, [json, enabled]);

  useEffect(() => {
    const onHide = () => flushRef.current(true);
    const onVisibility = () => { if (document.visibilityState === "hidden") flushRef.current(true); };
    window.addEventListener("pagehide", onHide);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      window.removeEventListener("pagehide", onHide);
      document.removeEventListener("visibilitychange", onVisibility);
      clearTimeout(retryTimer.current);
      flushRef.current(); // leaving the KYC page inside the panel: the app keeps running, a normal save is enough
    };
  }, []);
}
