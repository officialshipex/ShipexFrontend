import { appConfirm } from "../../Common/AppDialog";
import React, { useCallback, useEffect, useState } from "react";
import axios from "axios";
import { useNavigate } from "react-router-dom";
import { FiSearch, FiX, FiRefreshCw, FiSend, FiUserCheck, FiLock, FiExternalLink, FiChevronLeft, FiChevronRight, FiDownload } from "react-icons/fi";
import * as XLSX from "xlsx";
import { Notification } from "../../Notification";
import { money2 } from "../../utils/money";

/* Finance → Wallet Recovery (backend walletRecovery/), the company's own sellers.
   Sellers whose wallet dues their pending COD cannot cover:
     prepaid  → the whole negative balance is due;  postpaid → only the part beyond the credit limit;
     due now  = that amount − pending COD (to be remitted + initiated − recovery due).
   Cases open / update / resolve by themselves from the real wallets. Staff send reminders, assign, add notes and
   close a case with a reason. Phase 1 lists the in-transit shipments; holding them comes in Phase 2.
   Never answer a refusal with a 403 here: this panel signs the user out on any 403 (the backend uses 409). */

const API = process.env.REACT_APP_BACKEND_URL;
const LIMIT = 20;
const rs = (n) => `₹${money2(n)}`;
const fmt = (d) =>
  d ? new Date(d).toLocaleString("en-IN", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }) : "—";
const fmtDate = (d) => (d ? new Date(d).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" }) : "—");
const errMsg = (e, fallback) => e?.response?.data?.message || fallback;

const STATUS_STYLE = {
  open: "bg-red-50 text-red-700",
  resolved: "bg-green-50 text-green-700",
  closed: "bg-gray-100 text-gray-600",
};
const RESOLUTION_LABEL = { cleared: "Paid / cleared", covered_by_cod: "Covered by pending COD", closed_by_staff: "Closed by staff" };
const PAYMENT_LABEL = { unpaid: "Unpaid", partially_paid: "Partly paid", paid: "Paid" };

/* Excel export of the user list (selected rows, or everything the filters match) */
const exportDateTime = (d) => (d ? new Date(d).toLocaleString("en-IN", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }) : "");
const num2 = (n) => Math.round((Number(n) || 0) * 100) / 100;
function exportCases(rows) {
  const sheet = XLSX.utils.json_to_sheet(rows.map((r) => {
    const main = (r.wallets || []).find((w) => w.kind === "main");
    return {
      "User ID": r.sellerCode ?? "",
      "Name": r.sellerName || "",
      "Company": r.company || "",
      "Email": r.email || "",
      "Phone": r.phone || "",
      "Account type": r.accountType || "",
      "Due now (Rs)": num2(r.recoverable),
      "Owes (Rs)": num2(r.outstanding),
      "Pending COD (Rs)": num2(r.pendingCod?.total),
      "Wallet balance (Rs)": main ? num2(main.balance) : "",
      "Credit limit (Rs)": main ? num2(main.creditLimit) : "",
      "Payment": PAYMENT_LABEL[r.paymentStatus || "unpaid"],
      "Paid since opened (Rs)": num2(r.payments?.total),
      "Notices sent": r.notices?.count || 0,
      "Last notice": exportDateTime(r.notices?.lastAt),
      "Assigned to": r.assignedTo?.name || "",
      "Shipments on hold": r.holds?.onHold || 0,
      "Opened": exportDateTime(r.openedAt),
      "Status": r.status,
      "Outcome": r.status !== "open" && r.resolution ? (RESOLUTION_LABEL[r.resolution] || r.resolution) : "",
    };
  }));
  const book = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(book, sheet, "Wallet Recovery");
  XLSX.writeFile(book, `wallet-recovery-${new Date().toISOString().slice(0, 10)}.xlsx`);
}
const EVENT_LABEL = {
  opened: "Case opened", reopened: "Case reopened", amount_changed: "Amount changed", payment: "Payment received",
  notified: "Notice sent", reminder: "Reminder sent", notify_failed: "Message not sent", assigned: "Assignment",
  note: "Note", resolved: "Resolved", closed: "Closed", account_type: "Account type",
};
const HINT = {
  candidate: { label: "Can be held", style: "bg-amber-50 text-amber-800", tip: "Prepaid and still in transit" },
  cod: { label: "COD", style: "bg-sky-50 text-sky-800", tip: "Its COD pays the dues through the COD run once delivered: holding it delays your own recovery" },
  out_for_delivery: { label: "Out for delivery", style: "bg-gray-100 text-gray-600", tip: "Usually too late to hold" },
};

const btn = "px-3 py-1.5 rounded-lg text-[11px] sm:text-[12px] font-[600] disabled:opacity-50 inline-flex items-center gap-1.5";

// ── Phase 2: shipment holds. A hold / release only counts once the courier confirms it: staff record the courier's
// confirmation (ticket / email / panel reference); the backend refuses a confirmation without one.
const ACTIVE_HOLD = ["hold_requested", "on_hold", "release_requested"];
const HOLD_LABEL = {
  hold_requested: "Hold requested", on_hold: "On hold", hold_failed: "Courier refused", cancelled: "Withdrawn",
  release_requested: "Release requested", released: "Released", ended: "Ended",
};
const HOLD_STYLE = {
  hold_requested: "bg-amber-50 text-amber-800", on_hold: "bg-red-100 text-red-800", hold_failed: "bg-gray-100 text-gray-600",
  cancelled: "bg-gray-100 text-gray-600", release_requested: "bg-sky-50 text-sky-800", released: "bg-green-100 text-green-800", ended: "bg-gray-100 text-gray-600",
};
const HOLD_EVENT_LABEL = {
  requested: "Requested", confirmed: "Courier confirmed the hold", failed: "Courier refused", cancelled: "Withdrawn",
  release_requested: "Release requested", released: "Courier confirmed the release", ended: "Ended", note: "Note",
};
const MODES = {
  confirm: { label: "Courier confirmed", title: "The courier confirmed the hold", field: "Courier confirmation", placeholder: "Ticket no. / email subject / panel reference", url: "confirm", button: "Mark on hold", needsRef: true },
  fail: { label: "Courier refused", title: "The courier could not hold it", field: "What the courier said", placeholder: "e.g. already out for delivery", url: "fail", button: "Record refusal", danger: true },
  cancel: { label: "Withdraw", title: "Withdraw this hold request", field: "Note (optional)", placeholder: "e.g. picked by mistake", url: "cancel", button: "Withdraw", danger: true },
  release: { label: "Release now", title: "Release this shipment now", field: "Why", placeholder: "e.g. seller promised to pay today", url: "release", button: "Request release" },
  confirmRelease: { label: "Courier released it", title: "The courier confirmed the release", field: "Courier confirmation", placeholder: "Ticket no. / email subject / panel reference", url: "confirm-release", button: "Mark released", needsRef: true },
};

