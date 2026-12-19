import axios from "axios";
import Cookies from "js-cookie";

// Cargo (B2B) orders: the seller's own invoice — number + date required, copy optional. Same rules as the backend
// (Shipex-backend B2B/utils/sellerInvoice.js). The invoice value is always the order total.

export const INVOICE_NUMBER_HINT = "Up to 16 characters: letters, numbers, - and / (GST rule)";
const INVOICE_NUMBER_RE = /^[A-Za-z0-9/-]{1,16}$/;

// today in India as YYYY-MM-DD (the date picker's max)
export const todayIst = () => new Date(Date.now() + 5.5 * 60 * 60 * 1000).toISOString().slice(0, 10);

export function invoiceNumberError(v) {
  const n = String(v || "").trim();
  if (!n) return "Invoice number is required";
  if (!INVOICE_NUMBER_RE.test(n)) return `Invoice number: ${INVOICE_NUMBER_HINT}`;
  return "";
}

export function invoiceDateError(ymd) {
  if (!ymd) return "Invoice date is required";
  if (!/^\d{4}-\d{2}-\d{2}$/.test(ymd)) return "Enter a valid invoice date";
  if (ymd < "2017-07-01") return "Invoice date is too old";
  if (ymd > todayIst()) return "Invoice date cannot be in the future";
  return "";
}

export const INVOICE_DOC_ACCEPT = "application/pdf,image/jpeg,image/png,image/webp";
const DOC_TYPES = ["application/pdf", "image/jpeg", "image/png", "image/webp"];
export const MAX_INVOICE_DOC_MB = 5;

export function invoiceFileError(f) {
  if (!f) return "";
  if (!DOC_TYPES.includes(f.type)) return "Invoice copy: upload a PDF, JPG, PNG or WEBP file";
  if (f.size > MAX_INVOICE_DOC_MB * 1024 * 1024) return `Invoice copy must be ${MAX_INVOICE_DOC_MB} MB or smaller`;
  return "";
}

const backend = () => process.env.REACT_APP_BACKEND_URL;
const auth = () => ({ Authorization: `Bearer ${Cookies.get("session")}` });

// upload / replace the invoice copy of a (not yet booked) Cargo order
export async function uploadInvoiceDoc(orderId, file) {
  const form = new FormData();
  form.append("file", file);
  await axios.post(`${backend()}/order/sellerInvoiceDoc/${orderId}`, form, { headers: auth() });
}

// open the uploaded copy in a new tab (the tab is opened first, so the browser does not block it)
export async function openInvoiceDoc(orderId) {
  const tab = window.open("", "_blank");
  try {
    const { data } = await axios.get(`${backend()}/order/sellerInvoiceDoc/${orderId}`, { headers: auth() });
    if (tab) tab.location.href = data.url;
    else window.location.href = data.url;
  } catch (e) {
    if (tab) tab.close();
    throw e;
  }
}
