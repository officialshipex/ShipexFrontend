import React, { useState, useEffect } from "react";
import axios from "axios";
// import { toast } from "react-toastify";
import { useNavigate } from "react-router-dom";
import Cookies from "js-cookie";
import { FiCreditCard } from "react-icons/fi";
import { Notification } from "../Notification";
import OtherDetails from "./OtherDetails";
import InvoiceDetails from "./InvoiceDetails";
import { invoiceNumberError, invoiceDateError, invoiceFileError, uploadInvoiceDoc } from "../utils/sellerInvoice";

// money helpers: everything is kept to exact paise
const r2 = (n) => Math.round((Number(n) || 0) * 100) / 100;
const num = (v) => {
  const n = parseFloat(v);
  return Number.isFinite(n) ? n : 0;
};
// product sums, same formula as the product total: (unitPrice - discount + tax) x quantity
const productSums = (products) =>
  (products || []).reduce(
    (acc, p) => {
      const qty = num(p.quantity);
      acc.gross += num(p.unitPrice) * qty;
      acc.discount += num(p.discount) * qty;
      acc.tax += num(p.tax) * qty;
      return acc;
    },
    { gross: 0, discount: 0, tax: 0 }
  );

const FEE_FIELDS = [
  { key: "shippingCharges", label: "Shipping Charges" },
  { key: "giftWrap", label: "Gift Wrap" },
  { key: "transactionFee", label: "Transaction Fee" },
  { key: "discounts", label: "Discounts" },
];

