import React, { useState, useLayoutEffect } from "react";
import { createPortal } from "react-dom";
import { FiMoreHorizontal } from "react-icons/fi";
import { useNavigate } from "react-router-dom";
import {
    isAmazonAtsOrder,
    handleB2BLabel,
    handleGatiDocketCopy,
    cancelB2BOrder,
    cancelOrder as deleteNewOrder,
    handleCancelOrderAtBooked,
} from "./orderActions";

const OrderRowActions = ({
    index,
    order,
    dropdownOpen,
    toggleDropdown,
    dropdownRefs,
    toggleButtonRefs,
    dropdownDirection, // kept for prop compatibility, but we calc locally primarily
    handleInvoice,
    handleLabel,
    handleManifest,
    cancelOrder,
    handleCancelOrder,
    refresh,
    setRefresh,
    handleClone,
    handleUpdateOrder,
    onVerifyOrder,
    aiVerifyEnabled,
    verifyingOrders,
    setDropdownOpen = () => { },
    renderOnly = "both" // "both", "action", "dropdown"
}) => {
    const navigate = useNavigate();
    const [position, setPosition] = useState(null);
    const isNewOrder = order.status === "new";
    const isB2B = order.orderType === "B2B";

    // Delete vs cancel follows the ORDER'S STATUS, exactly like the menu label below — never which handler the
    // page happened to pass in:
    //   new (not booked)  -> "Delete Order": the order is removed from the database
    //   booked            -> "Cancel Order": the courier booking is cancelled + refunded, the order stays
    const onCancel = (e) => {
        e.stopPropagation();
        if (isNewOrder) {
            (cancelOrder || deleteNewOrder)({ orderId: order._id, orderNumber: order.orderId, refresh, setRefresh });
        } else if (isB2B) {
            // a booked B2B order is cancelled with its courier (and refunded) by the B2B route
            cancelB2BOrder({ orderId: order._id, orderNumber: order.orderId, setRefresh });
        } else {
            (handleCancelOrder || handleCancelOrderAtBooked)(order, setRefresh);
        }
        setDropdownOpen(null);
    };

    const getStatusAction = (order) => ({
        new: {
            label: "Ship Now",
            className: "sm:bg-brand-primary bg-white text-brand-primary sm:text-white sm:border-0 border border-brand-primary",
            onClick: () =>
                navigate(order.orderType === "B2B"
                    ? `/dashboard/order/b2b/courierSelection/${order._id}`
                    : `/dashboard/order/courierSelection/${order._id}`
                ),
        },
        // Booked: {
        //     label: "Schedule Pickup",
        //     className: "sm:bg-brand-primary bg-white text-brand-primary sm:text-white sm:border-0 border border-brand-primary",
        //     onClick: () =>
        //         handleScheduledPickup(order),
        // },
        // "Ready To Ship": {
        //     label: "Download Manifest",
        //     className: "sm:bg-brand-primary bg-white text-brand-primary sm:text-white sm:border-0 border border-brand-primary",
        //     onClick: () =>
        //         handleManifest(order._id),
        // },
        Cancelled: {
            label: "Clone Order",
            className: "sm:bg-brand-primary bg-white text-brand-primary sm:text-white sm:border-0 border border-brand-primary",
            onClick: () =>
                handleClone ? handleClone(order._id, navigate) : null
        },
    });

    const action = getStatusAction(order)[order.status];

    // Status-based visibility logic
    const showCancel = ["Ready To Ship"].includes(order.status);
    const cancelLabel = isNewOrder ? "Delete Order" : "Cancel Order";
    const restrictedForManifest = ["new", "Cancelled"];
    // A booked Cargo shipment gets its AWB a little after booking: until then its label / invoice / manifest would
    // carry no shipment details (the backend refuses them too), so they are not offered.
    const awbPending = isB2B && !["new", "processing", "Cancelled"].includes(order.status) && !order.awb_number;
    const showDownloadManifest = !restrictedForManifest.includes(order.status) && !awbPending;
    const restrictedForLabel = ["new",  "Cancelled"];
    const showDownloadLabel = !restrictedForLabel.includes(order.status) && !awbPending;

    // Calculate position whenever we open
    useLayoutEffect(() => {
        if (dropdownOpen === index && toggleButtonRefs.current[index]) {
            const rect = toggleButtonRefs.current[index].getBoundingClientRect();
            const spaceBelow = window.innerHeight - rect.bottom;
            const openUp = spaceBelow < 250; // Threshold for flipping

            setPosition({
                top: openUp ? 'auto' : rect.bottom + 5,
                bottom: openUp ? window.innerHeight - rect.top + 5 : 'auto',
                left: rect.right - 160, // Align right edge of dropdown (w-40 = 160px) to right edge of button
                transformOrigin: openUp ? 'bottom right' : 'top right'
            });
        }
    }, [dropdownOpen, index, toggleButtonRefs]);

    const isOpen = dropdownOpen === index;

    return (
        <div className="flex justify-center items-center gap-2">
            {(renderOnly === "both" || renderOnly === "action") && action && (
                <button
                    className={`h-[30px] px-2 py-1 sm:px-2 sm:py-2 rounded-lg text-[10px] font-[600]
      hover:opacity-90 transition-all duration-200
      ${renderOnly === 'action' ? 'w-full mt-2' : ''}
      ${action.className}`}
                    onClick={(e) => {
                        e.stopPropagation();
                        action.onClick();
                    }}
                >
                    {action.label}
                </button>
            )}

            {(renderOnly === "both" || renderOnly === "dropdown") && (
                <div className="relative inline-block" ref={el => { if (dropdownRefs.current) dropdownRefs.current[index] = el }}>
                    <button
                        ref={el => { if (toggleButtonRefs.current) toggleButtonRefs.current[index] = el }}
                        className={`text-gray-700 rounded-lg text-[10px] p-2 bg-gray-100 transition-colors ${isOpen ? 'bg-brand-secondary/10 text-brand-primary' : ''}`}
                        onClick={(e) => {
                            e.stopPropagation();
                            toggleDropdown(index);
                        }}
                    >
                        <FiMoreHorizontal size={16} className={isOpen ? "text-brand-primary" : "text-gray-700"} />
                    </button>

                    {isOpen && position && createPortal(
                        <>
                            {/* Mobile Backdrop */}
                            <div className="fixed inset-0 z-[60] md:hidden" onClick={() => setDropdownOpen(null)}></div>

                            <div
                                className="fixed z-[9999] bg-white border rounded-lg shadow-sm w-40 animate-popup-in overflow-hidden"
                                style={{
                                    top: position.top,
                                    bottom: position.bottom,
                                    left: position.left,
                                    transformOrigin: position.transformOrigin
                                }}
                                onClick={(e) => e.stopPropagation()}
                            >
                                <ul className="text-[10px] font-[600]">
                                    {/* Verify Order logic */}
                                    {onVerifyOrder && ["Ready To Ship"].includes(order.status) && (
                                        <li
                                            onClick={(e) => {
                                                e.stopPropagation();
                                                if (aiVerifyEnabled && !verifyingOrders.has(order._id)) onVerifyOrder(order._id);
                                                setDropdownOpen(null);
                                            }}
                                            className={`px-3 py-2 transition-colors ${
                                                aiVerifyEnabled 
                                                    ? "text-brand-primary hover:bg-brand-secondary/8 cursor-pointer" 
                                                    : "text-gray-400 cursor-not-allowed"
                                            }`}
                                        >
                                            {verifyingOrders?.has(order._id) ? "Verifying..." : "Verify Order"}
                                        </li>
                                    )}

                                    {awbPending && (
                                        <li className="px-3 py-2 text-amber-700 bg-amber-50 leading-snug cursor-default">
                                            AWB is being generated. Label, invoice and manifest will be available in a few minutes.
                                        </li>
                                    )}

                                    {/* Label logic */}
                                    {showDownloadLabel && (
                                        isAmazonAtsOrder(order) && order.label ? (
                                            <li className="hover:bg-brand-secondary/8 transition-colors">
                                                <a
                                                    href={order.label}
                                                    download
                                                    target="_blank"
                                                    rel="noopener noreferrer"
                                                    className="block px-3 py-2 text-gray-700"
                                                    onClick={() => setDropdownOpen(null)}
                                                >
                                                    Download Label
                                                </a>
                                            </li>
                                        ) : (
                                            <li
                                                onClick={(e) => {
                                                    e.stopPropagation();
                                                    if (isB2B) handleB2BLabel(order._id);
                                                    else if (handleLabel) handleLabel(order._id);
                                                    setDropdownOpen(null);
                                                }}
                                                className="px-3 py-2 text-gray-700 hover:bg-brand-secondary/8 cursor-pointer transition-colors"
                                            >
                                                Download Label
                                            </li>
                                        )
                                    )}

                                    {/* Gati: the carrier's docket (LR) copy for the pickup person (Cargo and B2C) */}
                                    {order.partner === "Gati" && order.awb_number && showDownloadLabel && (
                                        <li
                                            onClick={(e) => {
                                                e.stopPropagation();
                                                handleGatiDocketCopy(order._id, isB2B);
                                                setDropdownOpen(null);
                                            }}
                                            className="px-3 py-2 text-gray-700 hover:bg-brand-secondary/8 cursor-pointer transition-colors"
                                        >
                                            Gati Docket Copy
                                        </li>
                                    )}

                                    {/* Invoice logic */}
                                    {!awbPending && <li
                                        onClick={(e) => {
                                            e.stopPropagation();
                                            if (handleInvoice) handleInvoice(order._id);
                                            setDropdownOpen(null);
                                        }}
                                        className="px-3 py-2 text-gray-700 hover:bg-brand-secondary/8 cursor-pointer transition-colors"
                                    >
                                        Download Invoice
                                    </li>}

                                    {/* Manifest logic */}
                                    {showDownloadManifest && (
                                        <li
                                            onClick={(e) => {
                                                e.stopPropagation();
                                                if (handleManifest) handleManifest(order._id);
                                                setDropdownOpen(null);
                                            }}
                                            className="px-3 py-2 text-gray-700 hover:bg-brand-secondary/8 cursor-pointer transition-colors"
                                        >
                                            Download Manifest
                                        </li>
                                    )}

                                    {/* Clone Order logic */}
                                    {handleClone && (
                                        <li
                                            onClick={(e) => {
                                                e.stopPropagation();
                                                const userId = order.userId?._id || order.userId;
                                                handleClone(order._id, navigate, userId);
                                                setDropdownOpen(null);
                                            }}
                                            className="px-3 py-2 text-gray-700 hover:bg-brand-secondary/8 cursor-pointer transition-colors"
                                        >
                                            Clone Order
                                        </li>
                                    )}

                                    {/* Update Order logic - only for new orders */}
                                    {isNewOrder && handleUpdateOrder && (
                                        <li
                                            onClick={(e) => {
                                                e.stopPropagation();
                                                handleUpdateOrder(order);
                                                setDropdownOpen(null);
                                            }}
                                            className="px-3 py-2 text-gray-700 hover:bg-brand-secondary/8 cursor-pointer transition-colors"
                                        >
                                            Update Order
                                        </li>
                                    )}

                                    {/* Cancel logic */}
                                    {(isNewOrder || showCancel) && (
                                        <li
                                            className="px-3 py-2 text-red-500 hover:bg-red-50 cursor-pointer transition-colors"
                                            onClick={onCancel}
                                        >
                                            {cancelLabel}
                                        </li>
                                    )}
                                </ul>
                            </div>
                        </>,
                        document.body
                    )}
                </div>
            )}
        </div>
    );
};

export default OrderRowActions;
