import React, { useEffect, useState } from "react";
import axios from "axios";
import { useLocation, useNavigate } from "react-router-dom";
import { FiAlertTriangle } from "react-icons/fi";
import { money2 } from "../../utils/money";

/* Seller panel: a banner while the seller's wallet has unpaid dues (backend GET /wallet-recovery/my-dues, the same
   figures the Wallet Recovery queue uses). Read again every 5 minutes, when the tab is focused, and a few seconds
   after the seller visits the recharge page, so it goes away soon after a recharge. */

const API = process.env.REACT_APP_BACKEND_URL;
const REFRESH_MS = 5 * 60 * 1000;
const RECHARGE_PATH = "/dashboard/rechargeWallet";

export default function SellerDuesBanner() {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const [dues, setDues] = useState(null);

  useEffect(() => {
    let alive = true;
    const load = () =>
      axios
        .get(`${API}/wallet-recovery/my-dues`)
        .then((res) => { if (alive) setDues(res.data?.data || null); })
        .catch(() => { /* a hint only: never an error on the page */ });
    load();
    const timer = setInterval(load, REFRESH_MS);
    window.addEventListener("focus", load);
    return () => { alive = false; clearInterval(timer); window.removeEventListener("focus", load); };
  }, []);

  useEffect(() => {
    if (!pathname.startsWith(RECHARGE_PATH)) return undefined;
    const t = setTimeout(() => {
      axios.get(`${API}/wallet-recovery/my-dues`).then((res) => setDues(res.data?.data || null)).catch(() => {});
    }, 4000);
    return () => clearTimeout(t);
  }, [pathname]);

  if (!dues?.due) return null;
  return (
    <div className="mb-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2.5 flex flex-col sm:flex-row sm:items-center gap-2">
      <FiAlertTriangle className="text-red-600 shrink-0" size={18} />
      <div className="flex-1 text-[11px] sm:text-[12px] text-red-900 leading-snug">
        <span className="font-[700]">Your wallet has unpaid dues of ₹{money2(dues.outstanding)}.</span>{" "}
        {dues.pendingCod > 0 && <>Your pending COD of ₹{money2(dues.pendingCod)} will be adjusted automatically. </>}
        Please recharge at least <span className="font-[700]">₹{money2(dues.recoverable)}</span> — new shipments cannot be booked until the dues are cleared.
        {!!dues.held?.length && (
          <div className="mt-1">
            <span className="font-[700]">{dues.held.length} shipment{dues.held.length === 1 ? " is" : "s are"} on hold</span> with the courier until then
            {" "}(AWB {dues.held.slice(0, 5).join(", ")}{dues.held.length > 5 ? ` +${dues.held.length - 5} more` : ""}).
          </div>
        )}
      </div>
      {!pathname.startsWith(RECHARGE_PATH) && (
        <button
          type="button"
          onClick={() => navigate(RECHARGE_PATH)}
          className="px-3 py-1.5 rounded-lg bg-red-600 text-white text-[11px] sm:text-[12px] font-[600] whitespace-nowrap self-start sm:self-auto"
        >
          Recharge wallet
        </button>
      )}
    </div>
  );
}
