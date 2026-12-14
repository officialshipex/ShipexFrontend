import React, { useState, useEffect } from 'react';
import axios from "axios";
import Cookies from "js-cookie";
import { useNavigate } from "react-router-dom";
import Modal from "react-modal";
import { deleteSession } from '../utils/session';
import { Notification } from "../Notification";
import { FiCreditCard, FiArrowLeft, FiActivity } from "react-icons/fi";
import { useBranding } from "../context/BrandingContext";
import { money2 } from "../utils/money";

// Smallest wallet recharge allowed (was ₹1000). The backend sets no minimum of its own.
const MIN_RECHARGE = 1;

const RechargeWallet = () => {
  // Razorpay's checkout renders in its own overlay/iframe and reads this as a real color
  // value at call time -- it does not see our page's CSS, so a CSS var string would not
  // resolve there the way it does in our own DOM. Use the actual resolved hex instead.
  const { colors: brandColors, companyDisplayName } = useBranding();
  const [amount, setAmount] = useState("1000");
  const [user, setUser] = useState(null);
  const [balance, setBalance] = useState(null);
  const [walletId, setWalletId] = useState(null);
  const REACT_APP_BACKEND_URL = process.env.REACT_APP_BACKEND_URL;
  const navigate = useNavigate();
  // a payment is being started: the Pay button is locked so a double click cannot open two payments
  const [paying, setPaying] = useState(false);
  // Cashfree's own popup is open: this one steps aside so it can never cover it
  const [gatewayOpen, setGatewayOpen] = useState(false);

  // Function to load Razorpay script dynamically
  const loadRazorpayScript = () => {
    return new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src = "https://checkout.razorpay.com/v1/checkout.js";
      script.async = true;
      script.onload = () => resolve(true);
      script.onerror = () => reject(new Error("Failed to load Razorpay SDK"));
      document.body.appendChild(script);
    });
  };

  // ── Cashfree (when the company has switched its recharges to Cashfree: QuickPost > Companies) ──
  const loadCashfreeScript = () =>
    new Promise((resolve, reject) => {
      if (window.Cashfree) return resolve(window.Cashfree);
      const script = document.createElement("script");
      script.src = "https://sdk.cashfree.com/js/v3/cashfree.js";
      script.async = true;
      script.onload = () => (window.Cashfree ? resolve(window.Cashfree) : reject(new Error("Cashfree SDK did not load")));
      script.onerror = () => reject(new Error("Failed to load Cashfree SDK"));
      document.body.appendChild(script);
    });

  // The backend confirms the order with Cashfree itself and credits the wallet at most once.
  const verifyCashfree = async (orderId) => {
    const token = Cookies.get("session");
    const { data } = await axios.post(
      `${REACT_APP_BACKEND_URL}/recharge/cashfree/verify`,
      { orderId },
      { headers: { Authorization: `Bearer ${token}` } }
    );
    return data;
  };

  // Asked again a few times while still "pending": the popup closes the moment the bank answers, sometimes a
  // little before Cashfree shows the order as paid.
  const confirmCashfree = async (orderId, attempts = 4, delayMs = 2000) => {
    let last = null;
    for (let i = 0; i < attempts; i++) {
      if (i > 0) await new Promise((resolve) => setTimeout(resolve, delayMs));
      last = await verifyCashfree(orderId);
      if (last?.status !== "pending") return last;
    }
    return last;
  };

  const reportCashfree = (check) => {
    if (check?.status === "credited" || check?.status === "already_credited") {
      const added = Number(check.amount) || 0;
      Notification(`₹${money2(added)} added to your wallet.`, "success");
      if (typeof check.balance === "number") setBalance(check.balance);
      else setBalance((b) => (b || 0) + added);
    } else if (check?.status === "pending") {
      Notification("Payment is being confirmed. Your wallet will be credited automatically once it is.", "info");
    } else {
      Notification(check?.message || "Payment was not completed.", "error");
    }
  };

  const payWithCashfree = async (data) => {
    const Cashfree = await loadCashfreeScript();
    let result;
    setGatewayOpen(true);
    try {
      result = await Cashfree({ mode: data.mode }).checkout({
        paymentSessionId: data.paymentSessionId,
        redirectTarget: "_modal",
      });
    } finally {
      setGatewayOpen(false);
    }
    if (result?.redirect) return; // Cashfree took the page over; it comes back here with ?cf_order_id=
    try {
      const check = await confirmCashfree(data.orderId);
      // closed without paying: no message needed
      if (result?.error && check?.status === "failed") return;
      reportCashfree(check);
    } catch {
      Notification("Could not confirm the payment yet. If money was deducted, it will be credited automatically.", "warning");
    }
  };

  // Back from Cashfree's own payment page (its popup could not open): confirm that payment once.
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const orderId = params.get("cf_order_id");
    if (!orderId) return;
    params.delete("cf_order_id");
    const rest = params.toString();
    navigate(`${window.location.pathname}${rest ? `?${rest}` : ""}`, { replace: true });
    confirmCashfree(orderId)
      .then(reportCashfree)
      .catch(() => Notification("Could not confirm the payment yet. If money was deducted, it will be credited automatically.", "warning"));
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const handlePayment = async () => {
    const numericAmount = Number(amount);
    if (!(numericAmount >= MIN_RECHARGE)) {
      Notification(`Minimum amount should be ₹${MIN_RECHARGE}`, "warning");
      return;
    }
    if (paying) return;
    setPaying(true);

    try {
      const token = Cookies.get("session");
      // the backend decides the gateway (QuickPost > Companies > Recharge payment gateway)
      const { data } = await axios.post(
        `${REACT_APP_BACKEND_URL}/recharge/create-payment`,
        { amount: numericAmount, returnUrl: `${window.location.origin}/dashboard/rechargeWallet` },
        {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        }
      );

      if (data.gateway === "cashfree") {
        await payWithCashfree(data);
        return;
      }

      if (!window.Razorpay) {
        await loadRazorpayScript();
      }

      if (!data.order) {
        throw new Error("Failed to create Razorpay order");
      }

      const { id: order_id, amount: orderAmount, currency } = data.order;

      const options = {
        key: data.keyId || process.env.RAZORPAY_KEY_ID,
        amount: orderAmount,
        currency: currency,
        name: companyDisplayName || "Shipex India",
        description: "Live Transaction",
        order_id: order_id,
        theme: { color: brandColors?.primary || "#0CBB7D" },
      };

      const razorpay = new window.Razorpay(options);
      razorpay.open();
    } catch (error) {
      // only an expired / invalid login ends the session; a payment problem must not sign the seller out
      if (error?.response?.status === 401) deleteSession();
      console.error("Payment process failed:", error);
      Notification(error?.response?.data?.message || "Something went wrong. Please try again.", "error");
    } finally {
      setPaying(false);
    }
  };

  useEffect(() => {
    const fetchUser = async () => {
      try {
        const token = Cookies.get("session");
        if (!token) return;

        const response = await axios.get(`${REACT_APP_BACKEND_URL}/user/getUserDetails`, {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        });

        if (!response.data.user) {
          navigate('/login');
        } else {
          setUser(response.data.user);
          setBalance(response.data.user.Wallet.balance);
          setWalletId(response.data.user.Wallet._id);
        }

      } catch (err) {
        console.error("Error fetching user:", err);
      }
    };

    fetchUser();
  }, [navigate, REACT_APP_BACKEND_URL]);

  const codRemittance = () => {
    navigate("/dashboard/CodRemittanceRecharge");
  }

  const handleAmountChange = (value) => {
    const val = value.toString();
    // Remove leading zeros but allow single "0" or empty string
    const sanitized = val.replace(/^0+(?=\d)/, '');
    setAmount(sanitized);
  };

  return (
    <Modal
      isOpen={true}
      onRequestClose={() => navigate(-1)}
      className="modal-content bg-white rounded-2xl shadow-2xl w-[95%] sm:w-[90%] md:w-[60%] lg:w-[45%] xl:w-[35%] max-h-[90vh] overflow-hidden relative outline-none page-slide-in pb-6"
      overlayClassName="fixed inset-0 bg-black/40 backdrop-blur-sm flex items-center justify-center z-[9999]"
      style={gatewayOpen ? { overlay: { visibility: "hidden" } } : undefined}
    >
      {/* Header */}
      <div className="bg-brand-primary p-6 text-center relative">
        <button
          onClick={() => navigate(-1)}
          className="absolute left-6 top-6 text-white hover:text-green-100 transition-colors"
        >
          <FiArrowLeft size={18} />
        </button>
        <h2 className="sm:text-[14px] text-[12px] font-bold text-white mb-2">Add Money to Wallet</h2>
        {/* <p className="text-green-100 text-[12px]">Secure & Instant Recharge</p> */}

        {/* Wallet Balance Card - Floating effect */}
        <div className="absolute -bottom-10 left-1/2 transform -translate-x-1/2 w-[90%] bg-white rounded-xl shadow-lg p-4 flex justify-between items-center z-10">
          <div>
            <p className="text-gray-500 text-[10px] font-semibold uppercase tracking-wide">Current Balance</p>
            <h3 className="sm:text-[14px] text-[12px] font-bold text-brand-secondary">₹ {(balance || 0).toFixed(2)}</h3>
          </div>
          <div className="bg-brand-secondary/8 p-3 rounded-full">
            <FiCreditCard className="text-brand-primary sm:text-[14px] text-[12px]" />
          </div>
        </div>
      </div>

      {/* Main Content */}
      <div className="pt-12 px-6 pb-2 h-full overflow-y-auto custom-scrollbar">
        <div className="space-y-4">

          {/* Amount Input Section */}
          <div className="space-y-2">
            <label className="text-gray-700 font-semibold sm:text-[12px] text-[10px] block">
              Enter Amount
            </label>
            <div className="relative">
              <span className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-500 font-bold sm:text-[14px] text-[12px]">₹</span>
              <input
                type="number"
                className="w-full pl-10 pr-4 py-3 border border-gray-200 rounded-lg sm:text-[14px] text-[12px] font-bold text-gray-700 focus:outline-none focus:border-brand-primary focus:ring-1 focus:ring-green-50 transition-all placeholder-gray-300"
                min={MIN_RECHARGE}
                value={amount}
                onChange={(e) => handleAmountChange(e.target.value)}
                placeholder="1000"
              />
            </div>
            <p className={`text-[10px] flex items-center gap-1 ${!(Number(amount) >= MIN_RECHARGE) ? "text-red-500" : "text-gray-400"}`}>
              {!(Number(amount) >= MIN_RECHARGE) && <FiActivity />} Minimum amount required is ₹ {MIN_RECHARGE}
            </p>
          </div>

          {/* Quick Amount Chips */}
          <div className="grid grid-cols-4 gap-2">
            {[1000, 2500, 5000, 10000].map((val) => (
              <button
                key={val}
                onClick={() => handleAmountChange(val)}
                className={`py-2 px-1 rounded-lg sm:text-[12px] text-[10px] font-semibold transition-all duration-200 border ${Number(amount) === val
                  ? "bg-brand-primary text-white border-brand-primary shadow-md transform scale-105"
                  : "bg-white text-gray-600 border-gray-200 hover:border-brand-primary hover:bg-brand-secondary/8"
                  }`}
              >
                ₹ {val}
              </button>
            ))}
          </div>

          {/* Action Buttons */}
          <div className="pt-4 space-y-2">
            <button
              onClick={handlePayment}
              disabled={!(Number(amount) >= MIN_RECHARGE) || paying}
              className={`w-full py-2 rounded-lg font-bold sm:text-[12px] text-[10px] text-white shadow-sm transition-all duration-300 transform active:scale-95 ${!(Number(amount) >= MIN_RECHARGE) || paying
                ? "bg-gray-300 cursor-not-allowed shadow-none"
                : "bg-brand-primary hover:bg-[#0aa66d] hover:shadow-xl shadow-green-200"
                }`}
            >
              {paying ? "Processing..." : `Proceed to Pay ₹ ${amount || 0}`}
            </button>

            <div className="relative flex items-center py-2">
              <div className="flex-grow border-t border-gray-100"></div>
              <span className="flex-shrink-0 mx-4 text-gray-400 text-[10px] font-medium uppercase">Or</span>
              <div className="flex-grow border-t border-gray-100"></div>
            </div>

            <button
              onClick={codRemittance}
              className="w-full py-2 rounded-lg font-bold sm:text-[12px] text-[10px] text-[#F59E0B] bg-yellow-50 border border-yellow-100 hover:bg-yellow-100 transition-colors duration-300 flex items-center justify-center gap-2"
            >
              <span>Recharge via COD Remittance</span>
            </button>
          </div>

        </div>
      </div>
    </Modal>
  );
};

export default RechargeWallet;