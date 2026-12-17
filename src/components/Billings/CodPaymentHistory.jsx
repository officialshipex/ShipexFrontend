import { appConfirm } from "../../Common/AppDialog";
import { useState } from "react";
import axios from "axios";
import Cookies from "js-cookie";
import { History, RotateCcw, X } from "lucide-react";

// COD remittance payment trail (admin only).
//  - PaidByLine / PaymentHistoryModal: who marked a remittance Paid, when, how, with which UTR, and every step before
//    (put in a bank file, cancelled, bank failed/returned, reopened). Backend: remittanceData.paymentHistory.
//  - ReopenRemittanceModal: a Paid remittance whose money did NOT reach the seller (bank returned it, or it was
//    marked Paid by mistake) goes back to Pending so it can be paid again. Always previewed first.
//    Backend: POST /cod/reopenPaidRemittance (COD/cod.controller.js reopenPaidRemittance). Brand colours: brand-*.

const ACTION_LABEL = {
  exported: "Put in a bank file",
  export_cancelled: "Bank file cancelled",
  bank_failed: "Bank: failed / returned",
  paid: "Marked Paid",
  wallet_adjusted: "Adjusted to wallet",
  returned: "Reopened — money not received",
};
const VIA_LABEL = {
  transfer_cod: "Transfer COD (UTR typed by hand)",
  excel_upload: "Excel remittance upload",
  bank_response: "Bank response file",
  wallet_adjustment: "Wallet adjustment",
};
const ACTION_COLOR = {
  paid: "text-brand-primary",
  returned: "text-red-600",
  bank_failed: "text-red-600",
  export_cancelled: "text-amber-600",
};

