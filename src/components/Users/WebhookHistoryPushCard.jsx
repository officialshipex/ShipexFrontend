import { useCallback, useEffect, useRef, useState } from "react";
import axios from "axios";
import { FiSend, FiSquare, FiRefreshCw } from "react-icons/fi";
import { Notification } from "../../Notification";

/* Admin only (seller profile): push the seller's existing tracking history to their track_update webhook.
   A seller who adds a webhook only gets new scans; this sends every shipped order (with its scans) in the chosen
   dates once. Backend: webhook/webhookResync.js (/webhook-resync/admin/...). */

const API = process.env.REACT_APP_BACKEND_URL;
const errorOf = (err) => err?.response?.data?.message || "Something went wrong";

// Today / N days ago as YYYY-MM-DD in India time
const istDay = (offsetDays = 0) =>
  new Date(Date.now() + 5.5 * 3600 * 1000 - offsetDays * 864e5).toISOString().slice(0, 10);
const fmtDay = (d) => (d ? new Date(d).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric", timeZone: "Asia/Kolkata" }) : "");
const fmtTime = (d) => (d ? new Date(d).toLocaleString("en-IN", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Asia/Kolkata" }) : "");

const STATUS = {
  running: { label: "Running", cls: "bg-blue-50 text-blue-700 border-blue-200" },
  done: { label: "Completed", cls: "bg-green-50 text-green-700 border-green-200" },
  stopped: { label: "Stopped", cls: "bg-gray-50 text-gray-700 border-gray-200" },
  failed: { label: "Stopped with a problem", cls: "bg-red-50 text-red-700 border-red-200" },
};

export default function WebhookHistoryPushCard({ userId }) {
  const [info, setInfo] = useState(null); // { webhooks, job }
  const [from, setFrom] = useState(istDay(30));
  const [to, setTo] = useState(istDay(0));
  const [count, setCount] = useState(null);
  const [busy, setBusy] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const pollRef = useRef(null);

  const load = useCallback(async () => {
    try {
      const res = await axios.get(`${API}/webhook-resync/admin/${userId}`);
      setInfo({ webhooks: res.data.webhooks || [], job: res.data.job || null });
      return res.data.job;
    } catch (err) {
      Notification(errorOf(err), "error");
      return null;
    }
  }, [userId]);

  useEffect(() => { load(); }, [load]);

  // Follow a running job every 3 s
  const running = info?.job?.status === "running";
  useEffect(() => {
    if (!running) return undefined;
    pollRef.current = window.setInterval(load, 3000);
    return () => window.clearInterval(pollRef.current);
  }, [running, load]);

  const datesChanged = (setter) => (e) => { setter(e.target.value); setCount(null); setConfirming(false); };

  const checkOrders = async () => {
    setBusy(true);
    try {
      const res = await axios.get(`${API}/webhook-resync/admin/${userId}/count`, { params: { from, to } });
      setCount(res.data.count);
      setConfirming(false);
    } catch (err) {
      Notification(errorOf(err), "error");
    } finally {
      setBusy(false);
    }
  };

  const start = async () => {
    setBusy(true);
    try {
      const res = await axios.post(`${API}/webhook-resync/admin/${userId}/start`, { from, to });
      Notification(res.data.message, "success");
      setConfirming(false);
      setCount(null);
      await load();
    } catch (err) {
      Notification(errorOf(err), "error");
    } finally {
      setBusy(false);
    }
  };

  const stop = async () => {
    setBusy(true);
    try {
      const res = await axios.post(`${API}/webhook-resync/admin/${userId}/stop`);
      Notification(res.data.message, "success");
      await load();
    } catch (err) {
      Notification(errorOf(err), "error");
    } finally {
      setBusy(false);
    }
  };

  const active = (info?.webhooks || []).filter((w) => w.active);
  const job = info?.job;
  const pct = job && job.total ? Math.min(100, Math.round((job.processed / job.total) * 100)) : 0;

  return (
    <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-3 sm:p-4 w-full">
      <h2 className="flex items-center gap-2 text-[12px] sm:text-[14px] font-[600] text-gray-700 mb-1">
        <FiSend className="text-brand-primary" /> Push tracking history to webhook
      </h2>
      <p className="text-[12px] text-gray-500 mb-3">
        Sends this seller's already-shipped orders, with all their tracking scans, to their tracking webhook once. Use it
        when a seller adds a webhook and asks for their existing orders. New scans are sent automatically anyway.
      </p>

      {info === null ? (
        <p className="text-[12px] text-gray-500">Loading...</p>
      ) : (
        <div className="flex flex-col gap-3">
          {/* Webhooks */}
          <div className="text-[12px]">
            {info.webhooks.length === 0 ? (
              <p className="text-red-600">This seller has no tracking webhook. Ask them to add one first (Settings → Webhook).</p>
            ) : (
              <ul className="flex flex-col gap-1">
                {info.webhooks.map((w) => (
                  <li key={w.webhookId} className="flex items-center gap-2 min-w-0">
                    <span className={`shrink-0 px-2 py-0.5 rounded-full border text-[10px] font-[600] ${w.active ? "bg-green-50 text-green-700 border-green-200" : "bg-gray-50 text-gray-500 border-gray-200"}`}>
                      {w.active ? "Active" : "Off / paused"}
                    </span>
                    <span className="truncate text-gray-700" title={w.url}>{w.url}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {/* Last / current job */}
          {job && (
            <div className="rounded-lg border border-gray-200 p-3 flex flex-col gap-2">
              <div className="flex flex-wrap items-center gap-2 text-[12px]">
                <span className={`px-2 py-0.5 rounded-full border text-[10px] font-[600] ${STATUS[job.status]?.cls || ""}`}>{STATUS[job.status]?.label || job.status}</span>
                <span className="text-gray-600">
                  Orders shipped {fmtDay(job.from)} – {fmtDay(job.to)} · started {fmtTime(job.startedAt)}
                  {job.requestedBy ? ` by ${job.requestedBy}` : ""}
                </span>
              </div>
              <div className="w-full h-2 rounded-full bg-gray-100 overflow-hidden">
                <div className="h-full bg-brand-primary transition-all" style={{ width: `${pct}%` }} />
              </div>
              <p className="text-[12px] text-gray-600">
                {job.processed} of {job.total} orders sent · {job.delivered} delivered
                {job.failed ? <span className="text-red-600"> · {job.failed} failed (retried automatically when possible)</span> : null}
              </p>
              {job.lastError && <p className="text-[12px] text-red-600">{job.lastError}</p>}
              {running && (
                <button type="button" onClick={stop} disabled={busy} className="self-start flex items-center gap-1 px-3 py-2 rounded-lg border border-red-200 text-red-600 hover:bg-red-50 text-[12px] font-[600] disabled:opacity-50">
                  <FiSquare /> Stop
                </button>
              )}
            </div>
          )}

          {/* New push */}
          {!running && active.length > 0 && (
            <div className="flex flex-col gap-2">
              <div className="flex flex-wrap items-end gap-2">
                <label className="flex flex-col text-[11px] text-gray-500 font-[600]">
                  Shipped from
                  <input type="date" value={from} max={to} onChange={datesChanged(setFrom)} className="mt-1 h-9 px-2 border border-gray-300 rounded-lg text-[12px] text-gray-700" />
                </label>
                <label className="flex flex-col text-[11px] text-gray-500 font-[600]">
                  Shipped to
                  <input type="date" value={to} min={from} max={istDay(0)} onChange={datesChanged(setTo)} className="mt-1 h-9 px-2 border border-gray-300 rounded-lg text-[12px] text-gray-700" />
                </label>
                <button type="button" onClick={checkOrders} disabled={busy || !from || !to} className="h-9 flex items-center gap-1 px-3 rounded-lg border border-gray-300 bg-white text-gray-700 hover:bg-gray-50 text-[12px] font-[600] disabled:opacity-50">
                  <FiRefreshCw className={busy ? "animate-spin" : ""} /> Check orders
                </button>
              </div>

              {count !== null && count === 0 && <p className="text-[12px] text-gray-500">No shipped orders with tracking in these dates.</p>}
              {count !== null && count > 0 && !confirming && (
                <button type="button" onClick={() => setConfirming(true)} className="self-start px-3 py-2 rounded-lg bg-brand-primary text-white text-[12px] font-[600]">
                  Push {count} order{count === 1 ? "" : "s"}
                </button>
              )}
              {count > 0 && confirming && (
                <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 flex flex-col gap-2">
                  <p className="text-[12px] text-amber-800">
                    {count} order{count === 1 ? "" : "s"} will be sent to {active.length} webhook{active.length === 1 ? "" : "s"} (about {Math.max(1, Math.ceil(count / 300))} min).
                    Orders already sent earlier are sent again; the seller's system should treat a repeat as an update.
                  </p>
                  <div className="flex gap-2">
                    <button type="button" onClick={start} disabled={busy} className="px-3 py-2 rounded-lg bg-brand-primary text-white text-[12px] font-[600] disabled:opacity-50">
                      {busy ? "Starting..." : "Yes, push now"}
                    </button>
                    <button type="button" onClick={() => setConfirming(false)} disabled={busy} className="px-3 py-2 rounded-lg border border-gray-300 bg-white text-gray-700 text-[12px] font-[600]">
                      Cancel
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
