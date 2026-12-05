import React, { useEffect, useState, useRef } from "react";
import axios from "axios";
import Cookies from "js-cookie";
import { Notification } from "../../Notification";

function CustomDropdown({
  label,
  options,
  value,
  onChange,
  placeholder,
  disabled,
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef();

  useEffect(() => {
    const handleClick = (e) => {
      if (ref.current && !ref.current.contains(e.target)) setOpen(false);
    };
    document.addEventListener("mousedown", handleClick);
    return () => document.removeEventListener("mousedown", handleClick);
  }, []);

  return (
    <div className="relative w-full" ref={ref}>
      <label className="block text-[12px] font-[600] text-gray-700 mb-1">
        {label}
        <span className="text-red-500">*</span>
      </label>
      <button
        type="button"
        className={`w-full flex justify-between items-center border rounded px-2 py-2 text-[12px] bg-white transition-all duration-200
          ${open ? "ring-2 ring-brand-primary bg-brand-secondary/8" : ""}
          ${disabled ? "bg-gray-100 cursor-not-allowed" : "hover:bg-brand-secondary/8"}
          focus:outline-none focus:ring-2 focus:ring-brand-primary
        `}
        onClick={() => !disabled && setOpen((o) => !o)}
        disabled={disabled}
        tabIndex={0}
      >
        <span className={value ? "text-gray-800" : "text-gray-400"}>
          {value || placeholder}
        </span>
        <svg
          className={`w-4 h-4 ml-2 transition-transform ${
            open ? "rotate-180" : ""
          }`}
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          viewBox="0 0 24 24"
        >
          <path d="M19 9l-7 7-7-7" />
        </svg>
      </button>
      <div
        className={`absolute left-0 right-0 z-10 bg-white border rounded shadow-lg mt-1 transition-all duration-200 origin-top
          ${
            open
              ? "scale-y-100 opacity-100"
              : "scale-y-95 opacity-0 pointer-events-none"
          }
        `}
        style={{ maxHeight: 180, overflowY: "auto" }}
      >
        {options.map((opt) => (
          <div
            key={opt}
            className={`px-3 py-2 text-[12px] cursor-pointer hover:bg-brand-secondary/8 transition-colors
              ${
                opt === value ? "bg-brand-secondary/16 font-semibold text-brand-primary" : ""
              }
            `}
            onClick={() => {
              onChange(opt);
              setOpen(false);
            }}
          >
            {opt}
          </div>
        ))}
      </div>
    </div>
  );
}

// Ticket photos and message length: the same limits as the server (backend services/TicketController.js)
const MAX_IMAGES = 3;
const IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"];
const MESSAGE_MAX = 2000;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export default function AddCase({ isOpen, onClose, refresh }) {
  const [category, setCategory] = useState("");
  const [subcategory, setSubcategory] = useState("");
  const [awbType, setAwbType] = useState("");
  const [awbInputType, setAwbInputType] = useState("");
  const [awbNumbers, setAwbNumbers] = useState([]);
  const [message, setMessage] = useState("");
  const [attachments, setAttachments] = useState([]);
  // optional: where support replies are emailed (empty = the registered email)
  const [replyEmail, setReplyEmail] = useState("");
  const [userDetails, setUserDetails] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  const REACT_APP_BACKEND_URL = process.env.REACT_APP_BACKEND_URL;

  // Subcategories that need the AWB — same list as the server's (backend services/ticketRules.js AWB_REQUIRED),
  // which also refuses a second open ticket of the same kind or for the same AWB, pickup / delivery tickets
  // before they are late, and weight disputes / claims outside their 48-hour windows (its message is shown).
  const awbRequired = {
    "Shipment Dispute": ["Issue Over Weight Discrepancy", "Issues with Delivered Shipment", "Status Mismatch Issues", "Delivered Not Received", "Wrong/Damaged/Partial/Empty Package Delivered"],
    "Pickup & Delivery": ["Delay in Forward Delivery", "Delay in RTO Delivery", "Delay in Pickup", "Shipment Showing as Lost/Damaged in Tracking", "Shipment picked up but status is incorrect"],
    "Shipment NDR & RTO": ["Issue Over Undelivered Shipment", "Request to Mark Shipment as RTO"],
    "Technical Support": ["Order/Shipment Cancellation"],
    Finance: ["Request to Revise shipping charges"],
    Claims: ["Issues with Lost/Damaged/Wrong delivery etc claim amount"],
  };
  const ticketHint = {
    "Delay in Pickup": "Can be raised once the estimated pickup date has passed and the shipment is still not picked up.",
    "Delay in Forward Delivery": "Can be raised once the expected delivery date (EDD) has passed.",
    "Issue Over Weight Discrepancy": "Within 48 hours of the discrepancy, raise the dispute from Weight Discrepancy (with photos) instead.",
    "Delivered Not Received": "Must be raised within 48 hours of delivery.",
    "Wrong/Damaged/Partial/Empty Package Delivered": "Must be raised within 48 hours of delivery.",
    "Issues with Lost/Damaged/Wrong delivery etc claim amount": "Claims must be raised within 48 hours of delivery / the shipment being marked lost or damaged.",
  };
  const awbNeeded = (awbRequired[category] || []).includes(subcategory);
  const categories = [
    "Shipment Dispute",
    "Finance",
    "Pickup & Delivery",
    "Shipment NDR & RTO",
    "KYC & Bank Verification",
    "Technical Support",
    "Billing & Taxation",
    "Claims",
    "Others",
  ];
  const subcategories = {
    "Shipment Dispute": [
      "Issue Over Weight Discrepancy",
      "Issues with Delivered Shipment",
      "Status Mismatch Issues",
      "Delivered Not Received",
      "Wrong/Damaged/Partial/Empty Package Delivered",
    ],
    Finance: [
      "Delay in COD Remittance",
      "Request to Hold COD Remittance",
      "Transfer Wallet Amount into My Bank Account",
      "Issue in Recharging Wallet",
      "Request to Revise shipping charges",
      "Wallet Showing Negative Balance",
    ],
    "Pickup & Delivery": [
      "Delay in Forward Delivery",
      "Delay in RTO Delivery",
      "Delay in Pickup",
      "Shipment Showing as Lost/Damaged in Tracking",
      "Shipment picked up but status is incorrect",
    ],
    "Shipment NDR & RTO": [
      "Issue Over Undelivered Shipment",
      "Request to Mark Shipment as RTO",
    ],
    "KYC & Bank Verification": [
      "Issues with KYC Verification",
      "Request to Unfreeze KYC",
      "Request to Unfreeze Bank Details",
    ],
    "Technical Support": [
      "Issues with Channel & API Integration",
      "Request to Managing Orders",
      "Order/Shipment Cancellation",
    ],
    "Billing & Taxation": [
      "Account Ledger Statement Needed",
      "TDS Form Required for Tax Return",
      "Issue with Invoice",
      "Need Help with GST",
    ],
    Claims: [
      "Issues with Lost/Damaged/Wrong delivery etc claim amount",
      "Credit Note Details Required",
    ],
    Others: [
      "Issues with WhatsApp Communication",
      "Issues with Tracking page",
      "Issues with COD Remmitance terms",
      "My Issue is Not Listed",
      "Enable/Disable Click to Call Service",
    ],
  };

  useEffect(() => {
    const fetchUserDetails = async () => {
      try {
        const token = Cookies.get("session");
        const response = await axios.get(
          `${REACT_APP_BACKEND_URL}/user/getUserDetails`,
          { headers: { authorization: `Bearer ${token}` } }
        );
        if (response.data.success) setUserDetails(response.data.user);
      } catch (error) {}
    };
    if (isOpen) fetchUserDetails();
  }, [isOpen, REACT_APP_BACKEND_URL]);

  const resetForm = () => {
    setCategory("");
    setSubcategory("");
    setAwbType("");
    setAwbInputType("");
    setAwbNumbers([]);
    setMessage("");
    setAttachments([]);
    setReplyEmail("");
    onClose();
  };

  // Up to 3 JPG / PNG / WebP images, 10 MB each (the server checks the same and re-saves them as JPEG)
  const handleFileChange = (e) => {
    const next = [...attachments];
    for (const file of Array.from(e.target.files || [])) {
      if (!IMAGE_TYPES.includes(file.type)) {
        Notification(`"${file.name}" is not a JPG, PNG or WebP image.`, "info");
        continue;
      }
      if (file.size > 10 * 1024 * 1024) {
        Notification(`"${file.name}" is larger than 10 MB.`, "info");
        continue;
      }
      if (next.length >= MAX_IMAGES) {
        Notification(`You can attach at most ${MAX_IMAGES} images.`, "info");
        break;
      }
      next.push(file);
    }
    e.target.value = ""; // the same file can be picked again after removing it
    setAttachments(next);
  };

  // AWBs from an uploaded list: every cell of an Excel sheet, or every word of a csv / txt file
  const readAwbFile = async (file) => {
    if (/\.(xlsx|xls)$/i.test(file.name)) {
      const XLSX = await import("xlsx");
      const book = XLSX.read(await file.arrayBuffer(), { type: "array" });
      const rows = XLSX.utils.sheet_to_json(book.Sheets[book.SheetNames[0]], { header: 1, blankrows: false });
      return rows.flat().map((cell) => String(cell ?? "").trim()).filter(Boolean);
    }
    return (await file.text()).split(/[\s,]+/).map((a) => a.trim()).filter(Boolean);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!category || !subcategory || !message) {
      Notification("Please fill all required fields.","info");
      return;
    }
    if (awbNeeded && !awbNumbers.some((a) => String(a || "").trim())) {
      Notification(`Please enter the AWB number for "${subcategory}".`, "info");
      return;
    }
    if (!userDetails) {
      Notification("Could not load your account details. Please try again.","error");
      return;
    }
    if (message.length > MESSAGE_MAX) {
      Notification(`The message is too long: ${message.length} characters, at most ${MESSAGE_MAX}.`, "info");
      return;
    }
    if (replyEmail.trim() && !EMAIL_RE.test(replyEmail.trim())) {
      Notification(`"${replyEmail.trim()}" is not a valid email address. Correct it, or leave it empty to get replies at your registered email.`, "info");
      return;
    }
    if (submitting) return;
    setSubmitting(true);
    try {
      const formData = new FormData();
      formData.append("category", category);
      formData.append("subcategory", subcategory);
      if (awbType) formData.append("awbType", awbType);
      if (awbNumbers.length > 0)
        formData.append("awbNumbers", awbNumbers.join(","));
      formData.append("message", message);
      formData.append("fullname", userDetails.fullname || "");
      formData.append("phoneNumber", userDetails.phoneNumber || "");
      formData.append("email", userDetails.email || "");
      formData.append("isAdmin", userDetails.isAdmin === true);
      formData.append("company", userDetails.company || "");
      if (replyEmail.trim()) formData.append("replyEmail", replyEmail.trim());
      attachments.forEach((file) => formData.append("attachments", file));
      const token = Cookies.get("session");
      await axios.post(`${REACT_APP_BACKEND_URL}/support`, formData, {
        headers: { Authorization: `Bearer ${token}` },
      });
      Notification("Your case has been created successfully!","success");
      resetForm();
      if (refresh) refresh(true);
    } catch (error) {
      Notification(error.response?.data?.message || "Error creating case. Please try again.","error");
    } finally {
      setSubmitting(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 flex items-center justify-center bg-gray-600 bg-opacity-50 backdrop-blur-sm px-2 z-[1000] animate-fadeIn"
      style={{ animation: "fadeInModal 0.3s cubic-bezier(.4,0,.2,1)" }}
    >
      <form
        className="bg-white p-4 md:p-6 rounded-lg shadow-lg w-full max-w-3xl flex flex-col gap-4 animate-modalPop max-h-[90vh] overflow-y-auto relative"
        onSubmit={handleSubmit}
        encType="multipart/form-data"
        style={{ animation: "modalPop 0.4s cubic-bezier(.4,0,.2,1)" }}
      >
        {/* Cross Button */}
        <button
          type="button"
          onClick={onClose}
          className="absolute top-2 right-2 text-gray-400 hover:text-brand-primary bg-gray-100 hover:bg-brand-secondary/8 rounded-full p-1 transition z-10"
          aria-label="Close"
        >
          <svg
            width="20"
            height="20"
            viewBox="0 0 20 20"
            className="pointer-events-none"
          >
            <line
              x1="5"
              y1="5"
              x2="15"
              y2="15"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
            />
            <line
              x1="15"
              y1="5"
              x2="5"
              y2="15"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
            />
          </svg>
        </button>
        <h2 className="text-lg font-semibold text-gray-700 text-[14px]">
          Create Ticket
        </h2>
        {/* Category & Subcategory in one row (mobile: stacked) */}
        <div className="flex flex-col md:flex-row gap-2">
          <div className="w-full md:w-1/2">
            <CustomDropdown
              label="Category"
              options={categories}
              value={category}
              onChange={(val) => {
                setCategory(val);
                setSubcategory("");
              }}
              placeholder="Select category"
              disabled={false}
            />
          </div>
          <div className="w-full md:w-1/2">
            <CustomDropdown
              label="Subcategory"
              options={category ? subcategories[category] || [] : []}
              value={subcategory}
              onChange={setSubcategory}
              placeholder="Select subcategory"
              disabled={!category}
            />
          </div>
        </div>
        {/* AWB Type */}
        <div>
          <label className="block text-[12px] font-[600] text-gray-700 mb-1">
            AWB Number Type {awbNeeded ? <span className="text-red-500">*</span> : <span className="font-normal text-gray-400">(optional)</span>}
          </label>
          {ticketHint[subcategory] && (
            <p className="text-[11px] text-gray-500 mb-1">{ticketHint[subcategory]}</p>
          )}
          <div className="flex gap-4">
  <label className="flex items-center cursor-pointer text-[12px]">
    <input
      type="radio"
      name="awbType"
      value="single"
      checked={awbType === "single"}
      onChange={() => { setAwbType("single"); setAwbInputType(""); setAwbNumbers([]); }}
      className="accent-brand-primary mr-1 focus:ring-0 focus:outline-none"
      style={{ boxShadow: "none" }}
    /> <span className="ml-1 text-gray-700">Single</span>
  </label>
  <label className="flex items-center cursor-pointer text-[12px]">
    <input
      type="radio"
      name="awbType"
      value="multiple"
      checked={awbType === "multiple"}
      onChange={() => { setAwbType("multiple"); setAwbInputType(""); setAwbNumbers([]); }}
      className="accent-brand-primary mr-1 focus:ring-0 focus:outline-none"
      style={{ boxShadow: "none" }}
    /> <span className="ml-1 text-gray-700">Multiple</span>
  </label>
</div>

        </div>
        {/* AWB Input */}
        {awbType === "single" && (
          <div>
            <label className="block text-[12px] font-[600] text-gray-700 mb-1">
              AWB Number
            </label>
            <input
              type="text"
              className="w-full border rounded px-2 py-2 text-[12px] focus:ring-2 focus:ring-brand-primary transition bg-white focus:outline-none"
              value={awbNumbers[0] || ""}
              onChange={(e) => setAwbNumbers([e.target.value])}
              placeholder="Enter AWB number"
              style={{ boxShadow: "none" }}
            />
          </div>
        )}
        {awbType === "multiple" && (
          <div>
            <label className="block text-[12px] font-[600] text-gray-700 mb-1">
              AWB Input Method
            </label>
            <div className="flex gap-4">
              <label className="flex items-center cursor-pointer text-[12px]">
                <input
                  type="radio"
                  name="awbInputType"
                  value="manual"
                  checked={awbInputType === "manual"}
                  onChange={() => {
                    setAwbInputType("manual");
                    setAwbNumbers([]);
                  }}
                  className="accent-brand-primary mr-1 focus:ring-0 focus:outline-none"
                  style={{ boxShadow: "none" }}
                />{" "}
                <span className="ml-1">Enter Manually</span>
              </label>
              <label className="flex items-center cursor-pointer text-[12px]">
                <input
                  type="radio"
                  name="awbInputType"
                  value="upload"
                  checked={awbInputType === "upload"}
                  onChange={() => {
                    setAwbInputType("upload");
                    setAwbNumbers([]);
                  }}
                  className="accent-brand-primary mr-1 focus:ring-0 focus:outline-none"
                  style={{ boxShadow: "none" }}
                />{" "}
                <span className="ml-1">Upload File</span>
              </label>
            </div>
            {awbInputType === "manual" && (
              <textarea
                className="w-full border rounded px-2 py-1 mt-2 text-[12px] focus:ring-2 focus:ring-brand-primary transition bg-white focus:outline-none"
                rows={2}
                value={awbNumbers.join(", ")}
                onChange={(e) =>
                  setAwbNumbers(e.target.value.split(",").map((a) => a.trim()))
                }
                placeholder="Enter AWB numbers separated by commas"
                style={{ boxShadow: "none" }}
              />
            )}
            {awbInputType === "upload" && (
              <label className="flex flex-col items-start mt-2 w-full">
                <span className="mb-1 text-[12px] text-gray-500">
                  Upload .xlsx, .xls, .csv, .txt
                </span>
                <div className="relative w-full">
                  <input
                    type="file"
                    accept=".xlsx,.xls,.csv,.txt"
                    className="opacity-0 absolute inset-0 w-full h-full cursor-pointer"
                    onChange={async (e) => {
                      const file = e.target.files[0];
                      if (!file) return;
                      try {
                        setAwbNumbers(await readAwbFile(file));
                      } catch (error) {
                        Notification("Could not read this file.", "error");
                      }
                    }}
                  />
                  <div className="flex items-center gap-2 border border-dashed border-brand-primary rounded px-3 py-2 bg-brand-secondary/10 text-brand-primary text-[12px] cursor-pointer hover:bg-brand-secondary/16 transition">
                    <svg
                      className="w-4 h-4 mr-1"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      viewBox="0 0 24 24"
                    >
                      <path d="M4 16v2a2 2 0 002 2h12a2 2 0 002-2v-2M7 10l5 5 5-5M12 15V3" />
                    </svg>
                    <span>Choose file</span>
                  </div>
                </div>
              </label>
            )}
          </div>
        )}
        {/* Message */}
        <div>
          <label className="block text-[12px] font-[600] text-gray-700 mb-1">
            Tell us about your issue<span className="text-red-500">*</span>
          </label>
          {/* drag the bottom-right corner to make it taller */}
          <textarea
            className="w-full min-h-[110px] max-h-[60vh] border rounded px-2 py-1.5 text-[12px] leading-5 focus:ring-2 focus:ring-brand-primary transition bg-white focus:outline-none resize-y"
            rows={5}
            value={message}
            maxLength={MESSAGE_MAX}
            onChange={(e) => setMessage(e.target.value.slice(0, MESSAGE_MAX))}
            required
            placeholder="Describe your issue"
            style={{ boxShadow: "none" }}
          />
          <p className={`text-[11px] text-right ${message.length >= MESSAGE_MAX ? "text-red-600 font-[600]" : "text-gray-400"}`}>
            {message.length}/{MESSAGE_MAX} characters
          </p>
        </div>
        {/* Email for replies (optional) */}
        <div>
          <label className="block text-[12px] font-[600] text-gray-700 mb-1">
            Email for replies <span className="font-normal text-gray-400">(optional)</span>
          </label>
          <input
            type="email"
            value={replyEmail}
            maxLength={254}
            onChange={(e) => setReplyEmail(e.target.value)}
            placeholder={userDetails?.email || "name@example.com"}
            className={`w-full border rounded px-2 py-1.5 text-[12px] bg-white focus:outline-none focus:ring-2 focus:ring-brand-primary ${replyEmail.trim() && !EMAIL_RE.test(replyEmail.trim()) ? "border-red-400" : ""}`}
            style={{ boxShadow: "none" }}
          />
          <p className="text-[11px] text-gray-500 mt-0.5">
            Our replies to this ticket are emailed here. Leave it empty to get them at your registered email
            {userDetails?.email ? ` (${userDetails.email})` : ""}.
          </p>
        </div>
        {/* Attachments */}
        <div>
          <label className="block text-[12px] font-[600] text-gray-700 mb-1">
            Images (optional, up to {MAX_IMAGES})
          </label>
          <label className="flex flex-col items-start w-full">
            <span className="mb-1 text-[12px] text-gray-500">
              JPG, PNG or WebP · up to 10 MB each · {attachments.length}/{MAX_IMAGES} added
            </span>
            <div className="relative w-full">
              <input
                type="file"
                multiple
                disabled={attachments.length >= MAX_IMAGES}
                accept={IMAGE_TYPES.join(",")}
                className="opacity-0 absolute inset-0 w-full h-full cursor-pointer"
                onChange={handleFileChange}
              />
              <div className="flex items-center gap-2 border border-dashed border-brand-primary rounded px-3 py-2 bg-brand-secondary/10 text-brand-primary text-[12px] cursor-pointer hover:bg-brand-secondary/16 transition">
                <svg
                  className="w-4 h-4 mr-1"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  viewBox="0 0 24 24"
                >
                  <path d="M4 16v2a2 2 0 002 2h12a2 2 0 002-2v-2M7 10l5 5 5-5M12 15V3" />
                </svg>
                <span>{attachments.length >= MAX_IMAGES ? "Maximum images added" : "Choose images"}</span>
              </div>
            </div>
            {attachments.length > 0 && (
              <div className="mt-1 flex flex-wrap gap-1">
                {attachments.map((file, idx) => (
                  <span
                    key={idx}
                    className="bg-brand-secondary/10 text-brand-primary pl-2 pr-1 py-0.5 rounded text-[11px] inline-flex items-center gap-1"
                  >
                    {file.name}
                    <button
                      type="button"
                      aria-label={`Remove ${file.name}`}
                      onClick={(e) => { e.preventDefault(); setAttachments(attachments.filter((_, j) => j !== idx)); }}
                      className="w-4 h-4 rounded-full hover:bg-brand-secondary/20 leading-none"
                    >
                      ×
                    </button>
                  </span>
                ))}
              </div>
            )}
          </label>
        </div>
        {/* Fixed Buttons */}

        {/* Fixed Footer Buttons Inside Modal */}
        <div className="sticky -bottom-4 md:-bottom-6 -mx-4 md:-mx-6 -mb-4 md:-mb-6 mt-auto bg-white border-t border-gray-200 px-4 md:px-6 py-3 flex justify-between md:justify-end gap-2 z-20">
          <button
            type="button"
            onClick={resetForm}
            className="border border-gray-200 text-gray-600 px-3 py-2 rounded-lg bg-white font-semibold text-[12px] hover:bg-gray-50 transition w-1/2 md:w-auto"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="bg-brand-primary text-white px-4 py-2 rounded-lg font-semibold text-[12px] hover:bg-green-600 transition w-1/2 md:w-auto disabled:opacity-50"
          >
            {submitting ? "Submitting..." : "Submit"}
          </button>
        </div>

        {/* Animations */}
        <style>{`
          @keyframes fadeInModal {
            from { opacity: 0; }
            to { opacity: 1; }
          }
          .animate-fadeIn { animation: fadeInModal 0.3s; }
          @keyframes modalPop {
            0% { transform: scale(0.95) translateY(30px); opacity: 0; }
            100% { transform: scale(1) translateY(0); opacity: 1; }
          }
          .animate-modalPop { animation: modalPop 0.3s; }
        `}</style>
      </form>
    </div>
  );
}
