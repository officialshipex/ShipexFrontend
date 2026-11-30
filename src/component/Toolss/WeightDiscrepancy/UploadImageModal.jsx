import React, { useEffect, useState } from "react";
import axios from "axios";
import Cookies from "js-cookie";
import { Notification } from "../../../Notification";
import { FiAlertCircle, FiUploadCloud, FiCamera, FiCheck } from "react-icons/fi";
import { FaTimes } from "react-icons/fa";
import { DISPUTE_PHOTOS, DISPUTE_WINDOW_HOURS, disputeTimeLeft, formatDisputeDeadline } from "../../../Common/weightDispute";

// Raise a dispute on a weight discrepancy: a remark + 4 clear photos (Common/weightDispute.js DISPUTE_PHOTOS), only
// within 48 hours of the discrepancy (the backend checks both again). Brand colours = the company's (brand-*).
// Accepts the props both callers use: NewDiscrepancy (awbNumber, onClose, setRefresh*) and AllDiscrepancy
// (disputeAwbNumber, setIsOpen).
const MAX_MB = 8;

const UploadImageModal = ({ onClose, setIsOpen, awbNumber, disputeAwbNumber, discrepancy, setRefresh1, setRefresh }) => {
    const awb = awbNumber || disputeAwbNumber;
    const close = () => { if (onClose) onClose(); else if (setIsOpen) setIsOpen(false); };
    const [files, setFiles] = useState({});
    const [previews, setPreviews] = useState({});
    const [text, setText] = useState("");
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState("");

    const REACT_APP_BACKEND_URL = process.env.REACT_APP_BACKEND_URL;

    useEffect(() => () => { Object.values(previews).forEach((u) => u && URL.revokeObjectURL(u)); }, [previews]);

    const win = discrepancy ? disputeTimeLeft(discrepancy) : null;
    const closed = !!win && !win.open;
    const count = DISPUTE_PHOTOS.filter((p) => files[p.field]).length;
    const ready = !closed && text.trim().length > 0 && count === DISPUTE_PHOTOS.length;

    const pick = (field, f) => {
        setError("");
        if (!f) return;
        if (!/^image\//i.test(f.type)) { setError("Please choose a photo (JPG, PNG, …)."); return; }
        if (f.size > MAX_MB * 1024 * 1024) { setError(`Each photo must be ${MAX_MB} MB or smaller.`); return; }
        setFiles((p) => ({ ...p, [field]: f }));
        setPreviews((p) => ({ ...p, [field]: URL.createObjectURL(f) }));
    };

    const handleSubmit = async () => {
        if (!ready || loading) return;
        setLoading(true);
        setError("");
        try {
            const formData = new FormData();
            formData.append("awbNumber", awb);
            formData.append("text", text.trim());
            DISPUTE_PHOTOS.forEach((p) => { if (files[p.field]) formData.append(p.field, files[p.field]); });

            const token = Cookies.get("session");
            const response = await axios.post(`${REACT_APP_BACKEND_URL}/dispreancy/raiseDiscrepancies`, formData, {
                headers: { "Content-Type": "multipart/form-data", authorization: `Bearer ${token}` },
            });
            Notification(response.data.message || "Dispute raised successfully", "success");
            if (setRefresh) setRefresh(true);
            if (setRefresh1) setRefresh1(true);
            close();
        } catch (err) {
            const msg = err.response?.data?.message || "Could not raise the dispute. Please try again.";
            setError(msg);
            Notification(msg, "error");
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="fixed inset-0 flex items-end sm:items-center justify-center bg-black/40 backdrop-blur-sm z-[1000] animate-in fade-in duration-300">
            <div className="bg-white p-5 sm:p-6 rounded-t-2xl sm:rounded-lg shadow-sm w-full sm:w-[560px] max-h-[92vh] overflow-y-auto relative animate-popup-in border border-gray-100">

                <div className="mb-3">
                    <h2 className="text-[14px] sm:text-[16px] font-bold text-gray-700 flex items-center gap-2">
                        <div className="bg-brand-secondary/16 p-2 rounded-lg text-brand-primary"><FiUploadCloud size={18} /></div>
                        Raise Discrepancy
                    </h2>
                    <p className="text-[10px] sm:text-[12px] text-gray-500 mt-1">Submit evidence for the weight discrepancy</p>
                </div>

                <div className="bg-orange-50 border border-orange-100 rounded-lg px-3 py-2 mb-3 flex items-center gap-2">
                    <FiAlertCircle className="text-orange-500" size={16} />
                    <span className="text-[11px] sm:text-[13px] font-semibold text-orange-700">AWB: <span className="font-bold">{awb}</span></span>
                </div>

                <div className={`rounded-lg border px-3 py-2 mb-4 text-[11px] sm:text-[12px] ${closed ? "border-red-200 bg-red-50 text-red-700" : "border-amber-200 bg-amber-50 text-amber-800"}`}>
                    {closed
                        ? <>The time to raise a dispute ended on <b>{formatDisputeDeadline(win?.deadline)}</b>. The charge is accepted automatically.</>
                        : <>A dispute can be raised within {DISPUTE_WINDOW_HOURS} hours of the discrepancy{win?.deadline ? <> — until <b>{formatDisputeDeadline(win.deadline)}</b> ({win.label})</> : ""}. After that it is accepted automatically. Upload <b>4 clear photos</b>.</>}
                </div>

                <div className="grid grid-cols-2 gap-2.5 mb-4">
                    {DISPUTE_PHOTOS.map((p, i) => (
                        <label key={p.field} className={`relative rounded-xl border-2 border-dashed cursor-pointer overflow-hidden flex flex-col transition-all ${previews[p.field] ? "border-brand-primary" : "border-gray-200 hover:border-brand-primary"} ${closed ? "opacity-50 pointer-events-none" : ""}`}>
                            <div className="aspect-[4/3] bg-gray-50 flex items-center justify-center">
                                {previews[p.field]
                                    ? <img src={previews[p.field]} alt={p.label} className="w-full h-full object-cover" />
                                    : <FiCamera size={22} className="text-gray-400" />}
                            </div>
                            <div className="px-2 py-1.5 text-[10px] sm:text-[11px] leading-tight font-semibold text-gray-700 flex items-start gap-1">
                                {previews[p.field] ? <FiCheck className="text-brand-primary mt-0.5 shrink-0" /> : <span className="text-gray-400 shrink-0">{i + 1})</span>}
                                <span>{p.label}</span>
                            </div>
                            <input type="file" accept="image/*" className="hidden" disabled={closed}
                                onChange={(e) => { pick(p.field, e.target.files?.[0] || null); e.target.value = ""; }} />
                        </label>
                    ))}
                </div>

                <div>
                    <label className="block mb-1.5 font-bold text-[10px] sm:text-[12px] text-gray-600 uppercase tracking-tight">Remarks</label>
                    <textarea
                        className="w-full border border-gray-200 rounded-xl placeholder:text-[11px] text-[11px] sm:text-[13px] text-gray-700 p-3 focus:outline-none focus:ring-2 focus:ring-brand-primary/20 focus:border-brand-primary transition-all min-h-[80px] disabled:bg-gray-50"
                        placeholder="Why is the charged weight wrong? (e.g. the packed weight is 480 g, as in the photo)"
                        rows="3"
                        disabled={closed}
                        value={text}
                        onChange={(e) => setText(e.target.value)}
                    />
                </div>
                {error && <p className="text-[11px] sm:text-[12px] text-red-600 mt-2">{error}</p>}

                <div className="flex justify-between items-center mt-5 gap-3">
                    <span className="text-[10px] sm:text-[12px] text-gray-500">{count}/{DISPUTE_PHOTOS.length} photos</span>
                    <div className="flex gap-2">
                        <button onClick={close} className="bg-gray-50 border border-gray-200 px-4 py-2 rounded-lg text-[10px] sm:text-[12px] font-bold text-gray-600 hover:text-brand-primary hover:border-brand-primary transition-all">
                            Cancel
                        </button>
                        <button
                            className={`py-2 px-6 bg-brand-primary text-white rounded-lg text-[10px] sm:text-[12px] font-bold hover:opacity-90 transition-all flex items-center justify-center gap-2 ${(!ready || loading) ? "opacity-50 cursor-not-allowed" : ""}`}
                            onClick={handleSubmit}
                            disabled={!ready || loading}
                        >
                            {loading ? (<><div className="w-3 h-3 border-2 border-white/30 border-t-white rounded-full animate-spin" />Uploading…</>) : "Submit Request"}
                        </button>
                    </div>
                </div>

                <button className="absolute top-4 right-4 text-gray-500 hover:text-gray-700 transition-all" onClick={close}>
                    <FaTimes size={16} />
                </button>
            </div>
        </div>
    );
};

export default UploadImageModal;
