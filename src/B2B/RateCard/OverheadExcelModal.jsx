import { useRef, useState } from "react";
import { createPortal } from "react-dom";
import { FiDownload, FiUpload, FiX } from "react-icons/fi";
import { downloadOverheadTemplate, uploadOverheadFile } from "./rateCardApi";
import { appConfirm } from "../../Common/AppDialog";

// The confirm popup's text, from the check-only upload (dryRun): what this file will change
const overheadConfirmText = (p, chosenProvider, chosenPlan) => {
  const lines = [
    'Please make sure the courier provider and plan are correct.',
    '',
    `Courier provider:  ${p.provider}`,
    `Plan:  ${p.planName}`,
  ];
  if (chosenProvider && chosenPlan && (chosenProvider.toLowerCase() !== p.provider.toLowerCase() || chosenPlan.toLowerCase() !== p.planName.toLowerCase())) {
    lines.push('', `Note: the screen shows ${chosenProvider} · ${chosenPlan}, but this file was downloaded for ${p.provider} · ${p.planName} — the file's provider and plan are used.`);
  }
  lines.push('');
  if (p.cards.length) {
    lines.push(`The overhead charges will be REPLACED on these ${p.cards.length} rate card(s), and on every seller's copy of them:`);
    p.cards.forEach(c => lines.push(`  • ${c}`));
  } else {
    lines.push(`No ${p.provider} service has a rate card in "${p.planName}" yet — nothing is replaced now.`);
  }
  if (p.noCard.length) lines.push('', `No rate card yet (they get these charges when their card is created): ${p.noCard.join(', ')}`);
  lines.push('', 'Click OK to upload.');
  return lines.join('\n');
};


