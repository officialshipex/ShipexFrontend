// Keeps what is typed into a price box a plain number: digits and one decimal point ("700 PAID" → "700",
// "12.5.3" → "12.53"). The price boxes accepted any text and couriers then refused the booking.
export function onlyPrice(value) {
  const cleaned = String(value ?? "").replace(/[^0-9.]/g, "");
  const dot = cleaned.indexOf(".");
  return dot === -1 ? cleaned : cleaned.slice(0, dot + 1) + cleaned.slice(dot + 1).replace(/\./g, "");
}