const PaymentDetails = ({ packageData, initialData, userId, updateId }) => {
  const [paymentMode, setPaymentMode] = useState("COD");
  const [showAdditionalFees, setShowAdditionalFees] = useState(false);
  const navigate = useNavigate();
  const [otherDetails, setOtherDetails] = useState({
    customerOrderId: "",
    resellerName: "",
    gstin: "",
    ewaybill: "",
  });
  // Cargo only: the seller's invoice (number + date required, copy optional)
  const [invoice, setInvoice] = useState({ number: "", date: "", file: null });
  const [savedInvoiceDoc, setSavedInvoiceDoc] = useState("");
  // sent here from Ship Now: this Cargo order cannot be booked until it has its invoice number + date
  const needInvoice = !!updateId && new URLSearchParams(window.location.search).get("needInvoice") === "1";

  useEffect(() => {
    // the invoice belongs to this shipment: kept when editing, never copied into a clone
    const si = (initialData?.data || initialData)?.sellerInvoice;
    if (updateId && si) {
      setInvoice({ number: si.number || "", date: si.date || "", file: null });
      setSavedInvoiceDoc(si.docKey ? si.docName || "invoice" : "");
    }
  }, [initialData, updateId]);

  useEffect(() => {
    if (initialData) {
      if (initialData.paymentDetails?.method) {
        setPaymentMode(initialData.paymentDetails.method);
      }
      if (initialData.otherDetails || initialData.clientOrderId) {
        setOtherDetails({
          customerOrderId: initialData.clientOrderId || "",
          resellerName: initialData.otherDetails?.resellerName || "",
          gstin: initialData.otherDetails?.gstin || "",
          ewaybill: initialData.otherDetails?.ewaybill || "",
        });
      }

      // Order-level charges on edit/clone. Rule (same as the server and the API):
      // amount = sum(unitPrice x qty) - totalDiscount + otherCharges.
      // The product rows already hold their own discount/tax, so only the rest goes in the fee boxes.
      const src = initialData.data || initialData;
      const pd = src.paymentDetails || {};
      if (pd.amount !== undefined && pd.amount !== null) {
        const sums = productSums(src.productDetails);
        const amount = num(pd.amount);
        const storedOther = num(pd.otherCharges);
        const storedDisc = num(pd.totalDiscount);
        const addsUp = Math.abs(sums.gross - storedDisc + storedOther - amount) <= 0.01;
        let shipping = 0;
        let discounts = 0;
        if (addsUp || src.channel === "api") {
          shipping = r2(storedOther - sums.tax);
          discounts = r2(storedDisc - sums.discount);
        }
        if (!addsUp && src.channel !== "api") {
          // stored split doesn't match the amount: take whatever the amount holds beyond the products
          const diff = r2(amount - (sums.gross - sums.discount + sums.tax));
          shipping = diff > 0 ? diff : 0;
          discounts = diff < 0 ? -diff : 0;
        } else if (shipping < 0 || discounts < 0) {
          // older orders saved product tax/discount differently: fall back to the difference
          const diff = r2(amount - (sums.gross - sums.discount + sums.tax));
          shipping = diff > 0 ? diff : 0;
          discounts = diff < 0 ? -diff : 0;
        }
        setFees({ shippingCharges: shipping, giftWrap: 0, transactionFee: 0, discounts });
        if (shipping > 0 || discounts > 0) setShowAdditionalFees(true);
      }
    }
  }, [initialData]);
  const [totalPrices, setTotalPrice] = useState("");
  const [fees, setFees] = useState({
    shippingCharges: 0,
    giftWrap: 0,
    transactionFee: 0,
    discounts: 0,
  });
  const [customOrderNumber, setCustomOrderNumber] = useState("");
  const [allData, setAllData] = useState({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  // final amount the buyer pays = products total + shipping + gift wrap + transaction fee - discounts
  const feesTotal = r2(fees.shippingCharges + fees.giftWrap + fees.transactionFee - fees.discounts);
  const totalAmount = r2(num(allData?.totalPrice) + feesTotal);

  const REACT_APP_BACKEND_URL = process.env.REACT_APP_BACKEND_URL;
  // console.log("other details",otherDetails)
  useEffect(() => {
    if (packageData) {
      setAllData((prevData) => ({
        ...prevData,
        ...packageData,
        receiverAddress: packageData?.address?.Recive || {}, // Fix key
      }));
    }
    // console.log(packageData, "this is package data");
  }, [packageData]);
  // console.log(allData, "all data");
  const handleFeeChange = (e) => {
    const { name, value } = e.target;
    setFees((prevFees) => ({
      ...prevFees,
      [name]: Math.max(0, parseFloat(value) || 0),
    }));
  };

  const handleCreateOrder = async () => {
    setIsSubmitting(true);

    const orderData = {
      ...allData,
      fees,
      paymentMode,
      customOrderNumber,
      otherDetails,
    };

    // ✅ Validate required fields
    const requiredFields = [
      {
        key: orderData?.address?.Pickup?.pickupAddress?.contactName,
        label: "Pickup Contact Name",
      },
      // {
      //   key: orderData?.address?.Pickup?.pickupAddress?.email,
      //   label: "Pickup Email",
      // },
      {
        key: orderData?.address?.Pickup?.pickupAddress?.phoneNumber,
        label: "Pickup Phone Number",
      },
      {
        key: orderData?.address?.Pickup?.pickupAddress?.address,
        label: "Pickup Address",
      },
      {
        key: orderData?.address?.Pickup?.pickupAddress?.pinCode,
        label: "Pickup Pin Code",
      },
      {
        key: orderData?.address?.Pickup?.pickupAddress?.city,
        label: "Pickup City",
      },
      {
        key: orderData?.address?.Pickup?.pickupAddress?.state,
        label: "Pickup State",
      },
      {
        key: orderData?.receiverAddress?.contactName,
        label: "Receiver Contact Name",
      },
      // { key: orderData?.receiverAddress?.email, label: "Receiver Email" },
      {
        key: orderData?.receiverAddress?.phoneNumber,
        label: "Receiver Phone Number",
      },
      { key: orderData?.receiverAddress?.address, label: "Receiver Address" },
      { key: orderData?.receiverAddress?.pinCode, label: "Receiver Pin Code" },
      { key: orderData?.receiverAddress?.city, label: "Receiver City" },
      { key: orderData?.receiverAddress?.state, label: "Receiver State" },
      { key: orderData?.products?.length, label: "Products" },
      { key: orderData?.paymentMode, label: "Payment Mode" },

      // {key:orderData?.selectedCommodityId,label:"Product Type"}
    ];

    const missingField = requiredFields.find((field) => !field.key);
    if (missingField) {
      Notification(`${missingField.label} is required.`, "info");
      setIsSubmitting(false);
      return;
    }

    // One amount rule (same as the server): amount = sum(unitPrice x qty) - totalDiscount + otherCharges
    const sums = productSums(orderData.products);
    const otherCharges = r2(sums.tax + fees.shippingCharges + fees.giftWrap + fees.transactionFee);
    const totalDiscount = r2(sums.discount + fees.discounts);
    const finalAmount = r2(sums.gross - totalDiscount + otherCharges);
    if (finalAmount <= 0) {
      Notification("Order total must be more than 0. Please check the discounts.", "info");
      setIsSubmitting(false);
      return;
    }

    // B2C Specific Validation
    if (orderData.orderType === "B2C") {
      if (!orderData.deadWeight) {
        Notification("Dead Weight is required for B2C orders", "info");
        setIsSubmitting(false);
        return;
      }

      if (!orderData.dimensions?.length) {
        Notification("Length is required for B2C orders", "info");
        setIsSubmitting(false);
        return;
      }
      if (!orderData.dimensions?.width) {
        Notification("Width is required for B2C orders", "info");
        setIsSubmitting(false);
        return;
      }
      if (!orderData.dimensions?.height) {
        Notification("Height is required for B2C orders", "info");
        setIsSubmitting(false);
        return;
      }
    }

    // 🔍 B2B Validations
    if (orderData.orderType === "B2B") {
      if (
        !orderData.B2BPackageDetails ||
        orderData.B2BPackageDetails.length === 0
      ) {
        Notification("At least one B2B package is required", "info");
        setIsSubmitting(false);
        return;
      }

      // Check each package fields
      for (let i = 0; i < orderData.B2BPackageDetails.length; i++) {
        const pkg = orderData.B2BPackageDetails[i];

        if (!pkg.noOfBox) {
          Notification(`Package ${i + 1}: Number of Box is required`, "info");
          setIsSubmitting(false);
          return;
        }

        if (!pkg.weightPerBox) {
          Notification(`Package ${i + 1}: Weight Per Box is required`, "info");
          setIsSubmitting(false);
          return;
        }

        if (!pkg.length) {
          Notification(`Package ${i + 1}: Length is required`, "info");
          setIsSubmitting(false);
          return;
        }

        if (!pkg.width) {
          Notification(`Package ${i + 1}: Width is required`, "info");
          setIsSubmitting(false);
          return;
        }

        if (!pkg.height) {
          Notification(`Package ${i + 1}: Height is required`, "info");
          setIsSubmitting(false);
          return;
        }
      }
    }

    const isCargo = orderData.orderType === "B2B";
    if (isCargo) {
      const invoiceProblem = invoiceNumberError(invoice.number) || invoiceDateError(invoice.date) || invoiceFileError(invoice.file);
      if (invoiceProblem) {
        Notification(invoiceProblem, "info");
        setIsSubmitting(false);
        return;
      }
    }

    if (totalAmount >= 50000 && otherDetails.ewaybill === "") {
      Notification("GST E-Waybill number is required", "info");
      setIsSubmitting(false);
      return;
    }

    // Customer Order ID (optional): no spaces, max 100 characters, must include a number. Checked here for a new
    // order; on update the server checks it only when it was changed (an older id can be kept as it is).
    const coid = (orderData.otherDetails?.customerOrderId || "").trim();
    if (coid && !updateId) {
      const problem = /\s/.test(coid)
        ? "Customer Order ID must not contain spaces"
        : coid.length > 100
          ? "Customer Order ID can be at most 100 characters"
          : !/\d/.test(coid)
            ? "Customer Order ID must include at least one number"
            : null;
      if (problem) {
        Notification(problem, "info");
        setIsSubmitting(false);
        return;
      }
    }

    const data = {
      userId: userId,
      pickupAddress: {
        contactName: orderData.address.Pickup.pickupAddress.contactName,
        email: orderData.address.Pickup.pickupAddress.email,
        phoneNumber: orderData.address.Pickup.pickupAddress.phoneNumber,
        address: orderData.address.Pickup.pickupAddress.address,
        pinCode: orderData.address.Pickup.pickupAddress.pinCode,
        city: orderData.address.Pickup.pickupAddress.city,
        state: orderData.address.Pickup.pickupAddress.state,
      },
      receiverAddress: {
        contactName: orderData.receiverAddress.contactName,
        email: orderData.receiverAddress.email,
        phoneNumber: orderData.receiverAddress.phoneNumber,
        address: orderData.receiverAddress.address,
        pinCode: orderData.receiverAddress.pinCode,
        city: orderData.receiverAddress.city,
        state: orderData.receiverAddress.state,
      },
      productDetails: orderData.products,
      packageDetails: {
        deadWeight: orderData.deadWeight,
        applicableWeight: orderData.applicableWeight,
        volumetricWeight: {
          length: orderData.dimensions.length,
          width: orderData.dimensions.width,
          height: orderData.dimensions.height,
        },
      },
      paymentDetails: {
        method: orderData.paymentMode,
        amount: finalAmount,
        otherCharges,
        totalDiscount,
      },
      otherDetails: {
        resellerName: orderData.otherDetails.resellerName,
        gstin: orderData.otherDetails.gstin,
        ewaybill: orderData.otherDetails.ewaybill,
      },
      // optional Customer Order ID (saved as the order's clientOrderId)
      clientOrderId: (orderData.otherDetails.customerOrderId || "").trim(),
      orderType: orderData.orderType,
      rovType: orderData.rovType,
      // Cargo: the seller's invoice (value = the order total)
      ...(isCargo ? { sellerInvoice: { number: invoice.number.trim(), date: invoice.date } } : {}),
      B2BPackageDetails: {
        applicableWeight: orderData.finalApplicableWeight,
        volumetricWeight: orderData.finalVolumetricWeight,
        packages: orderData.B2BPackageDetails, // full B2B array
      },
      // commodityId:orderData.selectedCommodityId
    };
    // console.log(data, "this is data");
    // console.log("package data",packageData)
    try {
      const token = Cookies.get("session");
      if (!token) {
        Notification("No authentication token found.", "error");
        setIsSubmitting(false);
        return;
      }

      // B2B orders go back to the B2B list (always went to B2C before)
      const ordersListPath = orderData.orderType === "B2B" ? "/dashboard/b2b/order" : "/dashboard/b2c/order";

      let savedId = "";
      if (updateId) {
        // Update existing order
        await axios.put(
          `${REACT_APP_BACKEND_URL}/order/updateOrder/${updateId}`,
          data,
          {
            headers: {
              Authorization: `Bearer ${token}`,
            },
          }
        );
        savedId = String(updateId);
      } else {
        // Create new order
        const res = await axios.post(`${REACT_APP_BACKEND_URL}/order/neworder`, data, {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        });
        savedId = String(res.data?.shipment?._id || "");
      }
      // Cargo: the invoice copy, once the order exists. The order is saved even if this upload fails.
      let uploadFailed = "";
      if (isCargo && invoice.file && savedId) {
        try {
          await uploadInvoiceDoc(savedId, invoice.file);
        } catch (upErr) {
          uploadFailed = upErr?.response?.data?.message || "please try again";
        }
      }
      if (uploadFailed) {
        Notification(`Order ${updateId ? "updated" : "created"}, but the invoice copy was not uploaded (${uploadFailed}). Edit the order to upload it.`, "error");
      } else {
        Notification(
          needInvoice ? "Invoice details saved. You can ship this order now." : updateId ? "Order updated successfully" : "Order created successfully",
          "success"
        );
      }
      navigate(ordersListPath);
    } catch (error) {
      console.log("error", error.response);
      Notification(
        error?.response?.data?.error || error?.response?.data?.message ||
          (updateId ? "Something went wrong while updating the order." : "Something went wrong while creating the order."),
        "error"
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div>
      <div className="border mt-2 border-brand-primary rounded-lg p-4 bg-white hover:shadow-sm transition-shadow">
        <h2 className="text-[12px] sm:text-[14px] font-[600] text-gray-700 mb-2 text-left flex items-center gap-2">
          <span className="bg-brand-primary text-white rounded-lg p-2">
            <FiCreditCard className="text-[14px]" />
          </span>
          Payment Details
        </h2>
        <p className="mb-2 text-gray-700 text-[12px]">
          Select Mode of Payment that your buyer has chosen for the order
        </p>

        {/* Payment Mode */}
        <div className="flex flex-col md:flex-row md:justify-between md:items-center mb-4 space-y-4 md:space-y-0">
          <div className="flex flex-col sm:flex-row items-start sm:space-x-4">
            <div className="flex items-center space-x-2">
              <input
                type="radio"
                name="paymentMode"
                value="COD"
                checked={paymentMode === "COD"}
                onChange={(e) => setPaymentMode(e.target.value)}
                className="h-4 w-4 appearance-none rounded-full border-2 border-brand-primary checked:bg-brand-primary focus:outline-none cursor-pointer"
              />
              <span className="text-gray-700 text-[12px] font-[600]">COD</span>
              <p className="text-[12px] text-gray-500 ml-2">
                ( Additional charges may be applicable. )
              </p>
            </div>

            <div className="flex items-center space-x-2 mt-2 sm:mt-0">
              <input
                type="radio"
                name="paymentMode"
                value="Prepaid"
                checked={paymentMode === "Prepaid"}
                onChange={(e) => setPaymentMode(e.target.value)}
                className="h-4 w-4 appearance-none rounded-full border-2 border-brand-primary checked:bg-brand-primary focus:outline-none cursor-pointer"
              />
              <span className="text-gray-700 text-[12px] font-[600]">
                Prepaid
              </span>
              <p className="text-[12px] text-gray-500 ml-2">
                ( No additional charges. )
              </p>
            </div>
          </div>
        </div>

        {/* Additional Fees */}
        <button
          onClick={() => setShowAdditionalFees(!showAdditionalFees)}
          className="text-[#e8cafe] text-xs flex items-left space-x-2"
        >
          <span className="text-brand-primary hover:underline text-left hover:text-green-500 text-[12px] font-[600]">
            <span className="text-brand-primary hover:underline hover:text-green-500 text-[12px] font-[600]">
              +
            </span>
            Add Shipping Charges, Gift Wrap, Transaction Fee
          </span>
          <span className="ml-2 text-[12px] font-[400] text-gray-500">
            (optional)
          </span>
        </button>

        {showAdditionalFees && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2 mt-2">
            {FEE_FIELDS.map(({ key, label }) => {
              return (
                <div key={key} className="flex flex-col">
                  <label className="text-[12px] font-[600] mb-1 text-gray-700">
                    {label}
                  </label>

                  {/* Input Wrapper */}
                  <div className="flex items-center border rounded-lg overflow-hidden focus-within:ring-1 focus-within:ring-brand-primary focus-within:border-brand-primary">
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      name={key}
                      value={fees[key] || ""}
                      onChange={handleFeeChange}
                      className="w-full px-3 py-2 text-[12px] focus:outline-none border-none"
                      placeholder="0"
                    />

                    <span className="px-3 py-2 bg-gray-100 text-[12px] text-gray-600 border-l">
                      ₹
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Order total incl. the charges above (this is the amount saved on the order / collected for COD) */}
        <div className="mt-3 pt-2 border-t text-[12px] text-gray-700 flex flex-wrap justify-end gap-x-3 gap-y-1">
          {feesTotal !== 0 && (
            <span className="text-gray-500">
              Products ₹{r2(allData?.totalPrice).toFixed(2)}
              {fees.shippingCharges + fees.giftWrap + fees.transactionFee > 0 &&
                ` + Charges ₹${r2(fees.shippingCharges + fees.giftWrap + fees.transactionFee).toFixed(2)}`}
              {fees.discounts > 0 && ` − Discount ₹${r2(fees.discounts).toFixed(2)}`}
            </span>
          )}
          <span className="font-[600]">Order Total: ₹{totalAmount.toFixed(2)}</span>
        </div>

        {/* Finalize Order */}
      </div>
      {allData?.orderType === "B2B" && (
        <InvoiceDetails
          amount={totalAmount}
          invoice={invoice}
          setInvoice={setInvoice}
          savedDocName={savedInvoiceDoc}
          orderId={updateId}
          needInvoice={needInvoice}
        />
      )}
      <OtherDetails
        amount={totalAmount}
        otherDetails={otherDetails}
        setOtherDetails={setOtherDetails}
      />
      <div className="flex justify-end my-2">
        <button
          onClick={handleCreateOrder}
          disabled={isSubmitting}
          className="bg-brand-primary font-[600] hover:bg-green-500 text-white text-[12px] px-3 py-2 rounded-lg shadow-sm"
        >
          {isSubmitting ? "Processing..." : (updateId ? "Update Order" : "Create Order")}
        </button>
      </div>
    </div>
  );
};

export default PaymentDetails;