// Overhead charges (Excel) per courier provider + plan: download a blank file with every charge listed, fill the
// values, upload. Saved on every rate card of that provider's services in the plan, and kept for the provider's
// services added later (backend B2B/controller/RateCard/overheadUpload.controller.js). Same as QuickPost's.
export default function OverheadExcelModal({ isOpen, onClose, providers = [], plans = [], initialProvider = "", initialPlanId = "", onDone }) {
  const [provider, setProvider] = useState(initialProvider || providers[0] || "");
  const [planId, setPlanId] = useState(initialPlanId || plans[0]?._id || "");
  const planName = plans.find((p) => p._id === planId)?.name || "";
  const [file, setFile] = useState(null);
  const [downloading, setDownloading] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [outcome, setOutcome] = useState(null); // { ok, message, errors, results }
  const fileRef = useRef(null);

  if (!isOpen) return null;

  const blobError = async (err, fallback) => {
    const data = err?.response?.data;
    if (data instanceof Blob) {
      try { return JSON.parse(await data.text())?.message || fallback; } catch { return fallback; }
    }
    return data?.message || fallback;
  };

  const download = async () => {
    setDownloading(true);
    setOutcome(null);
    try {
      const res = await downloadOverheadTemplate(provider, planId);
      const url = URL.createObjectURL(res.data);
      const a = document.createElement("a");
      a.href = url;
      a.download = `b2b-overhead-${provider}-${planName}.xlsx`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (err) {
      setOutcome({ ok: false, message: await blobError(err, "Could not download the file"), errors: [], results: [] });
    } finally {
      setDownloading(false);
    }
  };

  const upload = async () => {
    if (!file) return;
    setUploading(true);
    setOutcome(null);
    try {
      // 1. check the file (nothing saved) and show what it will change; 2. upload only after the admin confirms
      const check = (await uploadOverheadFile(file, provider, planId, true)).data || {};
      if (!check.preview) {
        setOutcome({ ok: false, message: check.message || "The file could not be checked", errors: check.errors || [], results: [] });
        return;
      }
      const ok = await appConfirm(overheadConfirmText(check, provider, planName), { title: "Confirm courier provider and plan", confirmText: "OK, upload", tone: "warning" });
      if (!ok) return;
      const res = await uploadOverheadFile(file, provider, planId);
      const d = res.data || {};
      setOutcome({ ok: !!d.success, message: d.message || "", errors: d.errors || [], results: d.results || [] });
      if ((d.saved || 0) > 0 || d.success) onDone?.();
    } catch (err) {
      setOutcome({ ok: false, message: err?.response?.data?.message || "Upload failed", errors: err?.response?.data?.errors || [], results: [] });
    } finally {
      setUploading(false);
    }
  };

  const close = () => {
    if (uploading) return;
    setFile(null);
    setOutcome(null);
    onClose();
  };

  const tone = (s) => (s === "success" ? "text-green-600" : s === "failed" ? "text-red-600" : "text-gray-500");
  const selectCls = "border px-2 py-1.5 rounded-lg text-[12px] font-[600] text-gray-600 focus:outline-brand-primary";

  return createPortal(
    <div className="fixed inset-0 z-[1000] flex items-center justify-center p-3">
      <div className="absolute inset-0 bg-black/40" onClick={close} />
      <div className="relative bg-white rounded-lg shadow-lg w-full max-w-lg max-h-[90vh] flex flex-col">
        <div className="flex items-center justify-between px-4 pt-4 pb-2">
          <h3 className="text-[14px] font-[600] text-brand-primary">Overhead Charges — Excel</h3>
          <button onClick={close} aria-label="Close" className="text-gray-400 hover:text-gray-600"><FiX /></button>
        </div>

        <div className="px-4 pb-4 overflow-y-auto space-y-3">
          <p className="text-[12px] text-gray-500">
            One file per courier provider and plan (choose them to download). The charges you upload are saved on{" "}
            <span className="font-[600] text-gray-700">every {provider || "provider"} service</span> in the plan
            {planName ? <span className="font-[600] text-gray-700"> "{planName}"</span> : ""}, and a {provider || "provider"} service added
            later starts with them. Zone prices are not changed.
          </p>

          <div className="flex flex-wrap gap-2">
            <select value={provider} onChange={(e) => { setProvider(e.target.value); setOutcome(null); }} disabled={uploading} className={selectCls} aria-label="Courier provider">
              {providers.map((p) => <option key={p} value={p}>{p}</option>)}
            </select>
            <select value={planId} onChange={(e) => { setPlanId(e.target.value); setOutcome(null); }} disabled={uploading} className={selectCls} aria-label="Plan">
              {plans.map((p) => <option key={p._id} value={p._id}>{p.name}</option>)}
            </select>
          </div>

          <div className="border rounded-lg p-3 space-y-2">
            <p className="text-[12px] font-[600] text-gray-700">1. Download the file</p>
            <p className="text-[11px] text-gray-400">
              Every charge is listed with its key; the value cells are empty. Fill the yellow cells — blank = not charged. Volumetric Divisor and
              GST must be filled. ODA bands, package-handling slabs and owner-risk slabs are tables further down the same sheet.
            </p>
            <button
              onClick={download}
              disabled={downloading || !provider || !planId}
              className="border border-brand-primary text-brand-primary px-3 py-2 text-[12px] font-[600] rounded-lg flex items-center gap-2 disabled:opacity-50"
            >
              <FiDownload /> {downloading ? "Downloading…" : "Download"}
            </button>
          </div>

          <div className="border rounded-lg p-3 space-y-2">
            <p className="text-[12px] font-[600] text-gray-700">2. Upload the filled file (.xlsx)</p>
            <p className="text-[11px] text-gray-400">No need to choose anything again: the file knows its courier provider and plan, and is saved for those.</p>
            <input
              ref={fileRef}
              type="file"
              accept=".xlsx"
              className="hidden"
              onChange={(e) => { setFile(e.target.files?.[0] || null); setOutcome(null); e.target.value = ""; }}
            />
            <div className="flex flex-wrap items-center gap-2">
              <button onClick={() => fileRef.current?.click()} disabled={uploading} className="border px-3 py-2 text-[12px] font-[600] rounded-lg text-gray-600">
                Choose file
              </button>
              <span className="text-[12px] text-gray-500 truncate max-w-[220px]">{file ? file.name : "No file chosen"}</span>
            </div>
            <button
              onClick={upload}
              disabled={!file || uploading}
              className="bg-brand-primary text-white px-3 py-2 text-[12px] font-[600] rounded-lg flex items-center gap-2 disabled:opacity-50"
            >
              <FiUpload /> {uploading ? "Uploading…" : "Upload"}
            </button>
          </div>

          {outcome && (
            <div className={`rounded-lg border p-3 ${outcome.ok ? "border-green-200 bg-green-50" : "border-red-200 bg-red-50"}`}>
              <p className={`text-[12px] font-[600] ${outcome.ok ? "text-green-700" : "text-red-600"}`}>{outcome.message}</p>
              {outcome.errors.length > 0 && (
                <ul className="mt-2 space-y-1 max-h-48 overflow-y-auto text-[11px] text-red-700 list-disc pl-4">
                  {outcome.errors.map((e, i) => <li key={i}>{e}</li>)}
                </ul>
              )}
              {outcome.errors.length === 0 && outcome.results.length > 0 && (
                <ul className="mt-2 space-y-1 max-h-48 overflow-y-auto text-[11px]">
                  {outcome.results.map((r, i) => <li key={i} className={tone(r.status)}>{r.message}</li>)}
                </ul>
              )}
            </div>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
}
