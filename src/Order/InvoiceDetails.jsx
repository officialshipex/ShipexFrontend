import React, { useEffect, useRef, useState } from "react";
import { FiFileText, FiUploadCloud } from "react-icons/fi";
import { Notification } from "../Notification";
import { INVOICE_NUMBER_HINT, INVOICE_DOC_ACCEPT, MAX_INVOICE_DOC_MB, todayIst, openInvoiceDoc } from "../utils/sellerInvoice";

// Cargo (B2B) order form: the seller's own invoice. Number + date required, value = the order total (read-only),
// copy optional — without it the system generates the invoice PDF (uploaded after the order is saved — see PaymentDetails.js).
// utils/sellerInvoice.js has the rules. needInvoice: sent here from Ship Now because the invoice was incomplete.
const InvoiceDetails = ({ amount, invoice, setInvoice, savedDocName, orderId, needInvoice = false }) => {
  const fileRef = useRef(null);
  const cardRef = useRef(null);
  useEffect(() => {
    if (needInvoice) cardRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [needInvoice]);
  const [opening, setOpening] = useState(false);
  const set = (k, v) => setInvoice((prev) => ({ ...prev, [k]: v }));
  const inputCls = "w-full border rounded-lg px-3 py-2 text-[12px] outline-none focus:ring-1 focus:ring-brand-primary";

  const viewSaved = async () => {
    setOpening(true);
    try {
      await openInvoiceDoc(orderId);
    } catch {
      Notification("Could not open the uploaded invoice copy. Please try again.", "error");
    } finally {
      setOpening(false);
    }
  };

  return (
    <div
      ref={cardRef}
      className={`border border-brand-primary flex flex-col mt-4 rounded-lg p-4 bg-white hover:shadow-sm transition-shadow scroll-mt-4 ${needInvoice ? "ring-2 ring-amber-300" : ""}`}
    >
      <h2 className="text-[14px] font-[600] text-gray-700 mb-1 text-center md:text-left flex items-center gap-2">
        <span className="bg-brand-primary text-white rounded-lg p-2">
          <FiFileText className="text-[14px]" />
        </span>
        Invoice Details
      </h2>
      <p className="text-[12px] text-gray-500 mb-3">Your invoice for this shipment. The courier receives these details.</p>
      {needInvoice && (
        <div className="mb-3 rounded-lg bg-amber-50 border border-amber-200 px-3 py-2 text-[12px] text-amber-800">
          This order can't be shipped yet. Add the invoice number and invoice date, save, then ship it again.
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 font-[600] text-[12px] text-gray-700">
        <div>
          <label className="block">
            Invoice number <span className="text-red-500">*</span>
          </label>
          <input
            type="text"
            value={invoice.number}
            maxLength={16}
            onChange={(e) => set("number", e.target.value.replace(/\s/g, ""))}
            className={inputCls}
            placeholder="e.g. INV/26/0412"
          />
          <p className="text-[10px] text-gray-400 font-[500] mt-1">{INVOICE_NUMBER_HINT}</p>
        </div>
        <div>
          <label className="block">Invoice value</label>
          <input
            type="text"
            readOnly
            tabIndex={-1}
            value={`₹${Number(amount || 0).toFixed(2)}`}
            className={`${inputCls} bg-gray-50 text-gray-500 cursor-not-allowed`}
          />
          <p className="text-[10px] text-gray-400 font-[500] mt-1">Same as the order total</p>
        </div>
        <div>
          <label className="block">
            Invoice date <span className="text-red-500">*</span>
          </label>
          <input
            type="date"
            value={invoice.date}
            max={todayIst()}
            min="2017-07-01"
            onChange={(e) => set("date", e.target.value)}
            className={inputCls}
          />
        </div>
      </div>

      <div className="mt-3 text-[12px] text-gray-700">
        <label className="block font-[600]">
          Invoice copy <span className="text-gray-400 font-[500]">(Optional)</span>
        </label>
        <input
          ref={fileRef}
          type="file"
          accept={INVOICE_DOC_ACCEPT}
          className="hidden"
          onChange={(e) => {
            set("file", e.target.files?.[0] || null);
            e.target.value = "";
          }}
        />
        <div
          onClick={() => fileRef.current?.click()}
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            const f = e.dataTransfer.files?.[0];
            if (f) set("file", f);
          }}
          className="mt-1 rounded-lg border-2 border-dashed border-gray-300 hover:border-brand-primary px-4 py-4 flex flex-col items-center gap-1 text-center cursor-pointer transition-colors"
        >
          <FiUploadCloud className="text-[20px] text-gray-400" />
          {invoice.file ? (
            <span className="font-[600] text-gray-700 break-all">{invoice.file.name}</span>
          ) : (
            <span className="text-gray-500">{savedDocName ? "Upload a new copy to replace it" : "Upload invoice document"}</span>
          )}
          <span className="text-[10px] text-gray-400">PDF, JPG, PNG or WEBP · max {MAX_INVOICE_DOC_MB} MB</span>
        </div>
        <div className="flex flex-wrap items-center gap-3 mt-2">
          {invoice.file && (
            <button type="button" onClick={() => set("file", null)} className="text-red-500 hover:underline">
              Remove selected file
            </button>
          )}
          {savedDocName && orderId && (
            <span className="text-gray-500">
              Uploaded: <span className="font-[600] text-gray-700">{savedDocName}</span>{" "}
              <button type="button" disabled={opening} onClick={viewSaved} className="text-brand-primary font-[600] hover:underline disabled:opacity-60">
                View
              </button>
            </span>
          )}
        </div>
        <div className="mt-2 rounded-lg bg-brand-secondary/10 px-3 py-2 text-[11px] text-gray-600">
          We recommend uploading a copy of the invoice for a smoother pickup and to avoid delays. If you don't, the system generates the invoice from these details.
        </div>
      </div>
    </div>
  );
};

export default InvoiceDetails;