function HoldActions({ hold, canEdit, onDone }) {
  const [mode, setMode] = useState("");
  const [text, setText] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  if (!canEdit) return null;
  const options = hold.status === "hold_requested" ? ["confirm", "fail", "cancel"] : hold.status === "on_hold" ? ["release"] : hold.status === "release_requested" ? ["confirmRelease"] : [];
  if (!options.length) return null;
  const m = mode ? MODES[mode] : null;

  const submit = async () => {
    setBusy(true);
    try {
      const body = m.needsRef ? { reference: text.trim(), note: note.trim() } : mode === "cancel" ? { note: text.trim() } : { reason: text.trim() };
      const res = await axios.post(`${API}/wallet-recovery/admin/holds/${hold._id}/${m.url}`, body);
      Notification(res.data?.message || "Done", "success");
      setMode(""); setText(""); setNote("");
      onDone();
    } catch (e) {
      Notification(errMsg(e, "Could not do that. Please try again."), "error");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mt-2">
      <div className="flex flex-wrap gap-1.5">
        {options.map((o) => (
          <button key={o} type="button" onClick={() => { setMode(mode === o ? "" : o); setText(""); setNote(""); }}
            className={`${btn} border ${mode === o ? "bg-gray-800 text-white border-gray-800" : MODES[o].danger ? "border-red-200 text-red-700 bg-white" : "border-gray-300 text-gray-700 bg-white"}`}>
            {MODES[o].label}
          </button>
        ))}
      </div>
      {m && (
        <div className="mt-2 rounded-lg border bg-gray-50 p-2">
          <div className="text-[11px] sm:text-[12px] font-[600] text-gray-800">{m.title}</div>
          <label className="block mt-1 text-[10px] text-gray-500">{m.field}
            <input value={text} onChange={(e) => setText(e.target.value.slice(0, m.needsRef ? 200 : 500))} placeholder={m.placeholder}
              className="mt-0.5 w-full border border-gray-300 rounded-lg px-2 py-1 text-[12px] focus:outline-none focus:ring-2 focus:ring-brand-primary" />
          </label>
          {m.needsRef && (
            <label className="block mt-1 text-[10px] text-gray-500">Note (optional)
              <input value={note} onChange={(e) => setNote(e.target.value.slice(0, 500))} placeholder="Who confirmed, anything to remember"
                className="mt-0.5 w-full border border-gray-300 rounded-lg px-2 py-1 text-[12px] focus:outline-none focus:ring-2 focus:ring-brand-primary" />
            </label>
          )}
          <div className="mt-2 flex gap-2">
            <button type="button" disabled={busy || text.trim().length < (mode === "cancel" ? 0 : 3)} onClick={submit}
              className={`${btn} text-white ${m.danger ? "bg-red-700" : "bg-brand-primary"}`}>{busy ? "Saving…" : m.button}</button>
            <button type="button" onClick={() => setMode("")} className={`${btn} border border-gray-300 text-gray-700 bg-white`}>Cancel</button>
          </div>
        </div>
      )}
    </div>
  );
}

function HoldCard({ hold, canEdit, onDone, showSeller, onOpenCase }) {
  const [open, setOpen] = useState(false);
  return (
    <div className={`rounded-lg border p-2.5 bg-white ${hold.overdue ? "border-red-300" : ""}`}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5 flex-wrap">
            <span className="text-[12px] font-[700] text-gray-800">{hold.awb || "—"}</span>
            <span className={`px-2 py-0.5 rounded-full text-[10px] font-[600] ${HOLD_STYLE[hold.status]}`}>{HOLD_LABEL[hold.status]}</span>
            {hold.overdue && <span className="px-2 py-0.5 rounded-full text-[10px] font-[600] bg-red-600 text-white">Held {hold.heldDays} days</span>}
            {hold.payment === "COD" && <span className="px-2 py-0.5 rounded-full text-[10px] font-[600] bg-sky-50 text-sky-800">COD</span>}
          </div>
          <div className="text-[10px] sm:text-[11px] text-gray-500">
            Order {hold.orderId} · {rs(hold.value)} · {hold.courier || "Courier"}
            {hold.provider && <span className="text-gray-400"> · booked via {hold.provider}{hold.courierAccountName ? ` (${hold.courierAccountName})` : ""}</span>}
          </div>
          {showSeller && hold.case && (
            <div className="text-[10px] sm:text-[11px] text-gray-700">
              {hold.case.sellerName}{hold.case.sellerCode ? ` · ID ${hold.case.sellerCode}` : ""}{hold.case.company ? ` · ${hold.case.company}` : ""}
              <span className="text-gray-400"> · case {hold.case.status}{hold.case.status === "open" ? `, due ${rs(hold.case.recoverable)}` : ""}</span>
              {onOpenCase && <button type="button" onClick={() => onOpenCase(String(hold.caseId))} className="ml-2 text-brand-primary font-[600]">Open case</button>}
            </div>
          )}
        </div>
        <div className="text-[10px] text-gray-400 text-right leading-relaxed">
          Requested {fmt(hold.requestedAt)}{hold.requestedBy?.name ? ` by ${hold.requestedBy.name}` : ""}
          {hold.heldAt && <><br />On hold {fmt(hold.heldAt)}{hold.holdReference ? ` · ref ${hold.holdReference}` : ""}</>}
          {hold.releaseRequestedAt && <><br />Release asked {fmt(hold.releaseRequestedAt)}</>}
          {hold.releasedAt && <><br />Released {fmt(hold.releasedAt)}{hold.releaseReference ? ` · ref ${hold.releaseReference}` : ""}</>}
        </div>
      </div>
      {hold.status === "release_requested" && hold.releaseReason && <div className="mt-1 text-[10px] sm:text-[11px] text-sky-800">Release: {hold.releaseReason}</div>}
      {["ended", "hold_failed", "cancelled"].includes(hold.status) && hold.endReason && <div className="mt-1 text-[10px] sm:text-[11px] text-gray-600">{hold.endReason}</div>}
      <HoldActions hold={hold} canEdit={canEdit} onDone={onDone} />
      {!!hold.events?.length && (
        <button type="button" onClick={() => setOpen((v) => !v)} className="mt-1.5 text-[10px] sm:text-[11px] font-[600] text-brand-primary">{open ? "Hide steps" : `Steps (${hold.events.length})`}</button>
      )}
      {open && (
        <ol className="mt-1 flex flex-col gap-0.5">
          {hold.events.map((e) => (
            <li key={e._id} className="text-[10px] sm:text-[11px] text-gray-600">
              <span className="font-[600] text-gray-800">{HOLD_EVENT_LABEL[e.type] || e.type}</span> · {fmt(e.at)} · {e.by?.name || "System"}
              {e.reference && <> · ref {e.reference}</>}{e.note && <> — {e.note}</>}
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}

const DESK_TABS = [
  ["todo", "To do with courier"], ["hold_requested", "Holds to place"], ["release_requested", "Releases to do"],
  ["on_hold", "On hold"], ["overdue", "Held too long"], ["done", "Done"], ["all", "All"],
];

function HoldDesk({ summary, canEdit, onOpenCase, onChanged }) {
  const [tab, setTab] = useState("todo");
  const [search, setSearch] = useState("");
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const [reload, setReload] = useState(0);
  const [res, setRes] = useState(null);
  const key = JSON.stringify([tab, query, page, reload]);
  const loading = !res || res.key !== key;

  useEffect(() => {
    const t = setTimeout(() => { setQuery(search.trim()); setPage(1); }, 350);
    return () => clearTimeout(t);
  }, [search]);

  useEffect(() => {
    let alive = true;
    const params = tab === "overdue" ? { overdue: "1" } : { status: tab };
    axios
      .get(`${API}/wallet-recovery/admin/holds`, { params: { ...params, search: query || undefined, page, limit: LIMIT } })
      .then((r) => { if (alive) setRes({ key, rows: r.data.data.rows || [], total: r.data.data.total || 0, error: "" }); })
      .catch((e) => { if (alive) setRes({ key, rows: [], total: 0, error: errMsg(e, "Could not load the hold desk") }); });
    return () => { alive = false; };
  }, [tab, query, page, key]);

  const h = summary?.holds;
  const pages = Math.max(1, Math.ceil((res?.total || 0) / LIMIT));
  return (
    <div>
      <div className="grid grid-cols-2 xl:grid-cols-4 gap-2 mb-3">
        {[
          ["Holds to place", h?.toPlace, "Ask the courier, record its confirmation", "hold_requested"],
          ["On hold", h?.onHold, h ? `Worth ${rs(h.onHoldValue)}` : "", "on_hold"],
          ["Releases to do", h?.toRelease, "Dues paid / case ended — tell the courier", "release_requested"],
          ["Held too long", h?.overdue, `On hold ${summary?.settings.holdAlertDays ?? 5}+ days`, "overdue"],
        ].map(([label, value, hint, t]) => (
          <button key={label} type="button" onClick={() => { setTab(t); setPage(1); }} className={`text-left bg-white rounded-lg border p-3 ${tab === t ? "border-brand-primary" : ""}`}>
            <div className="text-[10px] sm:text-[12px] font-[600] text-gray-500">{label}</div>
            <div className={`text-[16px] sm:text-[20px] font-[700] mt-1 ${t === "overdue" && value > 0 ? "text-red-600" : "text-gray-800"}`}>{summary ? value ?? 0 : "—"}</div>
            <div className="text-[10px] text-gray-400">{hint}</div>
          </button>
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-2 mb-3">
        <div className="inline-flex rounded-lg border bg-white p-0.5 max-w-full overflow-x-auto">
          {DESK_TABS.map(([k, l]) => (
            <button key={k} type="button" onClick={() => { setTab(k); setPage(1); }}
              className={`px-3 py-1 rounded-md text-[11px] sm:text-[12px] font-[600] whitespace-nowrap ${tab === k ? "bg-brand-primary text-white" : "text-gray-600"}`}>{l}</button>
          ))}
        </div>
        <div className="relative w-full sm:w-72">
          <FiSearch className="absolute left-2.5 top-1/2 -translate-y-1/2 text-gray-400" size={14} />
          <input type="text" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search AWB, order, courier, seller"
            className="w-full border border-gray-300 rounded-lg pl-8 pr-3 py-1.5 text-[11px] sm:text-[12px] focus:outline-none focus:ring-2 focus:ring-brand-primary" />
        </div>
      </div>
      {loading ? <div className="p-6 text-center text-gray-400 text-[12px]">Loading…</div>
        : res.error ? <div className="p-6 text-center text-red-600 text-[12px]">{res.error}</div>
        : !res.rows.length ? <div className="p-6 text-center text-gray-400 text-[12px] bg-white rounded-lg border">Nothing here.</div>
        : (
          <div className="flex flex-col gap-2">
            {res.rows.map((hold) => (
              <HoldCard key={hold._id} hold={hold} canEdit={canEdit} showSeller onOpenCase={onOpenCase}
                onDone={() => { setReload((n) => n + 1); onChanged(); }} />
            ))}
          </div>
        )}
      <div className="flex justify-between items-center mt-2">
        <span className="text-[11px] text-gray-500">{res?.total || 0} hold{res?.total === 1 ? "" : "s"}</span>
        <div className="flex items-center gap-2">
          <button type="button" disabled={page <= 1} onClick={() => setPage((p) => p - 1)} aria-label="Previous page" className="p-1.5 rounded border bg-white disabled:opacity-40"><FiChevronLeft /></button>
          <span className="text-[11px] font-[600] text-gray-600">{page} / {pages}</span>
          <button type="button" disabled={page >= pages} onClick={() => setPage((p) => p + 1)} aria-label="Next page" className="p-1.5 rounded border bg-white disabled:opacity-40"><FiChevronRight /></button>
        </div>
      </div>
    </div>
  );
}

function WalletLines({ wallets = [] }) {
  return (
    <div className="flex flex-col gap-0.5">
      {wallets.map((w) => (
        <div key={w.kind} className="text-[10px] sm:text-[11px] whitespace-nowrap">
          <span className="text-gray-400">{w.kind === "cargo" ? "Cargo" : "Wallet"}:</span>{" "}
          <span className={w.balance < 0 ? "text-red-600 font-[600]" : "text-gray-700"}>{rs(w.balance)}</span>
          {w.creditLimit > 0 && <span className="text-gray-400"> · limit {rs(w.creditLimit)}</span>}
        </div>
      ))}
    </div>
  );
}

// staff: admin only (employees cannot assign) — who a case can be assigned to (GET /wallet-recovery/admin/staff)
function CaseDrawer({ id, canEdit, staff, onClose, onChanged }) {
  const navigate = useNavigate();
  const [reload, setReload] = useState(0);
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [ships, setShips] = useState(null);
  const [shipsError, setShipsError] = useState("");
  const [tab, setTab] = useState("shipments");
  const [busy, setBusy] = useState("");
  const [note, setNote] = useState("");
  const [closing, setClosing] = useState(false);
  const [reason, setReason] = useState("");
  // Phase 2: shipments picked for a hold, and this case's holds
  const [picked, setPicked] = useState(new Set());
  const [holdNote, setHoldNote] = useState("");
  const [holdList, setHoldList] = useState(null);
  const [holdsReload, setHoldsReload] = useState(0);

  useEffect(() => {
    let alive = true;
    axios
      .get(`${API}/wallet-recovery/admin/cases/${id}/holds`)
      .then((res) => { if (alive) setHoldList(res.data.data.rows || []); })
      .catch(() => { if (alive) setHoldList([]); });
    return () => { alive = false; };
  }, [id, holdsReload]);

  useEffect(() => {
    let alive = true;
    axios
      .get(`${API}/wallet-recovery/admin/cases/${id}`)
      .then((res) => { if (alive) { setData(res.data.data); setError(""); } })
      .catch((e) => { if (alive) setError(errMsg(e, "Could not load the case")); });
    return () => { alive = false; };
  }, [id, reload]);

  useEffect(() => {
    let alive = true;
    axios
      .get(`${API}/wallet-recovery/admin/cases/${id}/shipments`)
      .then((res) => { if (alive) { setShips(res.data.data); setShipsError(""); setPicked(new Set()); } })
      .catch((e) => { if (alive) setShipsError(errMsg(e, "Could not load the shipments")); });
    return () => { alive = false; };
  }, [id, holdsReload]);

  const holdsChanged = () => { setHoldsReload((n) => n + 1); setReload((n) => n + 1); onChanged(); };

  const requestHolds = async () => {
    const rows = (ships?.rows || []).filter((s) => picked.has(s._id));
    if (!rows.length) return;
    const cod = rows.filter((s) => s.payment === "COD").length;
    const ofd = rows.filter((s) => s.status === "Out for Delivery").length;
    const warn = [
      cod ? `${cod} of them COD: once delivered, their COD pays the dues through the COD run — holding them delays your own recovery.` : "",
      ofd ? `${ofd} out for delivery: usually too late for the courier to hold.` : "",
    ].filter(Boolean).join("\n");
    if (!await appConfirm(`Request a hold on ${rows.length} shipment(s)?${warn ? `\n\n${warn}` : ""}\n\nNext: ask the courier, then record its confirmation on the Holds tab.`)) return;
    const ok = await act("hold", () => axios.post(`${API}/wallet-recovery/admin/cases/${id}/holds`, { orderIds: rows.map((s) => s._id), note: holdNote.trim() }));
    if (ok) { setHoldNote(""); setHoldsReload((n) => n + 1); setTab("holds"); }
  };

  const act = async (key, fn, okText) => {
    setBusy(key);
    try {
      const res = await fn();
      Notification(okText || res?.data?.message || "Done", "success");
      setReload((n) => n + 1);
      onChanged();
      return true;
    } catch (e) {
      Notification(errMsg(e, "Could not do that. Please try again."), "error");
      return false;
    } finally {
      setBusy("");
    }
  };

  const c = data?.case;
  const live = data?.live;
  const drift = !!(c && live && c.status === "open" && Math.abs((live.recoverable || 0) - (c.recoverable || 0)) >= 0.01);
  const assignedId = c?.assignedTo?.id ? String(c.assignedTo.id) : "";
  // the current assignee may have lost access meanwhile: still show them in the list
  const staffOptions = staff && assignedId && !staff.some((s) => s.id === assignedId)
    ? [{ id: assignedId, kind: "employee", name: c?.assignedTo?.name || "Staff", detail: "no longer has access", access: "view" }, ...staff]
    : staff || [];
  const assignTo = (staffId) => {
    const who = staffOptions.find((s) => s.id === staffId);
    act("assign", () => axios.post(`${API}/wallet-recovery/admin/cases/${id}/assign`, { staffId: staffId || null, kind: who?.kind }),
      who ? `Assigned to ${who.name}` : "Unassigned");
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black bg-opacity-30" onClick={onClose}>
      <div className="h-full w-full max-w-[900px] bg-gray-50 shadow-2xl overflow-y-auto" onClick={(e) => e.stopPropagation()}>
        <div className="sticky top-0 z-10 bg-white border-b px-4 py-3 flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h3 className="text-[13px] sm:text-[15px] font-[600] text-gray-800 truncate">{c?.sellerName || data?.seller?.fullname || "Seller"}</h3>
              {c && <span className={`px-2 py-0.5 rounded-full text-[10px] font-[600] uppercase ${STATUS_STYLE[c.status]}`}>{c.status}</span>}
              {c?.accountType && <span className="px-2 py-0.5 rounded-full text-[10px] font-[600] bg-indigo-50 text-indigo-700 capitalize">{c.accountType}</span>}
              {data?.seller?.isBlocked && <span className="px-2 py-0.5 rounded-full text-[10px] font-[600] bg-red-50 text-red-700">Blocked</span>}
            </div>
            <div className="text-[10px] sm:text-[12px] text-gray-500 truncate">
              {c?.sellerCode ? `ID ${c.sellerCode}` : ""}{c?.company ? ` · ${c.company}` : ""}{c?.email ? ` · ${c.email}` : ""}{c?.phone ? ` · ${c.phone}` : ""}
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {data?.seller && (
              <button type="button" className={`${btn} border border-gray-300 text-gray-700 bg-white`} onClick={() => navigate(`/dashboard/Setup&Manage/User/Profile/${data.seller._id}`)}>
                <FiExternalLink /> Profile
              </button>
            )}
            <button type="button" aria-label="Close" onClick={onClose} className="p-1.5 rounded-lg hover:bg-gray-100 text-gray-500"><FiX size={16} /></button>
          </div>
        </div>

        {!data && !error ? (
          <div className="p-10 text-center text-gray-400 text-[12px]">Loading…</div>
        ) : !data && error ? (
          <div className="p-10 text-center text-red-600 text-[12px]">{error}</div>
        ) : c && (
          <div className="p-4 flex flex-col gap-3">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div className="bg-white rounded-lg border p-3">
                <div className="text-[10px] sm:text-[11px] font-[600] text-gray-500">Due now (to recharge)</div>
                <div className="text-[18px] font-[700] text-red-600 mt-1">{rs(live ? live.recoverable : c.recoverable)}</div>
                <div className="text-[10px] text-gray-400 mt-1">Outstanding {rs(live ? live.outstanding : c.outstanding)} − pending COD {rs(live ? live.pendingCod.total : c.pendingCod?.total)}</div>
              </div>
              <div className="bg-white rounded-lg border p-3">
                <div className="text-[10px] sm:text-[11px] font-[600] text-gray-500">Wallets now</div>
                <div className="mt-1"><WalletLines wallets={live ? live.wallets : c.wallets} /></div>
                <div className="text-[10px] text-gray-400 mt-1">
                  {(live?.accountType || c.accountType) === "prepaid" ? "Prepaid: the whole negative balance is due" : "Postpaid: only the part beyond the credit limit is due"}
                </div>
              </div>
              <div className="bg-white rounded-lg border p-3 text-[11px] sm:text-[12px] text-gray-700 leading-relaxed">
                <div className="text-[10px] sm:text-[11px] font-[600] text-gray-500">Pending COD</div>
                To be remitted {rs(live?.pendingCod?.toBeRemitted ?? c.pendingCod?.toBeRemitted)}<br />
                Initiated {rs(live?.pendingCod?.initiated ?? c.pendingCod?.initiated)}<br />
                {(live?.pendingCod?.recoveryDue ?? c.pendingCod?.recoveryDue) > 0 && <>Recovery due −{rs(live?.pendingCod?.recoveryDue ?? c.pendingCod?.recoveryDue)}</>}
              </div>
            </div>

            {drift && (
              <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] text-amber-800 flex items-center justify-between gap-3">
                <span>The wallets changed since the last check ({rs(c.recoverable)} → {rs(live.recoverable)}).</span>
                <button type="button" disabled={!!busy} className={`${btn} bg-amber-700 text-white`}
                  onClick={() => act("refresh", () => axios.post(`${API}/wallet-recovery/admin/cases/${id}/refresh`), "Checked")}>Check now</button>
              </div>
            )}

            <div className="bg-white rounded-lg border p-3 grid grid-cols-2 md:grid-cols-4 gap-3 text-[11px] sm:text-[12px]">
              <div><div className="text-gray-400">Opened</div><div className="font-[600] text-gray-700">{fmt(c.openedAt)}</div></div>
              <div><div className="text-gray-400">Payment</div><div className="font-[600] text-gray-700">{PAYMENT_LABEL[c.paymentStatus || "unpaid"]}{c.payments?.total ? ` · ${rs(c.payments.total)}` : ""}</div></div>
              <div><div className="text-gray-400">Seller told</div><div className="font-[600] text-gray-700">{c.notices?.count ? `${c.notices.count}× · last ${fmt(c.notices.lastAt)}` : "Not yet"}</div></div>
              <div><div className="text-gray-400">{c.status === "open" ? "Next reminder" : "Ended"}</div><div className="font-[600] text-gray-700">{c.status === "open" ? (c.notices?.nextReminderAt ? fmt(c.notices.nextReminderAt) : "None planned") : `${fmt(c.resolvedAt)} · ${RESOLUTION_LABEL[c.resolution] || c.resolution || ""}`}</div></div>
              {c.status === "closed" && c.closedReason && <div className="col-span-2 md:col-span-4"><div className="text-gray-400">Reason</div><div className="font-[600] text-gray-700">{c.closedReason}</div></div>}
              <div className="col-span-2 md:col-span-4">
                <div className="text-gray-400">Assigned to</div>
                {staff && c.status === "open" ? (
                  /* admin only: pick any staff member with Wallet Recovery access */
                  <div className="flex items-center gap-2 mt-0.5">
                    <FiUserCheck className="text-gray-500" />
                    <select value={assignedId} disabled={!!busy} onChange={(e) => assignTo(e.target.value)}
                      className="border border-gray-300 rounded-lg px-2 py-1 text-[11px] sm:text-[12px] font-[600] text-gray-700 bg-white min-w-[200px] disabled:opacity-60">
                      <option value="">Nobody</option>
                      {staffOptions.map((s) => (
                        <option key={`${s.kind}-${s.id}`} value={s.id}>
                          {s.name}{s.detail ? ` (${s.detail})` : ""}{s.access === "view" ? " · view only" : ""}
                        </option>
                      ))}
                    </select>
                  </div>
                ) : (
                  <div className="font-[600] text-gray-700">{c.assignedTo?.name || "Nobody"}</div>
                )}
              </div>
            </div>

            {c.status === "open" && (canEdit ? (
              <div className="flex flex-wrap gap-2">
                <button type="button" disabled={!!busy} className={`${btn} bg-brand-primary text-white`}
                  onClick={() => act("notify", () => axios.post(`${API}/wallet-recovery/admin/cases/${id}/notify`))}>
                  <FiSend /> {c.notices?.count ? "Send reminder now" : "Send dues notice"}
                </button>
                <button type="button" disabled={!!busy} className={`${btn} border border-gray-300 bg-white text-gray-700`}
                  onClick={() => act("refresh", () => axios.post(`${API}/wallet-recovery/admin/cases/${id}/refresh`), "Checked")}>
                  <FiRefreshCw /> Check wallet now
                </button>
                <button type="button" disabled={!!busy} className={`${btn} border border-red-200 bg-white text-red-700`} onClick={() => setClosing((v) => !v)}>
                  <FiLock /> Close case
                </button>
              </div>
            ) : (
              <div className="text-[11px] text-gray-400">View only — you can't send reminders or change this case.</div>
            ))}

            {closing && canEdit && c.status === "open" && (
              <div className="bg-white rounded-lg border border-red-200 p-3">
                <div className="text-[12px] font-[600] text-gray-800">Close this case</div>
                <p className="text-[10px] sm:text-[11px] text-gray-500">The seller stays out of the queue for these dues. A new case opens only if the dues grow, or after the seller was once clear of dues.</p>
                <textarea value={reason} onChange={(e) => setReason(e.target.value.slice(0, 500))} rows={2} placeholder="Why (e.g. dues waived by management)"
                  className="mt-2 w-full border border-gray-300 rounded-lg px-3 py-2 text-[12px] focus:outline-none focus:ring-2 focus:ring-brand-primary" />
                <div className="mt-2 flex gap-2">
                  <button type="button" disabled={!!busy || reason.trim().length < 5} className={`${btn} bg-red-700 text-white`}
                    onClick={async () => { if (await act("close", () => axios.post(`${API}/wallet-recovery/admin/cases/${id}/close`, { reason: reason.trim() }), "Case closed")) { setClosing(false); setReason(""); } }}>Close case</button>
                  <button type="button" className={`${btn} border border-gray-300 text-gray-700`} onClick={() => setClosing(false)}>Cancel</button>
                </div>
              </div>
            )}

            <div className="bg-white rounded-lg border overflow-hidden">
              <div className="flex border-b overflow-x-auto">
                {[
                  ["shipments", `In-transit shipments${ships ? ` (${ships.totals.all.count})` : ""}`],
                  ["holds", `Holds${holdList ? ` (${holdList.filter((h) => ACTIVE_HOLD.includes(h.status)).length} active)` : ""}`],
                  ["payments", `Payments (${data.payments.length})`],
                  ["history", "History"],
                  ["earlier", `Earlier cases (${data.history.length})`],
                ].map(([k, label]) => (
                  <button key={k} type="button" onClick={() => setTab(k)}
                    className={`px-3 py-2 text-[11px] sm:text-[12px] font-[600] whitespace-nowrap border-b-2 ${tab === k ? "border-brand-primary text-brand-primary" : "border-transparent text-gray-500"}`}>{label}</button>
                ))}
              </div>

              {tab === "shipments" && (
                <div className="p-3">
                  <p className="text-[10px] sm:text-[11px] text-gray-500 mb-2">
                    Shipments on the way for this seller. Tick the ones to hold, request the hold, ask the courier, then record the courier's confirmation on the Holds tab — a shipment shows "On hold" only after that.
                    COD shipments pay the dues through the COD run once delivered, so holding them delays your own recovery.
                  </p>
                  {shipsError ? <div className="text-[12px] text-red-600">{shipsError}</div> : !ships ? <div className="text-[12px] text-gray-400">Loading…</div> : (
                    <>
                      {canEdit && ships.caseOpen && picked.size > 0 && (
                        <div className="mb-2 rounded-lg border border-amber-200 bg-amber-50 p-2 flex flex-col md:flex-row md:items-center gap-2">
                          <span className="text-[11px] sm:text-[12px] font-[600] text-amber-800 whitespace-nowrap">
                            {picked.size} picked · {rs(ships.rows.filter((s) => picked.has(s._id)).reduce((t, s) => t + (s.value || 0), 0))}
                          </span>
                          <input value={holdNote} onChange={(e) => setHoldNote(e.target.value.slice(0, 500))} placeholder="Note for the hold (optional)"
                            className="flex-1 border border-gray-300 rounded-lg px-2 py-1 text-[12px] focus:outline-none focus:ring-2 focus:ring-brand-primary" />
                          <button type="button" disabled={!!busy} onClick={requestHolds} className={`${btn} bg-amber-700 text-white whitespace-nowrap`}><FiLock /> Request hold</button>
                          <button type="button" onClick={() => setPicked(new Set())} className={`${btn} border border-gray-300 bg-white text-gray-700`}>Clear</button>
                        </div>
                      )}
                      {!ships.caseOpen && <div className="mb-2 text-[10px] text-gray-400">The case is not open: no new holds.</div>}
                      <div className="grid grid-cols-2 md:grid-cols-5 gap-2 mb-2 text-[10px] sm:text-[11px]">
                        {[["all", "All on the way"], ["candidates", "Can be held"], ["onHold", "On hold"], ["prepaid", "Prepaid"], ["cod", "COD"]].map(([k, l]) => (
                          <div key={k} className="rounded-lg bg-gray-50 border px-2 py-1.5">
                            <div className="text-gray-500">{l}</div>
                            <div className="font-[700] text-gray-800">{ships.totals[k].count} · {rs(ships.totals[k].value)}</div>
                          </div>
                        ))}
                      </div>
                      {ships.rows.length === 0 ? <div className="text-[12px] text-gray-400 py-3 text-center">No shipments on the way.</div> : (
                        <div className="overflow-x-auto">
                          <table className="w-full text-left text-[10px] sm:text-[11px] min-w-[700px]">
                            <thead><tr className="text-gray-500 border-b">
                              {canEdit && ships.caseOpen && (
                                <th className="py-1.5 pr-2 w-6">
                                  <input type="checkbox" title="Pick every shipment that can be held"
                                    checked={ships.rows.some((s) => s.holdable) && ships.rows.filter((s) => s.holdable).every((s) => picked.has(s._id))}
                                    onChange={(e) => setPicked(e.target.checked ? new Set(ships.rows.filter((s) => s.holdable).map((s) => s._id)) : new Set())} />
                                </th>
                              )}
                              <th className="py-1.5 pr-2">Order / AWB</th><th className="py-1.5 pr-2">Courier</th><th className="py-1.5 pr-2">Status</th><th className="py-1.5 pr-2">Payment</th><th className="py-1.5 pr-2">Value</th><th className="py-1.5 pr-2">Shipped</th><th className="py-1.5 pr-2">To</th><th className="py-1.5">Hold</th>
                            </tr></thead>
                            <tbody>
                              {ships.rows.map((s) => (
                                <tr key={s._id} className="border-b border-gray-100 align-top">
                                  {canEdit && ships.caseOpen && (
                                    <td className="py-1.5 pr-2">
                                      {s.holdable && (
                                        <input type="checkbox" checked={picked.has(s._id)}
                                          onChange={(e) => setPicked((prev) => { const n = new Set(prev); if (e.target.checked) n.add(s._id); else n.delete(s._id); return n; })} />
                                      )}
                                    </td>
                                  )}
                                  <td className="py-1.5 pr-2"><div className="font-[600] text-gray-800">{s.orderId}</div><div className="text-gray-400">{s.awb || "—"}</div></td>
                                  <td className="py-1.5 pr-2">{s.courier || "—"}</td>
                                  <td className="py-1.5 pr-2">{s.status}</td>
                                  <td className="py-1.5 pr-2">{s.payment}</td>
                                  <td className="py-1.5 pr-2">{rs(s.value)}</td>
                                  <td className="py-1.5 pr-2 whitespace-nowrap">{fmtDate(s.shippedAt)}</td>
                                  <td className="py-1.5 pr-2">{s.destination || "—"}</td>
                                  <td className="py-1.5">
                                    {s.hold && ACTIVE_HOLD.includes(s.hold.status)
                                      ? <span className={`px-2 py-0.5 rounded-full text-[10px] font-[600] whitespace-nowrap ${HOLD_STYLE[s.hold.status]}`}>{HOLD_LABEL[s.hold.status]}</span>
                                      : <span title={HINT[s.holdHint].tip} className={`px-2 py-0.5 rounded-full text-[10px] font-[600] whitespace-nowrap ${HINT[s.holdHint].style}`}>{HINT[s.holdHint].label}</span>}
                                    {s.hold && !ACTIVE_HOLD.includes(s.hold.status) && <div className="text-[10px] text-gray-400">last hold: {HOLD_LABEL[s.hold.status].toLowerCase()}</div>}
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                          {ships.truncated && <div className="text-[10px] text-gray-400 mt-1">Showing the latest 500.</div>}
                        </div>
                      )}
                    </>
                  )}
                </div>
              )}

              {tab === "holds" && (
                <div className="p-3">
                  <p className="text-[10px] sm:text-[11px] text-gray-500 mb-2">
                    Every hold for this seller. Ask the courier and record its confirmation here: only then is a shipment "On hold" / "Released".
                    When the dues are paid (or the case ends) every hold becomes "Release requested" by itself.
                  </p>
                  {!holdList ? <div className="text-[12px] text-gray-400">Loading…</div> : holdList.length === 0 ? (
                    <div className="text-[12px] text-gray-400 py-3 text-center">No holds yet. Pick shipments on the In-transit shipments tab.</div>
                  ) : (
                    <div className="flex flex-col gap-2">
                      {holdList.map((h) => <HoldCard key={h._id} hold={h} canEdit={canEdit} onDone={holdsChanged} />)}
                    </div>
                  )}
                </div>
              )}

              {tab === "payments" && (
                <div className="p-3">
                  <p className="text-[10px] sm:text-[11px] text-gray-500 mb-2">Money that came into the seller's wallet since this case opened (recharges, COD adjustments, refunds, admin credits), from the passbook.</p>
                  {!data.payments.length ? <div className="text-[12px] text-gray-400 py-3 text-center">No payments yet.</div> : (
                    <table className="w-full text-left text-[11px] sm:text-[12px]">
                      <thead><tr className="text-gray-500 border-b"><th className="py-1.5 pr-2">Date</th><th className="py-1.5 pr-2">Description</th><th className="py-1.5 text-right">Amount</th></tr></thead>
                      <tbody>
                        {data.payments.map((p) => (
                          <tr key={p._id} className="border-b border-gray-100">
                            <td className="py-1.5 pr-2 whitespace-nowrap">{fmt(p.date)}</td>
                            <td className="py-1.5 pr-2">{p.description || "—"}</td>
                            <td className="py-1.5 text-right font-[600] text-green-700">{rs(p.amount)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                </div>
              )}

              {tab === "history" && (
                <div className="p-3">
                  {canEdit && (
                    <div className="mb-3">
                      <textarea value={note} onChange={(e) => setNote(e.target.value.slice(0, 1000))} rows={2} placeholder="Add a note (call made, promise to pay on…)"
                        className="w-full border border-gray-300 rounded-lg px-3 py-2 text-[12px] focus:outline-none focus:ring-2 focus:ring-brand-primary" />
                      <button type="button" disabled={!!busy || !note.trim()} className={`${btn} mt-1 bg-gray-800 text-white`}
                        onClick={async () => { if (await act("note", () => axios.post(`${API}/wallet-recovery/admin/cases/${id}/note`, { note: note.trim() }), "Note saved")) setNote(""); }}>Save note</button>
                    </div>
                  )}
                  <ol className="flex flex-col gap-2.5">
                    {(c.events || []).map((e) => (
                      <li key={e._id} className="flex gap-2.5">
                        <div className={`mt-1 w-2 h-2 rounded-full shrink-0 ${e.type === "notify_failed" ? "bg-red-500" : e.type === "payment" || e.type === "resolved" ? "bg-green-500" : "bg-gray-300"}`} />
                        <div className="min-w-0">
                          <div className="text-[11px] sm:text-[12px] font-[600] text-gray-800">{EVENT_LABEL[e.type] || e.type}<span className="font-normal text-gray-400"> · {fmt(e.at)} · {e.by?.name || "System"}</span></div>
                          {e.note && <div className="text-[11px] sm:text-[12px] text-gray-600 whitespace-pre-wrap break-words">{e.note}</div>}
                          {Array.isArray(e.data?.errors) && e.data.errors.length > 0 && <div className="text-[10px] text-red-600">{e.data.errors.join("; ")}</div>}
                        </div>
                      </li>
                    ))}
                  </ol>
                </div>
              )}

              {tab === "earlier" && (
                <div className="p-3">
                  {!data.history.length ? <div className="text-[12px] text-gray-400 py-3 text-center">No earlier cases for this seller.</div> : (
                    <table className="w-full text-left text-[11px] sm:text-[12px]">
                      <thead><tr className="text-gray-500 border-b"><th className="py-1.5 pr-2">Opened</th><th className="py-1.5 pr-2">Ended</th><th className="py-1.5 pr-2">Highest due</th><th className="py-1.5">Outcome</th></tr></thead>
                      <tbody>
                        {data.history.map((h) => (
                          <tr key={h._id} className="border-b border-gray-100">
                            <td className="py-1.5 pr-2">{fmtDate(h.openedAt)}</td>
                            <td className="py-1.5 pr-2">{h.status === "open" ? "Open" : fmtDate(h.resolvedAt)}</td>
                            <td className="py-1.5 pr-2">{rs(h.highestRecoverable ?? h.openingRecoverable)}</td>
                            <td className="py-1.5">{RESOLUTION_LABEL[h.resolution] || h.status}{h.closedReason ? ` — ${h.closedReason}` : ""}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function SettingsPanel({ summary, onSaved }) {
  const [form, setForm] = useState(summary.settings);
  const [saving, setSaving] = useState(false);
  const s = summary.settings;
  const changed = form.autoNotify !== s.autoNotify || Number(form.reminderHours) !== s.reminderHours ||
    Number(form.maxReminders) !== s.maxReminders || Number(form.minAmount) !== s.minAmount ||
    Number(form.holdAlertDays) !== s.holdAlertDays || String(form.opsEmails || "").trim() !== String(s.opsEmails || "");

  const save = async () => {
    if (form.autoNotify && !s.autoNotify && summary.counts.open > 0) {
      if (!await appConfirm(`Turning on automatic notices: ${summary.noticesDueNow} seller(s) in the queue will be emailed in the next run (${summary.sendingHours}). Continue?`)) return;
    }
    setSaving(true);
    try {
      await axios.put(`${API}/wallet-recovery/admin/settings`, {
        autoNotify: form.autoNotify, reminderHours: Number(form.reminderHours), maxReminders: Number(form.maxReminders), minAmount: Number(form.minAmount),
        holdAlertDays: Number(form.holdAlertDays), opsEmails: String(form.opsEmails || ""),
      });
      Notification("Settings saved", "success");
      onSaved();
    } catch (e) {
      Notification(errMsg(e, "Could not save the settings"), "error");
    } finally {
      setSaving(false);
    }
  };

  const input = "w-20 border border-gray-300 rounded-lg px-2 py-1 text-[12px] focus:outline-none focus:ring-2 focus:ring-brand-primary";
  return (
    <div className="bg-white rounded-lg border p-3 mb-3">
      <div className="text-[12px] sm:text-[13px] font-[600] text-gray-800 mb-2">Notices to sellers
        {s.updatedBy && <span className="text-[10px] font-normal text-gray-400"> · last changed by {s.updatedBy}{s.updatedAt ? ` on ${fmt(s.updatedAt)}` : ""}</span>}
      </div>
      <div className="flex flex-wrap items-end gap-3">
        <label className="flex items-center gap-2 cursor-pointer text-[11px] sm:text-[12px] font-[600] text-gray-700">
          <input type="checkbox" checked={form.autoNotify} onChange={(e) => setForm({ ...form, autoNotify: e.target.checked })} />
          Send notices and reminders automatically
        </label>
        <label className="text-[10px] sm:text-[11px] text-gray-500 flex flex-col gap-1">Reminder every (hours)
          <input type="number" min={12} max={720} value={form.reminderHours} onChange={(e) => setForm({ ...form, reminderHours: e.target.value })} className={input} />
        </label>
        <label className="text-[10px] sm:text-[11px] text-gray-500 flex flex-col gap-1">Reminders at most
          <input type="number" min={0} max={30} value={form.maxReminders} onChange={(e) => setForm({ ...form, maxReminders: e.target.value })} className={input} />
        </label>
        <label className="text-[10px] sm:text-[11px] text-gray-500 flex flex-col gap-1">Queue sellers owing at least (₹)
          <input type="number" min={0} value={form.minAmount} onChange={(e) => setForm({ ...form, minAmount: e.target.value })} className={input} />
        </label>
        <label className="text-[10px] sm:text-[11px] text-gray-500 flex flex-col gap-1" title="Couriers return long-held shipments to the seller, often with charges">Flag holds older than (days)
          <input type="number" min={1} max={30} value={form.holdAlertDays} onChange={(e) => setForm({ ...form, holdAlertDays: e.target.value })} className={input} />
        </label>
        <label className="text-[10px] sm:text-[11px] text-gray-500 flex flex-col gap-1 flex-1 min-w-[220px]">Ops emails for releases (comma separated)
          <input type="text" value={form.opsEmails || ""} onChange={(e) => setForm({ ...form, opsEmails: e.target.value })} placeholder="ops@yourcompany.com"
            className="w-full border border-gray-300 rounded-lg px-2 py-1 text-[12px] focus:outline-none focus:ring-2 focus:ring-brand-primary" />
        </label>
        <button type="button" disabled={!changed || saving} onClick={save} className={`${btn} bg-gray-800 text-white`}>{saving ? "Saving…" : "Save"}</button>
      </div>
      <p className="text-[10px] text-gray-400 mt-2">
        Automatic messages go out {summary.sendingHours}: by email{summary.whatsappEnabled ? " and WhatsApp" : ""}. Staff can always send one from a case.
        {!s.autoNotify && " Automatic sending is off: review the queue first, then turn it on."}
      </p>
    </div>
  );
}

export default function AdminWalletRecovery({ employee }) {
  // the account owner (admin) can do everything; an employee needs Finance → Wallet Recovery
  const rights = employee?.accessRights?.finance?.["Wallet Recovery"] || {};
  const canEdit = !employee || !!(rights.update || rights.action);
  const [summary, setSummary] = useState(null);
  const [status, setStatus] = useState("open");
  const [payment, setPayment] = useState("");
  const [notified, setNotified] = useState("");
  // "" anyone · "me" · "none" unassigned · a staff id (admin only)
  const [assigned, setAssigned] = useState("");
  // admin only (employees cannot assign): who cases can be assigned to
  const [staff, setStaff] = useState(null);
  const [search, setSearch] = useState("");
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const [reload, setReload] = useState(0);
  const [list, setList] = useState(null);
  const [openId, setOpenId] = useState(null);
  const [scanning, setScanning] = useState(false);
  const [view, setView] = useState("sellers");
  const listKey = JSON.stringify([status, query, payment, notified, assigned, page, reload]);
  const loading = !list || list.key !== listKey;

  useEffect(() => {
    const t = setTimeout(() => { setQuery(search.trim()); setPage(1); }, 350);
    return () => clearTimeout(t);
  }, [search]);

  const loadSummary = useCallback(() => {
    axios.get(`${API}/wallet-recovery/admin/summary`).then((res) => setSummary(res.data.data)).catch(() => {});
  }, []);
  useEffect(() => { loadSummary(); }, [loadSummary, reload]);

  useEffect(() => {
    if (employee) return undefined;
    let alive = true;
    axios
      .get(`${API}/wallet-recovery/admin/staff`)
      .then((res) => { if (alive) setStaff(res.data.data || []); })
      .catch(() => { if (alive) setStaff([]); });
    return () => { alive = false; };
  }, [employee]);

  useEffect(() => {
    let alive = true;
    axios
      .get(`${API}/wallet-recovery/admin/cases`, {
        params: { status, search: query || undefined, payment: payment || undefined, notified: notified || undefined, assigned: assigned || undefined, page, limit: LIMIT },
      })
      .then((res) => { if (alive) setList({ key: listKey, rows: res.data.data.rows || [], total: res.data.data.total || 0, error: "" }); })
      .catch((e) => { if (alive) setList({ key: listKey, rows: [], total: 0, error: errMsg(e, "Could not load the queue") }); });
    return () => { alive = false; };
  }, [status, query, payment, notified, assigned, page, listKey]);

  const runScan = async () => {
    setScanning(true);
    try {
      const res = await axios.post(`${API}/wallet-recovery/admin/scan`);
      const s = res.data.data || {};
      Notification(`Checked ${s.checked || 0} seller(s): ${s.opened || 0} new, ${s.resolved || 0} resolved, ${s.open || 0} open.`, "success");
      setReload((n) => n + 1);
    } catch (e) {
      Notification(errMsg(e, "Could not run the check"), "error");
    } finally {
      setScanning(false);
    }
  };

  const rows = list?.rows || [];
  const total = list?.total || 0;
  const error = list?.key === listKey ? list.error : "";

  // users ticked for export (kept across pages; cleared when the filters change)
  const [selected, setSelected] = useState(() => new Map());
  const [exporting, setExporting] = useState(false);
  const filterKey = JSON.stringify([status, query, payment, notified, assigned]);
  const [selectedFor, setSelectedFor] = useState(filterKey);
  if (selectedFor !== filterKey) { setSelectedFor(filterKey); setSelected(new Map()); }
  const pageAllPicked = rows.length > 0 && rows.every((r) => selected.has(r._id));
  const togglePage = (on) => setSelected((prev) => {
    const n = new Map(prev);
    for (const r of rows) { if (on) n.set(r._id, r); else n.delete(r._id); }
    return n;
  });
  const toggleRow = (r, on) => setSelected((prev) => {
    const n = new Map(prev);
    if (on) n.set(r._id, r); else n.delete(r._id);
    return n;
  });
  const runExport = async () => {
    if (selected.size) { exportCases([...selected.values()]); return; }
    // nothing ticked: everything the filters match
    setExporting(true);
    try {
      const all = [];
      for (let p = 1; p <= 50; p++) {
        const res = await axios.get(`${API}/wallet-recovery/admin/cases`, {
          params: { status, search: query || undefined, payment: payment || undefined, notified: notified || undefined, assigned: assigned || undefined, page: p, limit: 100 },
        });
        const got = res.data.data.rows || [];
        all.push(...got);
        if (got.length < 100 || all.length >= (res.data.data.total || 0)) break;
      }
      if (!all.length) { Notification("Nothing to export.", "error"); return; }
      exportCases(all);
    } catch (e) {
      Notification(errMsg(e, "Could not export"), "error");
    } finally {
      setExporting(false);
    }
  };
  const pages = Math.max(1, Math.ceil(total / LIMIT));
  const cards = [
    { label: "Open cases", value: summary ? String(summary.counts.open) : "—", hint: "Sellers who must recharge" },
    { label: "To recover", value: summary ? rs(summary.open.recoverable) : "—", hint: summary ? `Outstanding ${rs(summary.open.outstanding)} before pending COD` : "" },
    { label: "Not told yet", value: summary ? String(summary.open.notNotified) : "—", hint: "Open cases with no notice sent" },
    { label: "Partly paid", value: summary ? String(summary.open.partiallyPaid) : "—", hint: "Paid something since the case opened" },
  ];

  return (
    <div className="p-2 sm:p-4">
      <div className="flex flex-col md:flex-row md:items-end md:justify-between gap-2 mb-3">
        <div>
          <h2 className="text-[14px] sm:text-[16px] font-[600] text-gray-800">Wallet Recovery</h2>
          <p className="text-[10px] sm:text-[12px] text-gray-500 max-w-[760px]">
            Sellers whose wallet dues their pending COD cannot cover. Prepaid: the whole negative balance is due; postpaid: only the part beyond the credit limit.
            The list keeps itself up to date from the wallets.
          </p>
        </div>
        {canEdit && (
          <button type="button" disabled={scanning} onClick={runScan} className={`${btn} border border-gray-300 bg-white text-gray-700 self-start md:self-auto`}>
            <FiRefreshCw className={scanning ? "animate-spin" : ""} /> Check all wallets now
          </button>
        )}
      </div>

      {summary && !employee && (
        <SettingsPanel
          key={JSON.stringify([summary.settings.autoNotify, summary.settings.reminderHours, summary.settings.maxReminders, summary.settings.minAmount, summary.settings.holdAlertDays, summary.settings.opsEmails])}
          summary={summary}
          onSaved={() => setReload((n) => n + 1)}
        />
      )}
      {summary && employee && !summary.settings.autoNotify && (
        <div className="mb-3 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] text-amber-800">
          Automatic notices are off: sellers are told only when someone sends a notice from a case.
        </div>
      )}

      <div className="inline-flex rounded-lg border bg-white p-0.5 mb-3">
        {[["sellers", "Sellers with dues"], ["desk", "Hold desk"]].map(([k, l]) => {
          const todo = (summary?.holds?.toPlace || 0) + (summary?.holds?.toRelease || 0);
          return (
            <button key={k} type="button" onClick={() => setView(k)}
              className={`px-3 py-1.5 rounded-md text-[11px] sm:text-[12px] font-[600] inline-flex items-center gap-1.5 ${view === k ? "bg-gray-800 text-white" : "text-gray-600"}`}>
              {l}
              {k === "desk" && todo > 0 && <span className="min-w-[16px] h-4 px-1 rounded-full bg-red-600 text-white text-[10px] font-[700] inline-flex items-center justify-center">{todo}</span>}
            </button>
          );
        })}
      </div>

      {view === "desk" ? (
        <HoldDesk summary={summary} canEdit={canEdit} onOpenCase={(cid) => setOpenId(cid)} onChanged={() => setReload((n) => n + 1)} />
      ) : (<>
      <div className="grid grid-cols-2 xl:grid-cols-4 gap-2 mb-3">
        {cards.map((c) => (
          <div key={c.label} className="bg-white rounded-lg border p-3">
            <div className="text-[10px] sm:text-[12px] font-[600] text-gray-500">{c.label}</div>
            <div className="text-[16px] sm:text-[20px] font-[700] text-gray-800 mt-1">{c.value}</div>
            <div className="text-[10px] text-gray-400">{c.hint}</div>
          </div>
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-2 mb-3">
        <div className="inline-flex rounded-lg border bg-white p-0.5">
          {["open", "resolved", "closed", "all"].map((s) => (
            <button key={s} type="button" onClick={() => { setStatus(s); setPage(1); }}
              className={`px-3 py-1 rounded-md text-[11px] sm:text-[12px] font-[600] capitalize ${status === s ? "bg-brand-primary text-white" : "text-gray-600"}`}>
              {s}{summary && s !== "all" ? ` (${summary.counts[s]})` : ""}
            </button>
          ))}
        </div>
        <select value={payment} onChange={(e) => { setPayment(e.target.value); setPage(1); }} className="border border-gray-300 rounded-lg px-2 py-1.5 text-[11px] sm:text-[12px] bg-white">
          <option value="">Any payment</option><option value="unpaid">Unpaid</option><option value="partially_paid">Partly paid</option><option value="paid">Paid</option>
        </select>
        <select value={notified} onChange={(e) => { setNotified(e.target.value); setPage(1); }} className="border border-gray-300 rounded-lg px-2 py-1.5 text-[11px] sm:text-[12px] bg-white">
          <option value="">Told or not</option><option value="no">Not told yet</option><option value="yes">Told</option>
        </select>
        {employee ? (
          <label className="inline-flex items-center gap-1.5 text-[11px] sm:text-[12px] font-[600] text-gray-600 cursor-pointer">
            <input type="checkbox" checked={assigned === "me"} onChange={(e) => { setAssigned(e.target.checked ? "me" : ""); setPage(1); }} /> Assigned to me
          </label>
        ) : (
          <select value={assigned} onChange={(e) => { setAssigned(e.target.value); setPage(1); }} className="border border-gray-300 rounded-lg px-2 py-1.5 text-[11px] sm:text-[12px] bg-white">
            <option value="">Assigned to anyone</option>
            <option value="none">Not assigned</option>
            {(staff || []).map((s) => <option key={`${s.kind}-${s.id}`} value={s.id}>{s.name}</option>)}
          </select>
        )}
        <div className="relative w-full sm:w-72">
          <FiSearch className="absolute left-2.5 top-1/2 -translate-y-1/2 text-gray-400" size={14} />
          <input type="text" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search seller, ID, company, email, phone"
            className="w-full border border-gray-300 rounded-lg pl-8 pr-3 py-1.5 text-[11px] sm:text-[12px] focus:outline-none focus:ring-2 focus:ring-brand-primary" />
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-end gap-2 mb-2">
        {selected.size > 0 && (
          <>
            <span className="text-[11px] sm:text-[12px] font-[600] text-gray-600">{selected.size} user{selected.size === 1 ? "" : "s"} selected</span>
            <button type="button" onClick={() => setSelected(new Map())} className="border border-gray-300 bg-white rounded-lg px-3 py-1.5 text-[11px] sm:text-[12px] font-[600] text-gray-600">Clear</button>
          </>
        )}
        <button type="button" onClick={runExport} disabled={exporting}
          className="bg-brand-primary text-white rounded-lg px-3 py-1.5 text-[11px] sm:text-[12px] font-[600] disabled:opacity-60 inline-flex items-center gap-1.5">
          <FiDownload /> {exporting ? "Exporting…" : selected.size ? `Export selected (${selected.size})` : "Export all"}
        </button>
      </div>

      <div className="bg-white rounded-lg border overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left min-w-[1000px]">
            <thead>
              <tr className="bg-green-50 border-b text-[10px] sm:text-[11px] font-[600] text-gray-600">
                <th className="p-2.5 w-8">
                  <input type="checkbox" aria-label="Select all users on this page" className="cursor-pointer"
                    checked={pageAllPicked} disabled={loading || rows.length === 0} onChange={(e) => togglePage(e.target.checked)} />
                </th>
                <th className="p-2.5">User Details</th><th className="p-2.5">Type</th><th className="p-2.5">Due now</th><th className="p-2.5">Wallets</th>
                <th className="p-2.5">Payment</th><th className="p-2.5">Seller told</th><th className="p-2.5">Opened</th><th className="p-2.5">Status</th>
              </tr>
            </thead>
            <tbody className="text-[10px] sm:text-[12px] text-gray-700">
              {loading ? (
                <tr><td colSpan={9} className="p-6 text-center text-gray-400">Loading…</td></tr>
              ) : error ? (
                <tr><td colSpan={9} className="p-6 text-center text-red-600">{error}</td></tr>
              ) : rows.length === 0 ? (
                <tr><td colSpan={9} className="p-6 text-center text-gray-400">{status === "open" ? "No seller has unpaid dues right now." : "Nothing here."}</td></tr>
              ) : rows.map((r) => (
                <tr key={r._id} className={`border-b hover:bg-gray-50 cursor-pointer align-top ${selected.has(r._id) ? "bg-green-50" : ""}`} onClick={() => setOpenId(r._id)}>
                  <td className="p-2.5" onClick={(e) => e.stopPropagation()}>
                    <input type="checkbox" aria-label={`Select ${r.sellerName || r.sellerCode || "user"}`} className="cursor-pointer"
                      checked={selected.has(r._id)} onChange={(e) => toggleRow(r, e.target.checked)} />
                  </td>
                  <td className="p-2.5 max-w-[220px]">
                    <div className="font-[600] text-gray-800 truncate">{r.sellerName || "—"}</div>
                    <div className="text-[10px] text-gray-400 truncate">{r.sellerCode ? `ID ${r.sellerCode}` : ""}{r.company ? ` · ${r.company}` : ""}</div>
                    {r.assignedTo?.name && <div className="text-[10px] text-indigo-600">→ {r.assignedTo.name}</div>}
                  </td>
                  <td className="p-2.5 capitalize">{r.accountType || "—"}</td>
                  <td className="p-2.5 whitespace-nowrap">
                    <div className="font-[700] text-red-600">{rs(r.recoverable)}</div>
                    <div className="text-[10px] text-gray-400">owes {rs(r.outstanding)}{r.pendingCod?.total ? ` · COD ${rs(r.pendingCod.total)}` : ""}</div>
                  </td>
                  <td className="p-2.5"><WalletLines wallets={r.wallets} /></td>
                  <td className="p-2.5 whitespace-nowrap">{PAYMENT_LABEL[r.paymentStatus || "unpaid"]}{r.payments?.total ? <div className="text-[10px] text-green-700">{rs(r.payments.total)} in</div> : null}</td>
                  <td className="p-2.5 whitespace-nowrap">{r.notices?.count ? <>{r.notices.count}×<div className="text-[10px] text-gray-400">{fmtDate(r.notices.lastAt)}</div></> : <span className="text-amber-700">Not yet</span>}</td>
                  <td className="p-2.5 whitespace-nowrap">{fmtDate(r.openedAt)}</td>
                  <td className="p-2.5">
                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-[600] uppercase ${STATUS_STYLE[r.status]}`}>{r.status}</span>
                    {r.status !== "open" && r.resolution && <div className="text-[10px] text-gray-400 mt-0.5">{RESOLUTION_LABEL[r.resolution] || r.resolution}</div>}
                    {!!r.holds?.active && (
                      <div className="text-[10px] mt-0.5 font-[600] text-red-800 whitespace-nowrap">
                        {[r.holds.onHold ? `${r.holds.onHold} on hold` : "", r.holds.requested ? `${r.holds.requested} to hold` : "", r.holds.releasing ? `${r.holds.releasing} to release` : ""].filter(Boolean).join(" · ")}
                      </div>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="flex justify-between items-center p-2.5 border-t bg-gray-50">
          <span className="text-[11px] text-gray-500">{total} case{total === 1 ? "" : "s"}</span>
          <div className="flex items-center gap-2">
            <button type="button" disabled={page <= 1} onClick={() => setPage((p) => p - 1)} aria-label="Previous page" className="p-1.5 rounded border disabled:opacity-40"><FiChevronLeft /></button>
            <span className="text-[11px] font-[600] text-gray-600">{page} / {pages}</span>
            <button type="button" disabled={page >= pages} onClick={() => setPage((p) => p + 1)} aria-label="Next page" className="p-1.5 rounded border disabled:opacity-40"><FiChevronRight /></button>
          </div>
        </div>
      </div>
      </>)}

      {openId && <CaseDrawer id={openId} canEdit={canEdit} staff={employee ? null : staff} onClose={() => setOpenId(null)} onChanged={() => setReload((n) => n + 1)} />}
    </div>
  );
}
