import { useEffect, useState } from "react";
import { ChevronRight, Edit2, Eye, EyeOff, BadgeCheck } from "lucide-react";
import avatar from "../../../assets/avatar.png";
import { useParams, useNavigate } from "react-router-dom";
import axios from "axios";
import Cookies from "js-cookie";
import ThreeDotLoader from "../../../Loader";
import { FiEdit, FiAlertCircle } from "react-icons/fi";
// import BankDetailsEditModal from "./BankDetailsEditModal";
// import AadharDetailsEditModal from "./AadharDetailsEditModal";
// import PanDetailsEditModal from "./PanDetailsEditModal";
// import GstDetailsEditModal from "./GstDetailsEditModal";
import { Notification } from "../../../Notification";
import TwoFactor from "../TwoFactor";
import { useBranding } from "../../../context/BrandingContext";
// import UpdateRateCardPopup from "./UpdateRateCardPopup"
// import EarlyCODModal from "../Billings/EarlyCodPopup";
import { User, MapPin, ExternalLink, CheckCircleIcon, Clock, CreditCard, IdCard, FileText, Settings, Info, Wallet, Download } from "lucide-react";

// Referral Commission Edit Modal
const ReferralCommissionEditModal = ({
  isOpen,
  onClose,
  userId,
  currentValue,
  onSave,
}) => {
  const [newValue, setNewValue] = useState(currentValue || "");

  const handleSave = () => {
    onSave(newValue);
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
      <div className="bg-white p-4 rounded-lg w-full max-w-md shadow-2xl">
        <h2 className="text-[12px] sm:text-[14px] font-[600] mb-4 text-gray-700">
          Update Referral Commission
        </h2>
        <input
          type="number"
          value={newValue}
          onChange={(e) => setNewValue(e.target.value)}
          className="w-full border border-gray-300 rounded-lg px-3 py-2 text-[12px] sm:text-[14px] focus:outline-none focus:ring-2 focus:ring-brand-primary focus:border-transparent"
          placeholder="Enter commission percentage"
        />
        <div className="flex justify-end gap-3 mt-4">
          <button
            onClick={onClose}
            className="px-3 py-2 rounded-lg border border-gray-300 text-gray-700 hover:bg-gray-50 text-[10px] sm:text-[12px] font-[600] transition-colors"
          >
            Cancel
          </button>
          <button
            onClick={handleSave}
            className="px-3 py-2 rounded-lg bg-brand-primary text-white hover:bg-green-500 text-[10px] sm:text-[12px] font-[600] transition-colors"
          >
            Save
          </button>
        </div>
      </div>
    </div>
  );
};

