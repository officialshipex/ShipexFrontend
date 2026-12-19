import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import axios from "axios";
import { Notification } from "../../Notification";
import Bluedart from "../../assets/bluedart.png";
import Delehivery from "../../assets/delehivery.png";
import EcomExpress from "../../assets/ecom-expresss.avif";
import Shadowfax from "../../assets/shadowfax.png";
import Xpressbees from "../../assets/xpressbees.png";
import Shiprocket from "../../assets/shiprocket.webp";
import NimbusPost from "../../assets/nimbuspost.webp";
import ShreeMaruti from "../../assets/shreemaruti.png";
import DTDC from "../../assets/dtdc.png";
import Smartship from "../../assets/bluedart.png";
import Amazon from "../../assets/amazon.jpg";
import Ekart from "../../assets/ekart.png"
import ThreeDotLoader from "../../Loader";
import { FaTruck, FaPlane, FaStar, FaInfoCircle } from "react-icons/fa";
import Cookies from "js-cookie";
import { b2bBreakupRows, b2bIfApplicable, B2B_VOLUMETRIC_DIVISOR } from "../../utils/b2bPriceBreakup";
import { chargeableWeightKg, roundKg } from "../../utils/serviceWeight";
import { money2 } from "../../utils/money";

const isTouchDevice = () =>
  window.matchMedia("(pointer: coarse)").matches;

const carrierLogos = {
  Bluedart,
  Delhivery: Delehivery,
  EcomExpress,
  Shadowfax,
  Xpressbees,
  NimbusPost,
  Shiprocket,
  "Shree Maruti": ShreeMaruti,
  Dtdc: DTDC,
  Amazon: Amazon,
  "Amazon Shipping": Amazon,
  Smartship,
  Ekart
};

// The service's weight slab from its name WITH its unit ("250GM" = 0.25 kg — the old first-number read showed
// 250 kg), or the applicable weight if that is higher (utils/serviceWeight.js)
const getWeightValue = (name, applicableWeight) => roundKg(chargeableWeightKg(name, applicableWeight));