const inr = (n) => `₹${Number(n || 0).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const when = (d) =>
  d ? new Date(d).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }) : "—";
const who = (b) => (b?.name ? `${b.name}${b.kind ? ` (${b.kind})` : ""}` : "not recorded");

// Small line under the status: "by Ravi" + History link.
export function PaidByLine({ row, onOpen }) {
  const hasHistory = (row?.paymentHistory?.length || 0) > 0;
  if (row?.status !== "Paid" && !hasHistory) return null;
  return (
    <div className="mt-1 text-[10px] text-gray-500 leading-tight">
      {row.status === "Paid" && (
        <div className="truncate max-w-[150px]" title={row.paidAt ? when(row.paidAt) : ""}>
          by {row.paidBy?.name || <span className="italic">not recorded</span>}
        </div>
      )}
      <button onClick={(e) => { e.stopPropagation(); onOpen(); }} className="text-blue-600 hover:underline inline-flex items-center gap-0.5">
        <History className="w-3 h-3" />History
      </button>
    </div>
  );
}

export function PaymentHistoryModal({ row, onClose }) {
  const steps = row?.paymentHistory || [];
  const seller = `${row?.user?.name || "Seller"} (${row?.user?.userId ?? "—"})`;
  return (
    <div className="fixed inset-0 z-[1000] flex items-end sm:items-center justify-center bg-black/40 backdrop-blur-sm" onClick={onClose}>
      <div className="bg-white w-full sm:w-[520px] rounded-t-2xl sm:rounded-lg shadow-lg max-h-[90vh] flex flex-col overflow-hidden" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-start justify-between gap-3 px-5 py-4 border-b border-gray-100">
          <div className="min-w-0">
            <h3 className="text-[14px] sm:text-[16px] font-bold text-gray-700 flex items-center gap-2"><History className="w-4 h-4 text-brand-primary" />Payment history — {row?.remittanceId}</h3>
            <p className="text-[11px] sm:text-[12px] text-gray-500 mt-0.5 truncate">{seller}</p>
          </div>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-700"><X className="w-4 h-4" /></button>
        </div>
        <div className="px-5 py-4 overflow-y-auto flex flex-col gap-3 text-[12px]">
          <div className="rounded-lg bg-gray-50 border border-gray-200 px-3 py-2 grid grid-cols-[110px_1fr] gap-y-1">
            <span className="text-gray-500">Status</span><span className="font-bold text-gray-700">{row?.status}</span>
            <span className="text-gray-500">UTR</span><span className="font-bold text-gray-700 break-all">{row?.utr || "—"}</span>
            {row?.status === "Paid" && (
              <>
                <span className="text-gray-500">Marked Paid by</span><span className="font-bold text-gray-700">{who(row.paidBy)}</span>
                <span className="text-gray-500">When</span><span className="text-gray-700">{when(row.paidAt)}</span>
                <span className="text-gray-500">How</span><span className="text-gray-700">{row.paidVia ? (VIA_LABEL[row.paidVia] || row.paidVia) : "—"}</span>
              </>
            )}
          </div>
          {steps.length === 0 ? (
            <p className="text-gray-400 text-center py-4">No steps recorded. Payments made before 17 Dec 2026 did not record who did them.</p>
          ) : (
            <ol className="relative border-l-2 border-gray-200 ml-2 flex flex-col gap-3">
              {steps.map((s, i) => (
                <li key={i} className="pl-4 relative">
                  <span className="absolute -left-[7px] top-1 w-3 h-3 rounded-full bg-white border-2 border-gray-300" />
                  <div className={`font-bold ${ACTION_COLOR[s.action] || "text-gray-700"}`}>{ACTION_LABEL[s.action] || s.action}{s.amount !== undefined && s.amount !== null ? ` · ${inr(s.amount)}` : ""}</div>
                  <div className="text-[11px] text-gray-500">{when(s.at)} · {who(s.by)}</div>
                  {(s.utr || s.reference || s.batchId) && (
                    <div className="text-[11px] text-gray-600 break-all">
                      {s.utr ? `UTR ${s.utr}` : ""}{s.reference ? `${s.utr ? " · " : ""}Bank ref ${s.reference}` : ""}{s.batchId ? `${s.utr || s.reference ? " · " : ""}${s.batchId}` : ""}
                    </div>
                  )}
                  {s.note && <div className="text-[11px] text-gray-600">{s.note}</div>}
                </li>
              ))}
            </ol>
          )}
        </div>
      </div>
    </div>
  );
}

export function ReopenRemittanceModal({ remittanceId, seller, onClose, onDone }) {
  const REACT_APP_BACKEND_URL = process.env.REACT_APP_BACKEND_URL;
  const headers = { authorization: `Bearer ${Cookies.get("session")}` };
  const [kind, setKind] = useState("bank_returned");
  const [reference, setReference] = useState("");
  const [note, setNote] = useState("");
  const [preview, setPreview] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const changeKind = (k) => { setKind(k); setPreview(null); setError(""); };

  const check = async () => {
    setBusy(true);
    setError("");
    try {
      const res = await axios.post(`${REACT_APP_BACKEND_URL}/cod/reopenPaidRemittance`, { remittanceId, kind, preview: true }, { headers });
      setPreview(res.data);
    } catch (e) {
      setPreview(null);
      setError(e?.response?.data?.message || "Could not check this remittance.");
    } finally {
      setBusy(false);
    }
  };

  const canSubmit = !!preview && note.trim().length >= 5 && (kind === "not_paid" || reference.trim().length >= 4) && !busy;

  const submit = async () => {
    if (!preview || !canSubmit) return;
    const ok = await appConfirm(
      `Put ${preview.items.length} remittance(s) of ${preview.seller} back to PENDING?\n\n` +
      `${preview.items.map((i) => `• ${i.remittanceId}: ₹${Number(i.amount).toFixed(2)}`).join("\n")}\nTotal ₹${Number(preview.total).toFixed(2)}\n\n` +
      `UTR ${preview.utr || "—"} will be removed from them (kept in their history). ${kind === "bank_returned" ? "The bank returned it, so this UTR is then blocked for every seller." : "It is released, so the seller it really belongs to can still use it."}\n` +
      "Do this ONLY after checking the bank statement: the money did not reach the seller.",
      { title: "Back to Pending?", tone: "danger", confirmText: "Yes, back to Pending" }
    );
    if (!ok) return;
    setBusy(true);
    setError("");
    try {
      const res = await axios.post(
        `${REACT_APP_BACKEND_URL}/cod/reopenPaidRemittance`,
        { remittanceId, kind, reference: reference.trim(), note: note.trim() },
        { headers }
      );
      onDone(res.data?.message || "Remittance back to Pending.");
    } catch (e) {
      setError(e?.response?.data?.message || "Could not reopen the remittance.");
    } finally {
      setBusy(false);
    }
  };

  const option = (k, title, text) => (
    <label className={`flex gap-2 items-start rounded-lg border px-3 py-2 cursor-pointer ${kind === k ? "border-brand-primary bg-brand-secondary/10" : "border-gray-200"}`}>
      <input type="radio" checked={kind === k} onChange={() => changeKind(k)} className="mt-0.5" />
      <span><b>{title}</b><br /><span className="text-gray-500">{text}</span></span>
    </label>
  );

  return (
    <div className="fixed inset-0 z-[1000] flex items-end sm:items-center justify-center bg-black/40 backdrop-blur-sm" onClick={busy ? undefined : onClose}>
      <div className="bg-white w-full sm:w-[520px] rounded-t-2xl sm:rounded-lg shadow-lg max-h-[90vh] flex flex-col overflow-hidden" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-start justify-between gap-3 px-5 py-4 border-b border-gray-100">
          <div className="min-w-0">
            <h3 className="text-[14px] sm:text-[16px] font-bold text-gray-700 flex items-center gap-2"><RotateCcw className="w-4 h-4 text-red-500" />Money not received — {remittanceId}</h3>
            <p className="text-[11px] sm:text-[12px] text-gray-500 mt-0.5 truncate">{seller}</p>
          </div>
          <button onClick={onClose} disabled={busy} className="text-gray-400 hover:text-gray-700"><X className="w-4 h-4" /></button>
        </div>
        <div className="px-5 py-4 overflow-y-auto flex flex-col gap-3 text-[12px]">
          <p className="text-gray-600">This remittance is <b>Paid</b> in the system but the seller did not get the money. It goes back to <b>Pending</b> so it can be paid again. Check the bank statement first.</p>
          {option("bank_returned", "The bank returned it", "e.g. \"NEFT RETURN … incorrect account number\". All remittances paid with the same UTR come back with it.")}
          {option("not_paid", "Marked Paid by mistake", "No money was sent for it, or a wrong UTR was entered. Only this remittance.")}

          {!preview ? (
            <button onClick={check} disabled={busy} className="h-9 rounded-lg border border-brand-primary text-brand-primary font-bold disabled:opacity-50">
              {busy ? "Checking…" : "Check what will change"}
            </button>
          ) : (
            <div className="rounded-lg border border-gray-200 bg-gray-50 px-3 py-2">
              <div className="text-[10px] font-bold uppercase tracking-wider text-gray-500 mb-1">Will go back to Pending</div>
              {preview.items.map((i) => (
                <div key={i.remittanceId} className="flex justify-between"><span>{i.remittanceId}</span><span className="font-bold">₹{Number(i.amount).toFixed(2)}</span></div>
              ))}
              <div className="flex justify-between border-t border-gray-200 mt-1 pt-1 font-bold"><span>Total</span><span>₹{Number(preview.total).toFixed(2)}</span></div>
              <div className="text-[11px] text-gray-500 mt-1 break-all">UTR now on it: {preview.utr || "—"}</div>
            </div>
          )}

          {preview && (
            <>
              {kind === "bank_returned" && (
                <input value={reference} onChange={(e) => setReference(e.target.value)} maxLength={60}
                  placeholder="Bank reference of the returned credit (e.g. S16304608)"
                  className="h-9 px-3 rounded-lg border border-gray-200 focus:outline-none focus:border-brand-primary" />
              )}
              <textarea value={note} onChange={(e) => setNote(e.target.value)} maxLength={300} rows={2}
                placeholder="What was checked (e.g. 10 Dec statement: NEFT return, incorrect account number)"
                className="px-3 py-2 rounded-lg border border-gray-200 focus:outline-none focus:border-brand-primary resize-none" />
            </>
          )}
          {error && <p className="text-red-600">{error}</p>}
        </div>
        <div className="px-5 py-3 border-t border-gray-100 flex justify-end gap-2">
          <button onClick={onClose} disabled={busy} className="h-9 px-4 rounded-lg border border-gray-200 text-gray-600 text-[12px] font-bold">Close</button>
          <button onClick={submit} disabled={!canSubmit} className="h-9 px-4 rounded-lg bg-red-600 text-white text-[12px] font-bold disabled:opacity-40">
            {busy && preview ? "Saving…" : `Back to Pending${preview ? ` (₹${Number(preview.total).toFixed(2)})` : ""}`}
          </button>
        </div>
      </div>
    </div>
  );
}