export default function ProfileCard() {
  const [activeTab, setActiveTab] = useState("My Profile");
  const { id } = useParams();
  const { twoFactorEnabled } = useBranding();
  const [loading, setLoading] = useState(true);
  const REACT_APP_BACKEND_URL = process.env.REACT_APP_BACKEND_URL;
  const [tabContent, setTabContent] = useState({});
  const [userData, setUserData] = useState();
  const [admin, setAdmin] = useState(false);
  const [showBankEditModal, setShowBankEditModal] = useState(false);
  const [showAadharEditModal, setShowAadharEditModal] = useState(false);
  const [showPanEditModal, setShowPanEditModal] = useState(false);
  const [showGstEditModal, setShowGstEditModal] = useState(false);
  const [showReferralModal, setShowReferralModal] = useState(false);
  const [isEnabled, setIsEnabled] = useState(false);
  const [showPrivateKey, setShowPrivateKey] = useState(false);
  const [showRateCardModal, setShowRateCardModal] = useState(false);
  const [hoveredAddress, setHoveredAddress] = useState(null);
  const [hoveredAadharAddress, setHoveredAadharAddress] = useState(null);
  const [showEarlyCODModal, setShowEarlyCODModal] = useState(false);
  const [selectedUserId, setSelectedUserId] = useState(null);
  const [notificationSettings, setNotificationSettings] = useState(null);
  const [apiAccess, setApiAccess] = useState(false);
  const [triggeringCod, setTriggeringCod] = useState(false);
  const navigate = useNavigate();

  // API Details shows either the B2C API or the B2B API, never both mixed
  const [apiMode, setApiMode] = useState("B2C");
  // B2B side: the seller's own B2B switch (b2bApiAccess — like apiAccess for B2C) + key status. The admin's B2B
  // switch is on the admin's user details screen; when it is off, this one cannot be turned on.
  const [b2bAccess, setB2bAccess] = useState(null);
  const [b2bAccessError, setB2bAccessError] = useState("");
  useEffect(() => {
    if (apiMode !== "B2B") return undefined;
    let alive = true;
    setB2bAccessError("");
    axios
      .get(`${REACT_APP_BACKEND_URL}/b2b-api/access`, { headers: { Authorization: `Bearer ${Cookies.get("session")}` } })
      .then((res) => alive && setB2bAccess(res.data?.data || null))
      .catch((error) => {
        if (!alive) return;
        setB2bAccess(null);
        setB2bAccessError(error?.response?.data?.message || "Could not load B2B API access");
      });
    return () => {
      alive = false;
    };
  }, [apiMode, REACT_APP_BACKEND_URL]);
  const b2bBlockedByAdmin = b2bAccess?.adminB2BApiAccess === false;
  const handleB2BAccessToggle = async () => {
    if (!b2bAccess || b2bBlockedByAdmin) return;
    const next = !b2bAccess.b2bApiAccess;
    setB2bAccess({ ...b2bAccess, b2bApiAccess: next });
    try {
      const res = await axios.put(
        `${REACT_APP_BACKEND_URL}/b2b-api/access`,
        { enabled: next },
        { headers: { Authorization: `Bearer ${Cookies.get("session")}` } }
      );
      if (res.data?.data) setB2bAccess((prev) => (prev ? { ...prev, ...res.data.data } : prev));
      Notification(next ? "B2B API access turned on" : "B2B API access turned off", "success");
    } catch (error) {
      setB2bAccess({ ...b2bAccess, b2bApiAccess: !next });
      Notification(error?.response?.data?.message || "Error updating B2B API access", "error");
    }
  };

  // B2B (Cargo) API: documentation PDF and Postman collection, generated by the backend in this company's own
  // brand with its own API address (Shipex-backend API/B2B/b2bApiDocs.js)
  const [b2bDownload, setB2bDownload] = useState("");
  const downloadB2B = async (kind) => {
    setB2bDownload(kind);
    try {
      const headers = { Authorization: `Bearer ${Cookies.get("session")}` };
      let blob;
      let name;
      if (kind === "pdf") {
        const res = await axios.get(`${REACT_APP_BACKEND_URL}/b2b-api/docs.pdf`, { headers, responseType: "blob" });
        blob = res.data;
        name = /filename="([^"]+)"/.exec(String(res.headers?.["content-disposition"] || ""))?.[1] || "B2B-API-Documentation.pdf";
      } else {
        const res = await axios.get(`${REACT_APP_BACKEND_URL}/b2b-api/postman`, { headers });
        const { collection, fileName } = res.data?.data || {};
        blob = new Blob([JSON.stringify(collection, null, 2)], { type: "application/json" });
        name = fileName || "B2B-API.postman_collection.json";
      }
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = name;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 60000);
    } catch {
      Notification(kind === "pdf" ? "Could not download the B2B API documentation" : "Could not download the B2B Postman collection", "error");
    } finally {
      setB2bDownload("");
    }
  };
  // B2C API documentation page in this company's own name and API address (Shipex-backend API/b2cApiDocs.js) —
  // it used to open ShipexIndia's docs site for every company. The tab opens on the click (not blocked as a pop-up)
  // and shows the page once it arrives.
  const openB2CDocs = async () => {
    const tab = window.open("", "_blank");
    try {
      const res = await axios.get(`${REACT_APP_BACKEND_URL}/b2c-api/docs`, { headers: { Authorization: `Bearer ${Cookies.get("session")}` } });
      const url = URL.createObjectURL(new Blob([res.data?.data?.html || ""], { type: "text/html" }));
      if (tab) tab.location.href = url; else window.open(url, "_blank");
      setTimeout(() => URL.revokeObjectURL(url), 60000);
    } catch {
      if (tab) tab.close();
      Notification("Could not open the API documentation", "error");
    }
  };
  // B2C API Postman collection in this company's own name and API address (Shipex-backend API/b2cApiDocs.js) —
  // it used to open ShipexIndia's public Postman page for every company
  const [b2cPostmanBusy, setB2cPostmanBusy] = useState(false);
  const downloadB2CPostman = async () => {
    setB2cPostmanBusy(true);
    try {
      const res = await axios.get(`${REACT_APP_BACKEND_URL}/b2c-api/postman`, { headers: { Authorization: `Bearer ${Cookies.get("session")}` } });
      const { collection, fileName } = res.data?.data || {};
      const url = URL.createObjectURL(new Blob([JSON.stringify(collection, null, 2)], { type: "application/json" }));
      const a = document.createElement("a");
      a.href = url;
      a.download = fileName || "B2C-API.postman_collection.json";
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 60000);
    } catch {
      Notification("Could not download the Postman collection", "error");
    } finally {
      setB2cPostmanBusy(false);
    }
  };
  useEffect(() => {
    const fetchAdmin = async () => {
      try {
        const res = await axios.get(
          `${REACT_APP_BACKEND_URL}/user/getUserDetails`,
          {
            headers: { Authorization: `Bearer ${Cookies.get("session")}` },
          }
        );
        setAdmin(res.data.user.isAdmin);
      } catch (error) {
        console.log("Error fetching admin status:", error);
      }
    };
    fetchAdmin();
  }, []);

  const fetchUsers = async () => {
    try {
      setLoading(true);
      const token = Cookies.get("session");
      const response = await axios.get(
        `${REACT_APP_BACKEND_URL}/user/getUserById`,
        {
          headers: { Authorization: `Bearer ${token}` },
          params: { id },
        }
      );

      const user = response.data.userDetails;
      // console.log("user", user);
      setUserData(user);
      setIsEnabled(user.isBlocked);
      setApiAccess(user.apiAccess);

      const dynamicTabs = {
        "Contact Details": {
          Name: user.fullname || "N/A",
          Email: user.email || "N/A",
          Phone: user.phoneNumber || "N/A",
          "User type": user?.gstDetails?.gstNumber ? "COMPANY" : "INDIVIDUAL",
          "Company name": user?.company || "--",
          Joined: new Date(user.createdAt)
            .toLocaleDateString("en-GB", {
              day: "2-digit",
              month: "short",
              year: "numeric",
            })
            .replace(/ /g, " "),
        },
        "Address Details": {
          "Address":
            user?.gstDetails?.companyAddress ||
            user?.billingAddress?.address ||
            "N/A",
          City:
            user?.gstDetails?.city ||
            user?.billingAddress?.city ||
            "N/A",
          State:
            user?.gstDetails?.state ||
            user?.billingAddress?.state ||
            "N/A",
          Country: "India",
          Pincode:
            user?.gstDetails?.pincode ||
            user?.billingAddress?.postalCode ||
            "N/A",
          GSTIN: user?.gstDetails?.gstNumber || "--",
        },
        "Bank Details": {
          "Bank Name": user?.accountDetails?.bankName || "N/A",
          "Account Holder Name": user?.accountDetails?.beneficiaryName || "N/A",
          "Account Number": user?.accountDetails?.accountNumber || "N/A",
          IFSC: user?.accountDetails?.ifscCode || "N/A",
          "Branch Name": user?.accountDetails?.branchName || "N/A",
        },
        "Aadhar Details": {
          Name: user?.aadharDetails?.nameOnAadhar || "N/A",
          "Aadhaar Number": user?.aadharDetails?.aadharNumber || "N/A",
          State: user?.aadharDetails?.state || "N/A",
          Address: user?.aadharDetails?.address || "N/A",
        },
        "PAN Details": {
          "PAN Number": user?.panDetails?.panNumber || "N/A",
          Name: user?.panDetails?.nameOnPan || "N/A",
          Type: user?.panDetails?.panType || "N/A",
          "PAN Ref ID": user?.panDetails?.referenceId || "N/A",
        },
        "KYC using Aadhaar": {
          "KYC Status": user.kycStatus ? "Verified" : "Pending",
          "Verified at": user.kycStatus
            ? new Date(user.updatedAt).toLocaleDateString("en-GB", {
              day: "2-digit",
              month: "short",
              year: "numeric",
            })
            : "N/A",
        },
        "KAM Details": {
          "Name": user?.kamDetails?.kamName || "N/A",
          "Email": user?.kamDetails?.kamEmail || "N/A",
          "Phone": user?.kamDetails?.kamPhone || "N/A",
        },
        "API Details": {
          "Private Key": "xxxxxxxxxxxxxx",
          "Public Key": user?.apiKeys?.publicKey || "ulpvCErg0B3jiR4DAtnZ",
        },
      };

      setTabContent(dynamicTabs);
    } catch (error) {
      console.error("Error fetching users:", error);
    } finally {
      setLoading(false);
    }
  };

  const handleProfileImageUpload = async (e) => {
    try {
      const file = e.target.files[0];
      if (!file) return;

      const formData = new FormData();
      formData.append("profileImage", file);

      const token = Cookies.get("session");

      const res = await axios.post(
        `${REACT_APP_BACKEND_URL}/user/update-profile`,
        formData,
        {
          headers: {
            Authorization: `Bearer ${token}`,
            "Content-Type": "multipart/form-data",
          },
        }
      );

      // Update UI immediately
      setUserData((prev) => ({
        ...prev,
        logo: res.data.image,
      }));

      Notification("Profile image updated successfully!", "success");
    } catch (error) {
      console.error("Error updating profile image:", error);
      Notification("Failed to update profile image", "error");
    }
  };


  useEffect(() => {
    fetchUsers();
  }, [showAadharEditModal, showBankEditModal]);

  const handleApiToggle = async () => {
    const newValue = !apiAccess;
    setApiAccess(newValue);
    const token = Cookies.get("session");
    try {
      await axios.post(`${REACT_APP_BACKEND_URL}/user/apiAccess`, {
        apiAccess: newValue,
      }, { headers: { Authorization: `Bearer ${token}` } });
      // console.log("API Access Updated:", newValue);
      Notification("API Access Updated", "success")
    } catch (error) {
      // console.error("Error updating API access:", error);
      Notification("Error updating API access", "error")
    }
  };

  const handleManualCodTrigger = async () => {
    if (triggeringCod) return;
    setTriggeringCod(true);
    try {
      const token = Cookies.get("session");
      const res = await axios.get(
        `${REACT_APP_BACKEND_URL}/cod/trigger-job`,
        {
          params: { job: "remittanceScheduleData" },
          headers: { Authorization: `Bearer ${token}` },
        }
      );
      if (res.data.success) {
        Notification("COD processed successfully!", "success");
      } else {
        Notification(res.data.error || "Failed to process COD", "error");
      }
    } catch (error) {
      console.error("Error manually triggering COD:", error);
      Notification(
        error.response?.data?.error || "Error manually triggering COD",
        "error"
      );
    } finally {
      setTriggeringCod(false);
      fetchUsers();
    }
  };

  const tabs = [];

  const renderTabContent = () => {
    if (activeTab === "My Profile") {
      return (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-2 sm:gap-2">
          {/* LEFT SIDE - Main Details (Takes more width) */}
          <div className="lg:col-span-8 space-y-2 sm:space-y-2">
            {/* Contact Details */}
            <div className="bg-white rounded-lg border border-gray-200 overflow-hidden shadow-sm">
              <div className="flex items-center justify-between px-4 sm:px-4 py-2 sm:py-2 bg-gray-50 border-b border-gray-200">
                <h3 className="text-[12px] sm:text-[14px] font-[600] text-gray-700 flex items-center gap-2">
                  <User size={16} className="text-gray-600" />
                  Contact Details
                </h3>


              </div>

              <div className="p-4 sm:p-4 grid grid-cols-1 sm:grid-cols-3 gap-2 sm:gap-4">
                {Object.entries(tabContent["Contact Details"] || {}).map(([label, value]) => {
                  // Determine verification state
                  const isEmail = label.toLowerCase().includes("email");
                  const isPhone = label.toLowerCase().includes("phone") || label.toLowerCase().includes("mobile");

                  const isVerified =
                    (isEmail && userData?.isEmailVerified) ||
                    (isPhone && userData?.isPhoneVerified);

                  return (
                    <div key={label} className="flex gap-2 items-center">
                      <p className="text-[10px] sm:text-[12px] font-[600] text-gray-500">{label}:</p>

                      <div className="flex items-center gap-1 text-[10px] sm:text-[12px] text-gray-700 font-[600] break-words">
                        <span>{value}</span>

                        {/* ✅ Show verified/unverified icons */}
                        {(isEmail || isPhone) && (
                          isVerified ? (
                            <CheckCircleIcon size={14} className="text-brand-primary" />
                          ) : (
                            <FiAlertCircle size={14} className="text-red-400" /> // unverified icon
                          )
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>


            {/* Address Details */}
            <div className="bg-white rounded-lg border border-gray-200 overflow-hidden shadow-sm">
              <div className="flex items-center justify-between px-4 sm:px-4 py-2 sm:py-2 bg-gray-50 border-b border-gray-200">
                <h3 className="text-[12px] sm:text-[14px] font-[600] text-gray-700 flex items-center gap-2">
                  <MapPin size={16} className="text-gray-600" /> Address Details
                </h3>

              </div>
              <div className="p-4 sm:p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 sm:gap-4">
                {Object.entries(tabContent["Address Details"] || {}).map(
                  ([label, value]) => {
                    const isAddressField = label.toLowerCase() === "address";
                    // Only truncate on desktop (md and above)
                    const shouldTruncate = isAddressField && value && value.length > 30;
                    const truncatedValue = shouldTruncate
                      ? value.substring(0, 30) + "..."
                      : value;

                    return (
                      <div key={label} className="flex gap-2 items-start">
                        <p className="text-[10px] sm:text-[12px] font-[600] text-gray-500 whitespace-nowrap">
                          {label}:
                        </p>
                        {shouldTruncate ? (
                          <>
                            {/* Mobile view - show full address */}
                            <p className="md:hidden text-[10px] sm:text-[12px] text-gray-700 font-[600] break-words flex-1">
                              {value}
                            </p>

                            {/* Desktop view - show truncated with tooltip */}
                            <div className="hidden md:flex items-center gap-1 relative flex-1">
                              <p className="text-[10px] sm:text-[12px] text-gray-700 font-[600]">
                                {truncatedValue}
                              </p>
                              <div
                                className="relative"
                                onMouseEnter={() => setHoveredAddress(label)}
                                onMouseLeave={() => setHoveredAddress(null)}
                              >
                                <Info size={14} className="text-gray-500 cursor-help flex-shrink-0" />
                                {hoveredAddress === label && (
                                  <div className="absolute z-50 bottom-full left-1/2 transform -translate-x-1/2 mb-1 px-3 py-2 bg-gray-800 text-white text-[10px] rounded-lg shadow-lg whitespace-normal w-64 break-words">
                                    {value}
                                    <div className="absolute top-full left-1/2 transform -translate-x-1/2 -mt-1">
                                      <div className="border-4 border-transparent border-t-gray-800"></div>
                                    </div>
                                  </div>
                                )}
                              </div>
                            </div>
                          </>
                        ) : (
                          <p className="text-[10px] sm:text-[12px] text-gray-700 font-[600] break-words flex-1">
                            {value}
                          </p>
                        )}
                      </div>

                    );
                  }
                )}
              </div>



            </div>

            {/* Bank Details */}
            <div className="bg-white rounded-lg border border-gray-200 overflow-hidden shadow-sm">
              <div className="flex items-center justify-between px-4 sm:px-4 py-2 sm:py-2 bg-gray-50 border-b border-gray-200">
                <h3 className="text-[12px] sm:text-[14px] font-[600] text-gray-700 flex items-center gap-2">
                  <CreditCard size={16} className="text-gray-600" /> Bank Details
                </h3>

              </div>
              <div className="p-4 sm:p-4 grid grid-cols-1 sm:grid-cols-3 gap-2 sm:gap-4">
                {Object.entries(tabContent["Bank Details"] || {}).map(
                  ([label, value]) => (
                    <div key={label} className="flex gap-2 items-center">
                      <p className="text-[10px] sm:text-[12px] font-[600] text-gray-500">
                        {label}:
                      </p>
                      <p className="text-[10px] sm:text-[12px] text-gray-700 font-[600] break-words">
                        {value}
                      </p>
                    </div>
                  )
                )}
              </div>
            </div>

            {/* Aadhar Details */}
            <div className="bg-white rounded-lg border border-gray-200 overflow-hidden shadow-sm">
              <div className="flex items-center justify-between px-4 sm:px-4 py-2 sm:py-2 bg-gray-50 border-b border-gray-200">
                <h3 className="text-[12px] sm:text-[14px] font-[600] text-gray-700 flex items-center gap-2">
                  <IdCard size={16} className="text-gray-600" /> Aadhar Details
                </h3>

              </div>
              <div className="p-4 sm:p-4 grid grid-cols-1 sm:grid-cols-2 gap-2 sm:gap-4">
                {Object.entries(tabContent["Aadhar Details"] || {}).map(
                  ([label, value]) => {
                    const isAddressField = label.toLowerCase() === "address";
                    const shouldTruncate = isAddressField && value && value.length > 30;
                    const truncatedValue = shouldTruncate
                      ? value.substring(0, 30) + "..."
                      : value;

                    return (
                      <div key={label} className="flex gap-2 items-start">
                        <p className="text-[10px] sm:text-[12px] font-[600] text-gray-500 whitespace-nowrap">
                          {label}:
                        </p>
                        {shouldTruncate ? (
                          <>
                            {/* Mobile view - show full address */}
                            <p className="md:hidden text-[10px] sm:text-[12px] text-gray-700 font-[600] break-words flex-1">
                              {value}
                            </p>

                            {/* Desktop view - show truncated with tooltip */}
                            <div className="hidden md:flex items-center gap-1 relative flex-1">
                              <p className="text-[10px] sm:text-[12px] text-gray-700 font-[600]">
                                {truncatedValue}
                              </p>
                              <div
                                className="relative"
                                onMouseEnter={() => setHoveredAadharAddress(label)}
                                onMouseLeave={() => setHoveredAadharAddress(null)}
                              >
                                <Info size={14} className="text-gray-500 cursor-help flex-shrink-0" />
                                {hoveredAadharAddress === label && (
                                  <div className="absolute z-50 bottom-full left-1/2 transform -translate-x-1/2 mb-1 px-3 py-2 bg-gray-800 text-white text-[10px] rounded-lg shadow-lg whitespace-normal w-64 break-words">
                                    {value}
                                    <div className="absolute top-full left-1/2 transform -translate-x-1/2 -mt-1">
                                      <div className="border-4 border-transparent border-t-gray-800"></div>
                                    </div>
                                  </div>
                                )}
                              </div>
                            </div>
                          </>
                        ) : (
                          <p className="text-[10px] sm:text-[12px] text-gray-700 font-[600] break-words flex-1">
                            {value}
                          </p>
                        )}
                      </div>
                    );
                  }
                )}
              </div>

            </div>

            {/* PAN Details */}
            <div className="bg-white rounded-lg border border-gray-200 overflow-hidden shadow-sm">
              <div className="flex items-center justify-between px-4 sm:px-4 py-2 sm:py-2 bg-gray-50 border-b border-gray-200">
                <h3 className="text-[12px] sm:text-[14px] font-[600] text-gray-700 flex items-center gap-2">
                  <FileText size={16} className="text-gray-600" /> PAN Details
                </h3>

              </div>
              <div className="p-4 sm:p-4 grid grid-cols-1 sm:grid-cols-2 gap-2 sm:gap-4">
                {Object.entries(tabContent["PAN Details"] || {}).map(
                  ([label, value]) => (
                    <div key={label} className="flex gap-2 items-center">
                      <p className="text-[10px] sm:text-[12px] font-[600] text-gray-500">
                        {label}:
                      </p>
                      <p className="text-[10px] sm:text-[12px] text-gray-700 font-[600] break-words">
                        {value}
                      </p>
                    </div>
                  )
                )}
              </div>
            </div>
          </div>

          {/* RIGHT SIDE - Account Info & API Details (Takes less width) */}
          <div className="lg:col-span-4 space-y-2 sm:space-y-2">
            {/* Account Information */}
            <div className="bg-white rounded-lg border border-gray-200 overflow-hidden shadow-sm sticky top-4">
              <div className="px-4 sm:px-4 py-2 sm:py-2 bg-gray-50 border-b border-gray-200">
                <h3 className="text-xs sm:text-sm font-[600] text-gray-700 flex items-center gap-2">
                  <Info size={16} className="text-gray-600" />
                  Account Information
                </h3>
              </div>

              <div className="p-4 sm:p-4 space-y-2 sm:space-y-2">
                {[
                  {
                    label: "User ID",
                    value: userData?.userId || "N/A",
                  },
                  {
                    label: "Last Login",
                    value: userData?.lastLogin
                      ? new Date(userData.lastLogin).toLocaleString("en-GB", {
                        day: "2-digit",
                        month: "short",
                        year: "numeric",
                        hour: "2-digit",
                        minute: "2-digit",
                        hour12: true,
                      })
                      : "N/A",
                  },
                  {
                    label: "Registration Date",
                    value: userData?.createdAt
                      ? new Date(userData.createdAt).toLocaleDateString("en-GB", {
                        day: "2-digit",
                        month: "short",
                        year: "numeric",
                      })
                      : "N/A",
                  },
                  {
                    label: "KYC Status",
                    value: (
                      <span
                        className={`inline-flex items-center gap-1.5 text-[10px] font-[600] ${userData?.kycStatus ? "text-brand-primary" : "text-yellow-700"
                          }`}
                      >
                        {userData?.kycStatus ? (
                          <>
                            <CheckCircleIcon size={12} />
                            Verified
                          </>
                        ) : (
                          <>
                            <Clock size={12} />
                            Pending
                          </>
                        )}
                      </span>
                    ),
                  },
                  {
                    label: "COD Cycle",
                    value: (
                      <div className="flex items-center gap-2">
                        <span>{userData?.codPlan || "Standard"}</span>

                      </div>
                    ),
                  },
                  {
                    label: "B2C Rate Card Plan Name",
                    value: admin ? (
                      <div className="flex items-center gap-2">
                        <span>{userData?.rateCard || "Basic Plan"}</span>
                      </div>
                    ) : (
                      userData?.rateCard || "Basic Plan"
                    ),
                  },
                  {
                    label: "B2B Rate Card Plan Name",
                    value: admin ? (
                      <div className="flex items-center gap-2">
                        <span>{userData?.b2bRateCard || "Basic Plan"}</span>
                      </div>
                    ) : (
                      userData?.b2bRateCard || "Basic Plan"
                    ),
                  },
                  {
                    label: "Referral Code",
                    value: userData?.referralCode || "N/A",
                  },
                ].map((item, index) => (
                  <div key={index} className="flex justify-between items-center">
                    <p className="text-[10px] sm:text-[12px] font-[600] text-gray-500">
                      {item.label}
                    </p>
                    <p className="text-[10px] sm:text-[12px] text-gray-700 font-[600] text-right">
                      {item.value}
                    </p>
                  </div>
                ))}

                {/* {admin && userData?.referralCommissionPercentage && ( */}
                <div className="flex justify-between items-center">
                  <p className="text-[10px] sm:text-[12px] font-[600] text-gray-500">
                    Referral Commission
                  </p>
                  <div className="flex items-center gap-2">
                    <a href="/dashboard/settings/referral" className="text-[10px] sm:text-[12px] text-brand-primary font-[600] hover:underline">
                      Slab plan - view in Invite Friends
                    </a>

                  </div>
                </div>
                {/* )} */}

                <div className="flex justify-between items-center">
                  <p className="text-[10px] sm:text-[12px] font-[600] text-gray-500">
                    Credit Limit
                  </p>
                  <div className="flex items-center gap-2">
                    <p className="text-[10px] sm:text-[12px] text-gray-700 font-[600]">
                      {userData?.creditLimit || 0}
                    </p>
                  </div>
                </div>

              </div>
            </div>
            {/* KAM Details */}
            <div className="bg-white rounded-lg border w-full border-gray-200 overflow-hidden shadow-sm">
              <div className="flex items-center justify-between px-4 py-2 bg-gray-50 border-b border-gray-200">
                <h3 className="text-[12px] sm:text-[14px] font-[600] text-gray-700 flex items-center gap-2">
                  <BadgeCheck size={16} className="text-gray-600" /> KAM Details
                </h3>
              </div>

              {/* ALIGN KEY LEFT & VALUE RIGHT */}
              <div className="p-4 space-y-3 w-full">
                {Object.entries(tabContent["KAM Details"] || {}).map(([label, value]) => (
                  <div
                    key={label}
                    className="flex justify-between gap-2"
                  >
                    {/* LEFT SIDE LABEL */}
                    <p className="text-[11px] sm:text-[12px] font-semibold text-gray-500">
                      {label}:
                    </p>

                    {/* RIGHT SIDE VALUE */}
                    <p className="text-[11px] sm:text-[12px] text-gray-700 font-semibold break-words">
                      {value}
                    </p>
                  </div>
                ))}
              </div>

            </div>


            {/* API Details */}
            <div className="bg-white rounded-lg border border-gray-200 overflow-hidden shadow-sm">
              <div className="px-4 sm:px-4 py-2 sm:py-2 bg-gray-50 border-b border-gray-200 flex items-center justify-between gap-2">
                <h3 className="text-[12px] sm:text-[14px] font-[600] text-gray-700 flex items-center gap-2">
                  <Settings size={16} className="text-gray-600" />API Details
                </h3>
                {/* B2C and B2B APIs are separate: each side shows only its own access, documents and collection */}
                <div className="flex rounded-lg border border-gray-300 overflow-hidden">
                  {["B2C", "B2B"].map((mode) => (
                    <button
                      key={mode}
                      type="button"
                      onClick={() => setApiMode(mode)}
                      className={`px-3 py-1 text-[10px] sm:text-[12px] font-[600] transition-colors ${apiMode === mode ? "bg-brand-primary text-white" : "bg-white text-gray-700 hover:bg-brand-secondary/10"}`}
                    >
                      {mode}
                    </button>
                  ))}
                </div>
              </div>

              {apiMode === "B2B" ? (
              <div className="p-4 sm:p-4 space-y-2">
                <div className="flex items-center justify-between text-[10px] sm:text-[12px] font-[600]">
                  <p>
                    B2B API Access
                    {b2bBlockedByAdmin && <span className="text-red-500 text-[9px] ml-1">(turned off by admin)</span>}
                  </p>
                  {/* the seller's own B2B switch — separate from the B2C API Access switch */}
                  <label className={`relative inline-flex items-center ${b2bAccess && !b2bBlockedByAdmin ? "cursor-pointer" : "cursor-not-allowed opacity-70"}`}>
                    <input
                      type="checkbox"
                      className="sr-only peer"
                      checked={b2bAccess ? !b2bBlockedByAdmin && b2bAccess.b2bApiAccess : false}
                      onChange={handleB2BAccessToggle}
                      disabled={!b2bAccess || b2bBlockedByAdmin}
                    />
                    <div className="w-9 h-5 bg-gray-300 peer-focus:outline-none rounded-full peer peer-checked:bg-brand-primary transition-all"></div>
                    <div className="absolute left-1 top-1 bg-white w-3 h-3 rounded-full transition-transform peer-checked:translate-x-4"></div>
                  </label>
                </div>

                {b2bAccessError && <p className="text-[10px] sm:text-[12px] text-red-500">{b2bAccessError}</p>}

                <div className="flex items-center justify-between gap-2 text-[10px] sm:text-[12px] font-[600]">
                  <p>B2B API Key</p>
                  <span className="flex items-center gap-2 min-w-0">
                    <span className={`truncate max-w-[200px] ${b2bAccess?.key?.exists ? "font-mono text-gray-600" : "text-gray-400"}`} title={b2bAccess?.key?.keyPreview || ""}>
                      {!b2bAccess ? "…" : b2bAccess.key.exists ? b2bAccess.key.keyPreview : "Not generated"}
                    </span>
                    {!id && (
                      <button
                        onClick={() => navigate("/dashboard/settings/webhook?tab=b2b")}
                        title="Manage key & webhooks"
                        className="hover:opacity-80 text-brand-primary transition-colors shrink-0"
                      >
                        <ExternalLink size={16} />
                      </button>
                    )}
                  </span>
                </div>

                {b2bAccess?.key?.exists && (
                  <div className="flex items-center justify-between text-[10px] sm:text-[12px] font-[600]">
                    <p>Key last used</p>
                    <span className="text-gray-500">{b2bAccess.key.lastUsedAt ? new Date(b2bAccess.key.lastUsedAt).toLocaleString("en-IN") : "Not used yet"}</span>
                  </div>
                )}

                <div className="flex items-center gap-2 text-[10px] sm:text-[12px] font-[600]">
                  <p>B2B API documentation <span className="text-gray-500 text-[9px]">(PDF)</span></p>
                  <button
                    onClick={() => downloadB2B("pdf")}
                    disabled={b2bDownload !== ""}
                    title="Download"
                    className="hover:opacity-80 text-brand-primary transition-colors disabled:opacity-50"
                  >
                    {b2bDownload === "pdf" ? <span className="inline-block w-4 h-4 border-2 border-brand-primary border-t-transparent rounded-full animate-spin" /> : <Download size={16} />}
                  </button>
                </div>

                <div className="flex items-center gap-2 text-[10px] sm:text-[12px] font-[600]">
                  <p>B2B Postman Collection</p>
                  <button
                    onClick={() => downloadB2B("postman")}
                    disabled={b2bDownload !== ""}
                    title="Download"
                    className="hover:opacity-80 text-brand-primary transition-colors disabled:opacity-50"
                  >
                    {b2bDownload === "postman" ? <span className="inline-block w-4 h-4 border-2 border-brand-primary border-t-transparent rounded-full animate-spin" /> : <Download size={16} />}
                  </button>
                </div>
              </div>
              ) : (
              <div className="p-4 sm:p-4 space-y-2">

                <div className="flex items-center gap-2 text-[10px] sm:text-[12px] font-[600]">
                  <p>Check latest version of API documentation</p>
                  <button
                    onClick={openB2CDocs}
                    className="hover:text-green-500 text-brand-primary transition-colors"
                  >
                    <ExternalLink size={16} />
                  </button>
                </div>

                <div className="flex items-center gap-2 text-[10px] sm:text-[12px] font-[600]">
                  <p>Download Postman Collection <span className="text-brand-primary text-[9px]">(Recommended)</span></p>
                  <button
                    onClick={downloadB2CPostman}
                    disabled={b2cPostmanBusy}
                    className="hover:text-green-500 text-brand-primary transition-colors disabled:opacity-50"
                  >
                    {b2cPostmanBusy ? <span className="inline-block w-4 h-4 border-2 border-brand-primary border-t-transparent rounded-full animate-spin" /> : <Download size={16} />}
                  </button>
                </div>

                <div className="flex items-center justify-between text-[10px] sm:text-[12px] font-[600]">
                  <p>API Access</p>

                  {/* Toggle Switch */}
                  <label className="relative inline-flex items-center cursor-pointer">
                    <input
                      type="checkbox"
                      className="sr-only peer"
                      checked={apiAccess}
                      onChange={handleApiToggle}
                    />
                    <div className="w-9 h-5 bg-gray-300 peer-focus:outline-none rounded-full peer peer-checked:bg-brand-primary transition-all"></div>
                    <div className="absolute left-1 top-1 bg-white w-3 h-3 rounded-full transition-transform peer-checked:translate-x-4"></div>
                  </label>
                </div>

              </div>
              )}
            </div>

          </div>
        </div>
      );
    }

    return (
      <div className="bg-white rounded-xl border border-gray-200 p-8 text-center">
        <p className="text-gray-500">Content for {activeTab} coming soon...</p>
      </div>
    );
  };

  return (
    <div className="min-h-screen bg-gray-50">
      {loading ? (
        <div className="flex items-center justify-center">
          <ThreeDotLoader />
        </div>
      ) : (
        <>
          {/* Header Banner with Gradient */}
          <div className="relative bg-gradient-to-br from-brand-primary/20 via-teal-50 to-green-100 h-24 sm:h-36">
            {/* Subtle overlay gradient */}
            <div className="absolute inset-0 bg-gradient-to-r from-brand-primary/15 via-cyan-200/25 to-purple-200/30"></div>

            {/* Decorative circles */}
            <div className="absolute top-10 left-20 w-32 h-32 bg-gradient-to-br from-brand-primary/40 to-cyan-300/40 rounded-full blur-2xl"></div>
            <div className="absolute bottom-10 right-32 w-40 h-40 bg-gradient-to-br from-green-300/40 to-purple-300/40 rounded-full blur-2xl"></div>
          </div>

          {/* Profile Section */}
          <div className="max-w-full mx-auto px-1 sm:px-2 lg:px-2 -mt-14 sm:-mt-24">
            <div className="bg-white rounded-2xl shadow-sm p-4 sm:p-4 lg:p-4 mb-2 sm:mb-2">
              <div className="flex flex-row sm:flex-row items-center sm:items-start gap-4 sm:gap-4">
                {/* Profile Image with Edit Icon */}
                <div className="relative group">
                  <div className="w-20 h-20 sm:w-24 sm:h-24 rounded-full bg-gradient-to-br from-green-400 to-green-500 flex items-center justify-center p-1">
                    <img
                      src={userData?.logo || avatar}
                      alt="Profile"
                      className="w-full h-full rounded-full object-cover bg-white"
                    />
                  </div>

                  {/* EDIT ICON visible by default */}
                  <label
                    htmlFor="profileUpload"
                    className="absolute bottom-1 right-1 bg-white shadow-md p-1 rounded-full cursor-pointer transition hover:scale-110"
                  >
                    <FiEdit size={15} className="text-gray-700" />
                  </label>

                  <input
                    type="file"
                    id="profileUpload"
                    accept="image/*"
                    className="hidden"
                    onChange={handleProfileImageUpload}
                  />
                </div>



                {/* Profile Info */}
                <div className="flex-1 w-full">
                  <div className="flex flex-row sm:flex-row items-center sm:items-start justify-between gap-4 sm:gap-6 mt-4 sm:mt-24">
                    <div className="flex flex-col sm:flex-row items-center gap-4 sm:gap-8">
                      <div className="flex items-center gap-2">
                        <div className="w-10 h-10 bg-gray-100 rounded-lg flex items-center justify-center">
                          <Wallet size={20} className="text-brand-primary" />
                        </div>
                        <div>
                          <p className="text-[10px] sm:text-[12px] font-[600] text-gray-700">
                            Available: ₹{userData?.walletAmount?.toFixed(2) || "0.00"}
                          </p>
                          <p className="text-[10px] text-gray-500">
                            Hold: ₹{userData?.holdAmount?.toFixed(2) || "0.00"}
                          </p>
                        </div>

                      </div>
                      {Number(userData?.userId) === 17333 && (
                        <button
                          onClick={handleManualCodTrigger}
                          disabled={triggeringCod}
                          className={`px-3 py-1.5 rounded-lg text-white font-[600] text-[11px] sm:text-[12px] transition-all ${triggeringCod
                              ? "bg-gray-400 cursor-not-allowed"
                              : "bg-brand-primary hover:bg-green-600 active:scale-95 shadow-sm"
                            }`}
                        >
                          {triggeringCod ? "Processing COD..." : "Process COD Manually"}
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Tab Content */}
            <div className="pb-6 sm:pb-6">{renderTabContent()}</div>
            {twoFactorEnabled && !id && <div className="pb-6"><TwoFactor /></div>}
          </div>
        </>
      )}


    </div>
  );
}
