// Price breakup rows of one B2B rate (rates[].working from the backend's B2B/utils/b2bRateEngine.js
// calculateB2BCargoRate — the same numbers the booking charges). Same rows as QuickPost's
// src/utils/b2bPriceBreakup.ts, every charge line even when ₹0.
// Cargo (B2B) volumetric divisor: L × W × H (cm) × boxes ÷ 4500 = kg — the order's own applicable weight (same as the
// backend's B2B/utils/b2bWeight.js). A courier's rate card can set its own divisor for pricing. B2C stays ÷5000.
export const B2B_VOLUMETRIC_DIVISOR = 4500;

const money = (v) => `₹${Number(v || 0).toFixed(2)}`;

// Core rows always show; optional charges (handling, package handling, appointment, COD, green tax, min. LR billing
// top-up) only when charged, so ₹0 lines don't look like double charges. Every charged line is listed, so the rows
// add up to the total.
// How the courier's chargeable weight was reached. Each rate card has its own volumetric divisor (e.g. 4500), so it
// can differ from the order's own (÷4500) applicable weight. Empty for rates from older backends.
const b2bWeightRows = (w) => {
  if (!w.volumetric_divisor) return [];
  const kg = (v) => `${Number(v || 0)} kg`;
  const rows = [
    ["Dead Weight", kg(w.dead_weight), true],
    [`Volumetric Weight (L×W×H ÷ ${w.volumetric_divisor})`, kg(w.volumetric_weight), true],
  ];
  const minW = Number(w.min_chargeable_weight || 0);
  if (minW > 0 && Number(w.billable_weight || 0) === minW && minW > Math.max(Number(w.dead_weight || 0), Number(w.volumetric_weight || 0))) {
    rows.push(["Minimum Chargeable Weight", kg(minW), true]);
  }
  return rows;
};

export const b2bBreakupRows = (w = {}) => {
  const rows = [
    // [label, value, always shown, amount]
    ["Zone", w.zone || "—", true],
    ...b2bWeightRows(w),
    ["Chargeable Weight", `${w.billable_weight || 0} kg`, true],
    ["Freight / Kg", money(w.rate ?? 0), true],
    ["Freight Charges", money(w.freight), true],
    [w.fsc_percent != null ? `Fuel Surcharge (FSC ${w.fsc_percent}%)` : "Fuel Surcharge (FSC)", money(w.fsc), true],
    ["Docket (LR) Charges", money(w.docket_charges), true],
    ["Pickup (FM) Charges", money(w.pickup_charge), true],
    [w.rov_type ? `ROV (${w.rov_type} Risk)` : "ROV", money(w.rov), true],
    [`${w.oda_label || "ODA"}${w.oda_distance_km != null ? ` · ${w.oda_distance_km} km` : ""}`, money(w.oda), true],
    ["Package Handling (per box)", money(w.package_handling), false, w.package_handling],
    ["Appointment Charges", money(w.appointment_charge), false, w.appointment_charge],
    ["COD Charges", money(w.cod_charges), false, w.cod_charges],
    ["Green Tax", money(w.green_tax), false, w.green_tax],
    ["Delivery Charges", money(w.delivery_charge), false, w.delivery_charge],
    ["Min. LR Billing Top-up", money(w.min_billing_topup), false, w.min_billing_topup],
    ["GST", money(w.gst), true],
  ];
  return rows.filter(([, , always, amount]) => always || Number(amount || 0) !== 0).map(([l, v]) => [l, v]);
};

// Charges billed only if that event happens — listed under the breakup, never in the total.
export const b2bIfApplicable = (w = {}) => (Array.isArray(w.if_applicable) ? w.if_applicable : []);