const CarrierSelection = () => {
  const { id } = useParams();
  const [orderDetails, setOrderDetails] = useState({});
  const [plan, setPlan] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadingButtons, setLoadingButtons] = useState({});
  const [selectedCourier, setSelectedCourier] = useState(null);
  const navigate = useNavigate();
  const [isAnyShipmentProcessing, setIsAnyShipmentProcessing] = useState(false);
  const [ratePopup, setRatePopup] = useState(null);
  const [popupPos, setPopupPos] = useState({ top: 0, left: 0, right: 0 });
  // the hovered price's position: the popup's top is worked out from its MEASURED height (see the effect below)
  const [popupAnchor, setPopupAnchor] = useState(null);
  const [popupPlaced, setPopupPlaced] = useState(false);
  const popupRef = useRef(null);

  const REACT_APP_BACKEND_URL = process.env.REACT_APP_BACKEND_URL;

  const handleShip = async (courierItem) => {
    if (courierItem && typeof courierItem !== "object") return;
    const courierToShip = courierItem || selectedCourier;
    // console.log("courier servi", courierToShip);
    if (!courierToShip) return;

    const { provider, working,serviceId,modeId, courierServiceName, courier, estimatedDeliveryDate } = courierToShip;

    // sanitize provider (remove all spaces)
    const safeProvider = provider.replace(/\s+/g, "");

    const charges = parseFloat(working?.grand_total);

    // ✅ Validate mandatory fields + charge value
    if (
      !id ||
      !provider ||
      !courierServiceName ||
      isNaN(charges) ||
      charges <= 0
    ) {
      Notification(
        "Missing or invalid fields: id, provider, courierServiceName, or charges (must be > 0)",
        "error"
      );
      return;
    }

    setIsAnyShipmentProcessing(true);
    setLoadingButtons((prev) => ({ ...prev, [courierServiceName]: true }));
    try {
      const payload = {
        id,
        provider,
        courierServiceName,
        courier,
        estimatedDeliveryDate,
        finalCharges: working.grand_total,
        rateBreakup: working,
        serviceId,
        modeId
      };
      // console.log("payload", payload);

      const response = await axios.post(
        `${REACT_APP_BACKEND_URL}/b2b/${safeProvider}/createShipment`,
        payload
      );

      if (response.data.error) throw new Error(response.data.error);

      Notification(response?.data?.message || "Shipment created successfully", "success");
      navigate("/dashboard/b2b/order");
    } catch (error) {
      if (sendToInvoice(error)) return;
      Notification(error.response?.data?.message || "Something went wrong", "error");
      // console.log("service error", error) only ever printed the AxiosError
      // itself — its .message is always the generic "Request failed with
      // status code 400", never the real backend reason. That's in
      // error.response.data, which is what the Notification above already
      // reads from — log it too so it shows up in devtools, not just the toast.
      console.error("service error:", error.response?.data || error.message, error);
    } finally {
      setLoadingButtons((prev) => ({ ...prev, [courierServiceName]: false }));
      setIsAnyShipmentProcessing(false);
    }
  };

  // The backend refuses Ship Now / booking of a Cargo order without its invoice number + date — code
  // INVOICE_REQUIRED. Like Shiprocket, take the seller straight to Edit Order to add it.
  const sendToInvoice = (error) => {
    const data = error?.response?.data;
    if (data?.code !== "INVOICE_REQUIRED") return false;
    Notification(data.message || "Add the invoice details before shipping this order.", "info");
    const orderId = data.orderId || id;
    navigate(`/dashboard/order/neworder?updateId=${orderId}${data.userId ? `&userId=${data.userId}` : ""}&needInvoice=1`);
    return true;
  };

  const openRatePopup = (e, working) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const popupWidth = 280;
    const popupHeight = 400 + b2bIfApplicable(working).length * 16; // 16 breakup rows + total (+ if-applicable lines)
    const screenPadding = 10;

    let left = rect.left + rect.width / 2 - popupWidth / 2;

    // keep popup inside viewport
    left = Math.max(screenPadding, left);
    left = Math.min(window.innerWidth - popupWidth - screenPadding, left);

    let top = rect.bottom + 10;
    if (top + popupHeight > window.innerHeight - screenPadding) {
      top = Math.max(screenPadding, rect.top - popupHeight - 10);
    }

    setPopupPos({ top, left });
    setPopupAnchor({ top: rect.top, bottom: rect.bottom });
    setPopupPlaced(false);

    setRatePopup(working);
  };



  // Place the popup from its real height so it is always fully on screen: below the price when it fits, else above,
  // else shifted to fit. (The guessed height left the bottom of the breakup cut off on the last services.)
  useLayoutEffect(() => {
    const el = popupRef.current;
    if (!ratePopup || !popupAnchor || !el) return;
    const GAP = 10;
    const vh = window.innerHeight;
    const h = Math.min(el.offsetHeight, vh - GAP * 2);
    let top;
    if (popupAnchor.bottom + GAP + h <= vh - GAP) top = popupAnchor.bottom + GAP;
    else if (popupAnchor.top - GAP - h >= GAP) top = popupAnchor.top - GAP - h;
    else top = Math.max(GAP, Math.min(popupAnchor.top - h / 2, vh - GAP - h));
    setPopupPos((prev) => (prev.top === top ? prev : { ...prev, top }));
    setPopupPlaced(true);
  }, [ratePopup, popupAnchor]);

  const showRatePopup = (e, working) => {
    if (isTouchDevice()) return; // ❌ block hover on mobile
    openRatePopup(e, working);
  };

  const hideRatePopup = () => {
    if (isTouchDevice()) return;
    setRatePopup(null);
  };

  useEffect(() => {
    if (!ratePopup) return;

    const handleOutsideClick = (e) => {
      // if click happened inside popup → do nothing
      if (e.target.closest(".rate-popup")) return;

      // if click happened on info icon → do nothing
      if (e.target.closest(".rate-info-icon")) return;

      setRatePopup(null);
    };

    document.addEventListener("touchstart", handleOutsideClick);
    document.addEventListener("mousedown", handleOutsideClick);

    return () => {
      document.removeEventListener("touchstart", handleOutsideClick);
      document.removeEventListener("mousedown", handleOutsideClick);
    };
  }, [ratePopup]);




  useEffect(() => {
    const fetchOrderDetails = async () => {
      try {
        const token = Cookies.get("session");
        const response = await axios.get(
          `${REACT_APP_BACKEND_URL}/b2b/shipNow/${id}`,
          { headers: { authorization: `Bearer ${token}` } }
        );
        console.log("courier", response.data)
        setOrderDetails(response.data.order);
        setPlan(response.data.rates);
      } catch (error) {
        sendToInvoice(error);
      } finally {
        setLoading(false);
      }
    };
    fetchOrderDetails();
  }, [id, REACT_APP_BACKEND_URL]);


  // Returns a brand logo image when we actually have one for the specific
  // carrier, or null when we don't (renderer falls back to a generic courier
  // icon — see <CarrierLogo>). Shiprocket Cargo auto-assigns from a pool of
  // sub-carriers (e.g. "Smart Cargo Advantage") we don't have brand assets
  // for, and Shiprocket itself is an aggregator, not the actual courier, so
  // its logo doesn't belong here either — showing either would misrepresent
  // who's actually handling the shipment.
  const getCarrierLogo = (courierServiceName) => {
    const lowerName = courierServiceName?.toLowerCase() || "";
    const foundKey = Object.keys(carrierLogos).find(key =>
      lowerName.includes(key.toLowerCase())
    );
    return foundKey ? carrierLogos[foundKey] : null;
  };

  const CarrierLogo = ({ courierServiceName, className }) => {
    const logo = getCarrierLogo(courierServiceName);
    if (logo) {
      return <img src={logo} alt={courierServiceName} className={className} />;
    }
    return (
      <div className={`${className} flex items-center justify-center bg-gray-50 text-gray-400`}>
        <FaTruck className="text-[18px]" />
      </div>
    );
  };


  return (
    <div className="sm:px-2 bg-[#f5f7fb] text-gray-700 relative pb-2">
      <h1 className="sm:text-[18px] text-[14px] font-[600] text-gray-700 mb-2 tracking-tight">
        Order ID : <span className="text-brand-primary">{orderDetails?.orderId}</span>
      </h1>

      <div className="sm:flex hidden flex-wrap gap-2 items-center justify-between bg-white rounded-lg px-3 py-2 mb-2 shadow border">
        <div className="flex flex-col items-center gap-1 flex-1 justify-center min-w-[110px] border-b sm:border-none pb-2 sm:pb-0">
          <span className="text-gray-500 text-[12px] sm:text-[14px]">From</span>
          <span className="font-[600] text-gray-700 text-[12px] sm:text-[14px]">{orderDetails?.pickupAddress?.city || ""}</span>
          <span className="text-gray-500 text-[12px] sm:text-[14px]">{orderDetails?.pickupAddress?.pinCode || ""}</span>
        </div>
        <div className="text-2xl mx-4">→</div>
        <div className="flex flex-col items-center gap-1 flex-1 justify-center min-w-[110px] border-b sm:border-none pb-2 sm:pb-0">
          <span className="text-gray-500 text-[12px] sm:text-[14px]">To</span>
          <span className="font-[600] text-gray-700 text-[12px] sm:text-[14px]">{orderDetails?.receiverAddress?.city || ""}</span>
          <span className="text-gray-500 text-[12px] sm:text-[14px]">{orderDetails?.receiverAddress?.pinCode || ""}</span>
        </div>
        <div className="flex flex-col items-center gap-1 flex-1 min-w-[110px] px-4">
          <span className="text-gray-500 text-[12px] sm:text-[14px]">Order Value</span>
          <span className="font-[600] text-gray-700 text-[12px] sm:text-[14px]">
            ₹{money2(orderDetails?.paymentDetails?.amount || "")}
          </span>
          <span className="text-gray-500 text-[12px] sm:text-[14px]">
            {orderDetails?.paymentDetails?.method}
          </span>
        </div>
        <div className="flex flex-col items-center gap-1 flex-1 min-w-[90px] border-l px-4">
          <span className="text-gray-500 text-[12px] sm:text-[14px]">Weight</span>
          <span className="font-[600] text-gray-700 text-[12px] sm:text-[14px]">{orderDetails?.B2BPackageDetails?.applicableWeight || ""} kg</span>
        </div>
      </div>

      {/* Mobile View Card */}
      <div className="block sm:hidden w-full my-2 mt-6">
        <div className="relative bg-white rounded-lg shadow-md border flex py-3 px-0 min-h-[115px]">
          {/* FROM/TO COLUMN */}
          <div className="flex-1 flex flex-col items-center justify-center relative border-r last:border-r-0">
            {/* Floating Icon */}
            <div className="absolute -top-8 left-1/2 -translate-x-1/2 flex flex-col items-center z-10">
              <span className="w-12 h-12 flex items-center justify-center bg-brand-primary/16 rounded-full shadow p-1">
                <i className="fa-solid fa-location-dot text-brand-primary text-[18px]"></i>
              </span>
            </div>
            <div className="mt-7 flex flex-col items-center">
              <span className="text-[12px] font-[600] text-gray-700">{orderDetails?.pickupAddress?.state || ""}</span>
              <span className="text-gray-500 text-[12px] font-[600]">{orderDetails?.pickupAddress?.pinCode || ""}</span>
              <span className="text-gray-400 text-[14px] mt-0.5 mb-1">&#8595;</span>
              <span className="text-[12px] font-[600] text-gray-700">{orderDetails?.receiverAddress?.state || ""}</span>
              <span className="text-gray-500 text-[12px] font-[600]">{orderDetails?.receiverAddress?.pinCode || ""}</span>
            </div>
          </div>
          {/* ORDER VALUE COLUMN */}
          <div className="flex-1 flex flex-col items-center justify-center relative border-r last:border-r-0">
            {/* Floating Icon */}
            <div className="absolute -top-8 left-1/2 -translate-x-1/2 flex flex-col items-center z-10">
              <span className="w-12 h-12 flex items-center justify-center bg-brand-primary/16 rounded-full shadow p-1">
                <i className="fa-solid fa-indian-rupee-sign text-brand-primary text-[18px]"></i>
              </span>
            </div>
            <div className="mt-7 flex flex-col items-center">
              <span className="font-[600] text-[12px] text-gray-700">{orderDetails?.paymentDetails?.method?.toUpperCase()}</span>
              <span className="text-gray-500 font-[600] text-[12px] mt-0.5">Order Value</span>
              <span className="text-[12px] font-[600] text-gray-700 mt-0.5 mb-1">₹{money2(orderDetails?.paymentDetails?.amount || 0)}</span>
            </div>
          </div>
          {/* WEIGHT COLUMN */}
          <div className="flex-1 flex flex-col items-center justify-center relative">
            {/* Floating Icon */}
            <div className="absolute -top-8 left-1/2 -translate-x-1/2 flex flex-col items-center z-10">
              <span className="w-12 h-12 flex items-center justify-center bg-brand-primary/16 rounded-full shadow p-1">
                <i className="fa-solid fa-weight-hanging text-brand-primary text-[18px]"></i>
              </span>
            </div>
            <div className="mt-7 flex flex-col items-center">
              <span className="text-gray-500 font-[600] text-[12px]">Applicable Weight (÷{B2B_VOLUMETRIC_DIVISOR})</span>
              <span className="text-[12px] font-[600] text-gray-700">{orderDetails?.B2BPackageDetails?.applicableWeight || ""}Kg</span>
              <span className="text-[10px] text-gray-400 text-center">A courier may use its own divisor — see its price breakup</span>
            </div>
          </div>
        </div>
      </div>




      <div className="">
        {loading ? (
          <div className="flex justify-center items-center h-40">
            <ThreeDotLoader />
          </div>
        ) : plan.length > 0 ? (
          <>
            {/* Mobile Card View */}
            <div className="block md:hidden">

              {plan.map((item, idx) => {
                const isActive = selectedCourier?.courierServiceName === item.courierServiceName;
                return (
                  <div
                    key={item._id}
                    className={`relative border text-[12px] rounded-lg p-4 mb-2 shadow-lg bg-white cursor-pointer transition
  ${isActive ? "border-brand-primary ring-1 ring-brand-primary" : "border-gray-200"}
`}

                    onClick={() => setSelectedCourier(item)}
                  >

                    <div className="flex justify-between items-center gap-4 w-full mb-2">
                      <div className="flex justify-center gap-4 w-full">
                        <CarrierLogo
                          courierServiceName={item.courierServiceName}
                          className="w-10 h-10 rounded-md border"
                        />
                        <div className="flex justify-between w-full">
                          <div className="flex justify-center items-start flex-col">
                            <h2 className="font-[600]">
                              {item.courierServiceName}
                            </h2>
                            <span className="text-gray-500">
                              {item.courierType}
                            </span>
                          </div>

                          <div className="text-[12px] flex flex-col justify-center items-end">
                            <div className="flex justify-center items-center">
                              <span>Mode :</span><span>{item.courierType === "Domestic (Air)" ? (
                                <FaPlane className="text-gray-500 text-[14px]" />
                              ) : (
                                <FaTruck className="text-gray-500 text-[14px]" />
                              )}</span>
                            </div>
                            <p className="text-center text-[12px] sm:text-[14px] font-[600] text-gray-500">
                              {getWeightValue(item?.courierServiceName, item?.working?.billable_weight || 0)}{" "}
                              kg
                            </p>
                          </div>
                        </div>
                      </div>
                    </div>
                    <div className="grid grid-cols-1 gap-2 p-2 bg-brand-primary/8 rounded-lg font-[600] border-t border-gray-100">
                      <div className="flex justify-between">
                        <span className="text-gray-500">Estimated Delivery Date</span>
                        <div>
                          {item?.estimatedDeliveryDate
                            ? new Date(item.estimatedDeliveryDate).toLocaleDateString("en-GB", {
                              day: "2-digit",
                              month: "short",
                              year: "numeric",
                            })
                            : "—"}
                          {item?.odaExtraDays > 0 && (
                            <div className="text-[10.5px] font-semibold text-amber-700" title="The pickup or delivery pincode is outside the courier's regular delivery area (ODA), so delivery takes this many extra days.">
                              +{item.odaExtraDays} day{item.odaExtraDays > 1 ? "s" : ""} (ODA)
                            </div>
                          )}
                        </div>
                      </div>


                      <div className="flex justify-between">
                        <span className="text-gray-500">Charges</span>
                        <div className="text-gray-700">₹{money2(item.working.grand_total)}
                          <FaInfoCircle
                            className="rate-info-icon inline ml-1 mb-0.5 text-brand-primary cursor-pointer"
                            onMouseEnter={(e) => showRatePopup(e, item.working)}
                            onMouseLeave={hideRatePopup}
                            onClick={(e) => {
                              if (!isTouchDevice()) return;
                              e.stopPropagation();
                              openRatePopup(e, item.working);
                            }}
                          />
                        </div>
                      </div>
                    </div>

                  </div>
                );
              })}
              {/* Bottom Fixed Button */}
              <div className="fixed bottom-0 left-0 w-full px-4 pb-3 z-50 md:hidden bg-gradient-to-t from-[#f5f7fb] via-[#ffffffcc] to-transparent">
                <button
                  onClick={() => handleShip()}
                  disabled={!selectedCourier || loadingButtons[selectedCourier?.courierServiceName || isAnyShipmentProcessing]}
                  className={`w-full px-3 py-2 rounded-lg font-[600] text-white bg-brand-primary shadow text-[12px] transition
                    ${(!selectedCourier || isAnyShipmentProcessing) ? "opacity-50 cursor-not-allowed" : ""}
                    ${loadingButtons[selectedCourier?.courierServiceName] ? "opacity-50 cursor-not-allowed" : ""}
                  `}
                >
                  {selectedCourier
                    ? loadingButtons[selectedCourier.courierServiceName]
                      ? "Processing..."
                      : `Ship With ${selectedCourier.courierServiceName}`
                    : "Select a courier to ship"}
                </button>
              </div>
            </div>
            {/* Desktop View (Table) remains unchanged */}
            <div className="hidden md:block">

              <div className="overflow-x-auto rounded-lg shadow bg-white max-h-[550px] overflow-y-auto">
                <table className="w-full border rounded-lg overflow-hidden text-[14px] bg-white table-fixed">
                  <thead className="sticky top-0 z-10">
                    <tr className="bg-brand-primary text-white font-[600]">
                      <th className="py-3 pl-3 text-left bg-brand-primary">Courier Partner</th>
                      <th className="py-3 text-center bg-brand-primary">Mode</th>
                      <th className="py-3 text-center bg-brand-primary">Estimated Delivery Date</th>
                      <th className="py-3 text-center bg-brand-primary">Chargeable Weight</th>
                      <th className="py-3 text-center bg-brand-primary">Charges</th>
                      <th className="py-3 text-center bg-brand-primary">Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {plan.map((item) => (
                      <tr key={item._id} className={`${item.isRecommended ? "bg-[#e9fff6]" : "bg-white"} border-b last:border-b-0`}>
                        <td className="flex text-[12px] items-center gap-3 py-4 pl-3">
                          <CarrierLogo
                            courierServiceName={item.courierServiceName}
                            className="w-11 h-11 rounded-md border"
                          />
                          <div>
                            <span className="font-[600] text-gray-700">{item.courierServiceName}</span>
                            <div className="text-[10px] text-gray-500">{item.courierType}</div>
                          </div>
                        </td>
                        <td className="text-center align-middle py-4">
                          {item.courierType === "Domestic (Air)" ? (
                            <FaPlane className="inline-block text-gray-500 text-[18px] align-middle" />
                          ) : (
                            <FaTruck className="inline-block text-gray-500 text-[18px] align-middle" />
                          )}
                        </td>
                        <td className="text-center font-[600] text-[12px]">
                          {item?.estimatedDeliveryDate
                            ? new Date(item.estimatedDeliveryDate).toLocaleDateString("en-GB", {
                              day: "2-digit",
                              month: "short",
                              year: "numeric",
                            })
                            : "—"}
                          {item?.odaExtraDays > 0 && (
                            <div className="text-[10.5px] font-semibold text-amber-700" title="The pickup or delivery pincode is outside the courier's regular delivery area (ODA), so delivery takes this many extra days.">
                              +{item.odaExtraDays} day{item.odaExtraDays > 1 ? "s" : ""} (ODA)
                            </div>
                          )}
                        </td>

                        <td className="text-center font-[600] text-gray-500 text-[12px]">
                          {(item?.working?.billable_weight || 0)} kg
                        </td>
                        <td className="text-center font-[600] text-gray-700 text-[12px] relative">
                          ₹{money2(item.working.grand_total)}
                          <FaInfoCircle
                            className="rate-info-icon inline ml-1 mb-0.5 text-brand-primary cursor-pointer"
                            onMouseEnter={(e) => showRatePopup(e, item.working)}
                            onMouseLeave={hideRatePopup}
                            onClick={(e) => {
                              if (!isTouchDevice()) return;
                              e.stopPropagation();
                              openRatePopup(e, item.working);
                            }}
                          />


                        </td>

                        <td className="text-center">
                          <button
                            onClick={() => handleShip(item)}
                            disabled={loadingButtons[item.courierServiceName] || isAnyShipmentProcessing}
                            className={`px-3 py-2 rounded-lg font-[600] text-[10px] sm:text-[12px] text-white bg-brand-primary shadow
              ${(loadingButtons[item.courierServiceName] || isAnyShipmentProcessing) ? "opacity-50 cursor-not-allowed" : ""}
              `}
                          >
                            {loadingButtons[item.courierServiceName] ? "Processing..." : `Ship Now`}
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </>
        ) : (
          <p className="text-center py-6 text-gray-700 font-semibold">No Courier Serviceable for this Pincode</p>
        )}
      </div>
      {ratePopup && (
        <div
          ref={popupRef}
          className="rate-popup fixed z-[9999] bg-white border shadow-lg rounded-lg p-3 text-[12px]"
          style={{
            top: popupPos.top,
            left: popupPos.left,
            width: "280px",
            maxHeight: "calc(100vh - 20px)",
            overflowY: "auto",
            visibility: popupPlaced ? "visible" : "hidden",
          }}
        >
          {b2bBreakupRows(ratePopup).map(([k, v]) => (
            <div key={k} className="flex justify-between gap-3 py-[2px]">
              <span className="text-gray-500 font-[600]">{k}</span>
              <span className="font-[600] text-gray-700">{v}</span>
            </div>
          ))}

          <div className="border-t mt-2 pt-1 flex text-gray-700 justify-between font-[700]">
            <span>Total</span>
            <span>₹{Number(ratePopup.grand_total || 0).toFixed(2)}</span>
          </div>
          {b2bIfApplicable(ratePopup).length > 0 && (
            <div className="border-t border-dashed mt-2 pt-1">
              <p className="font-[600] text-gray-600">If applicable (not in total)</p>
              {b2bIfApplicable(ratePopup).map((t) => (
                <p key={t} className="text-[11px] text-gray-500 leading-snug">{t}</p>
              ))}
            </div>
          )}
        </div>
      )}


    </div>
  );
};

export default CarrierSelection;


