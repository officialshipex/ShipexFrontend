import React, { useState } from "react";
import dayjs from "dayjs";
import { FiCopy, FiCheck } from "react-icons/fi";
import { getCarrierLogo } from "../../Common/getCarrierLogo"
import { Truck } from "lucide-react";
import { Notification } from "../../Notification";

const ShippingDetailsSection = ({ order }) => {
    const [copiedAwb, setCopiedAwb] = useState(false);

    const handleCopyAwb = () => {
        if (order.awb_number) {
            navigator.clipboard.writeText(order.awb_number);
            setCopiedAwb(true);
            setTimeout(() => setCopiedAwb(false), 1500);
        }
    };

    const getModeFromCourier = (courierServiceName = "") => {
        return courierServiceName.toLowerCase().includes("air")
            ? "Air"
            : "Surface";
    };


    // Only show if status is not "new" and not "Cancelled"
    if (order.status === "new") {
        return null;
    }

    return (
        <div className="bg-white p-4 rounded-lg shadow-sm">
            <div className="flex items-center gap-2 mb-2 border-b pb-2">
                <p className="p-2 bg-brand-secondary/16 hidden sm:block rounded-full">
                    <Truck className="w-4 h-4 text-brand-primary" />
                </p>

                <h2 className="text-[12px] sm:text-[14px] font-[600] text-gray-700">
                    Shipping Details
                </h2>
            </div>


            <div className="grid grid-cols-2 font-[600] sm:grid-cols-4 gap-2 text-[10px] sm:text-[12px]">
                <div>
                    <span className="font-[600] text-gray-700">Shipment Created:</span>
                    <p className="text-gray-500">
                        {order.shipmentCreatedAt
                            ? dayjs(order.shipmentCreatedAt).format("DD MMM YYYY, hh:mm A")
                            : "-"}
                    </p>
                </div>

                <div>
                    <span className="font-[600] text-gray-700">Estimated Pickup Date:</span>
                    {/* the pickup day given at booking (it used to show the invoice date here). Stored as that IST
                        day at 00:00 UTC, so formatted in UTC = the right day everywhere. */}
                    <p className="text-gray-500">
                        {order.pickupDate
                            ? new Date(order.pickupDate).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric", timeZone: "UTC" })
                            : "-"}
                    </p>
                </div>

                <div>
                    <span className="font-[600] text-gray-700">EDD (Estimated Delivery Date):</span>
                    <p className="text-gray-500">
                        {order.estimatedDeliveryDate ? dayjs(order.estimatedDeliveryDate).format("DD MMM YYYY") : "-"}
                    </p>
                </div>

                <div>
                    <span className="font-[600] text-gray-700">Delivered Date:</span>
                    {order.status === "Delivered" ? (
                        <p className="text-gray-500">
                            {(() => {
                                const lastTracking = order.tracking && order.tracking[order.tracking.length - 1];
                                if (!lastTracking || !lastTracking.StatusDateTime) return "-";
                                const date = new Date(lastTracking.StatusDateTime);

                                const day = String(date.getUTCDate()).padStart(2, "0");
                                const month = date.toLocaleString("en-US", {
                                    month: "short",
                                    timeZone: "UTC",
                                });
                                const year = date.getUTCFullYear();

                                let hours = date.getUTCHours();
                                const minutes = String(date.getUTCMinutes()).padStart(2, "0");
                                const amPm = hours >= 12 ? "PM" : "AM";
                                hours = hours % 12 || 12;

                                return `${day} ${month} ${year}, ${hours}:${minutes} ${amPm}`;
                            })()}
                        </p>
                    ) : (
                        <p className="text-gray-500">
                            -
                        </p>
                    )}
                </div>

                <div>
                    <span className="font-[600] text-gray-700">Courier:</span>
                    <div className="flex items-center gap-2">
                        {order.courierServiceName && (
                            <img
                                src={getCarrierLogo(order.courierServiceName)}
                                alt={order.courierServiceName}
                                className="w-12 h-6 rounded-full border"
                            />
                        )}
                    </div>
                </div>


                <div>
                    <span className="font-[600] text-gray-700">Courier Service:</span>
                    <p className="text-gray-500">{order.courierServiceName || "-"}</p>
                </div>

                {/* AWB with Copy Functionality */}
                {order.awb_number && (
                    <div className="group">
                        <span className="font-[600] text-gray-700">AWB Number:</span>
                        <div className="flex items-center gap-2">
                            <p className="text-brand-primary">{order.awb_number}</p>

                            <div
                                onClick={handleCopyAwb}
                                className="md:opacity-0 md:group-hover:opacity-100 cursor-pointer transition-opacity"
                            >
                                <div className="relative flex items-center justify-center text-gray-500 hover:text-brand-primary">
                                    {copiedAwb ? (
                                        <FiCheck className="w-3 h-3 text-brand-primary" />
                                    ) : (
                                        <FiCopy className="w-3 h-3" />
                                    )}

                                    {/* Tooltip */}
                                    <span className="absolute -top-8 left-1/2 transform -translate-x-1/2 scale-95 opacity-0 group-hover:opacity-100 transition-all duration-150 bg-gray-500 text-white text-[10px] px-2 py-1 rounded whitespace-nowrap z-10">
                                        {copiedAwb ? "Copied!" : "Click to copy"}
                                    </span>
                                </div>
                            </div>
                        </div>
                    </div>
                )}



                <div>
                    <span className="font-[600] text-gray-700">Mode:</span>
                    <p className="text-gray-500">
                        {order.courierServiceName
                            ? getModeFromCourier(order.courierServiceName)
                            : "-"}
                    </p>
                </div>


                {/* B2B child AWBs (one per extra box; the master is the AWB above) */}
                {order.orderType === "B2B" && order.child_awb_numbers?.filter(Boolean).length > 0 && (
                    <div className="col-span-2 sm:col-span-4">
                        <span className="font-[600] text-gray-700">
                            Child AWB Numbers ({order.child_awb_numbers.filter(Boolean).length}):
                        </span>
                        <div className="flex flex-wrap gap-x-3 gap-y-1 max-h-24 overflow-y-auto">
                            {order.child_awb_numbers.filter(Boolean).map((awb) => (
                                <p
                                    key={awb}
                                    onClick={() => {
                                        navigator.clipboard.writeText(awb);
                                        Notification(`Copied ${awb}`, "success");
                                    }}
                                    title="Click to copy"
                                    className="text-brand-primary cursor-pointer hover:underline"
                                >
                                    {awb}
                                </p>
                            ))}
                        </div>
                    </div>
                )}

                {/* Pickup ID with Copy Functionality */}
                {order.pickupId && (
                    <div className="group">
                        <span className="font-[600] text-gray-700">Pickup ID:</span>
                        <div className="flex items-center gap-2">
                            <p className="text-gray-500">{order.pickupId}</p>

                            <div
                                onClick={() => {
                                    navigator.clipboard.writeText(order.pickupId);
                                    setCopiedAwb(true);
                                    setTimeout(() => setCopiedAwb(false), 1500);
                                }}
                                className="md:opacity-0 md:group-hover:opacity-100 cursor-pointer transition-opacity"
                            >
                                <div className="relative flex items-center justify-center w-5 h-5 rounded bg-white shadow-md text-gray-500 hover:text-brand-primary">
                                    {copiedAwb ? (
                                        <FiCheck className="w-3 h-3 text-green-600" />
                                    ) : (
                                        <FiCopy className="w-3 h-3" />
                                    )}

                                    {/* Tooltip */}
                                    <span className="absolute -top-8 left-1/2 transform -translate-x-1/2 scale-95 opacity-0 group-hover:opacity-100 transition-all duration-150 bg-gray-500 text-white text-[10px] px-2 py-1 rounded whitespace-nowrap z-10">
                                        {copiedAwb ? "Copied!" : "Click to copy"}
                                    </span>
                                </div>
                            </div>
                        </div>
                    </div>
                )}
            </div>
        </div>
    );
};

export default ShippingDetailsSection;
