import { appConfirm } from "../../Common/AppDialog";
import React, { useEffect, useState } from "react";
import { ChevronRight, Edit2, Eye, EyeOff, BadgeCheck } from "lucide-react";
import avatar from "../../assets/avatar.png";
import { useParams, useNavigate } from "react-router-dom";
import axios from "axios";
import Cookies from "js-cookie";
import ThreeDotLoader from "../../Loader";

import BankDetailsEditModal from "./BankDetailsEditModal";
import AadharDetailsEditModal from "./AadharDetailsEditModal";
import PanDetailsEditModal from "./PanDetailsEditModal";
import GstDetailsEditModal from "./GstDetailsEditModal";
import SellerDetailsEditModal from "./SellerDetailsEditModal";
import { Notification } from "../../Notification";
import { TwoFactorAdminCard } from "../../component/All setting/TwoFactor";
import WebhookHistoryPushCard from "./WebhookHistoryPushCard";
import { useBranding } from "../../context/BrandingContext";
import UpdateRateCardPopup from "./UpdateRateCardPopup";
import EarlyCODModal from "../Billings/EarlyCodPopup";
import UpdateCreditLimitEditModal, { AccountTypeModal } from "./UpdateCreditLimitModal";
import { User, MapPin, ExternalLink, CheckCircleIcon, Clock, CreditCard, IdCard, FileText, Settings, Info, Wallet, Download } from "lucide-react";
import KamDetailsEditModal from "./KamDetailsEditModal";
import { UserPlanModal } from "../../component/All setting/Invite Friends/ReferralProgramModals";
import { FaEdit, FaTrash } from "react-icons/fa";
import { FiChevronDown, FiArrowLeft, FiSearch, FiEdit, FiAlertCircle } from "react-icons/fi";
import UploadRatecard from "../RateCard/UploadRatecard";
import UserServiceManagement from "./UserServiceManagement";
import B2BRateCardsView from "./B2BRateCardsView";
import Loader from "../../Loader";
import { money2 } from "../../utils/money";


// Change Password Modal
const ChangePasswordModal = ({
  isOpen,
  onClose,
  email,
  onSave,
}) => {
  const [newPassword, setNewPassword] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    if (isOpen) {
      document.body.style.overflow = "hidden";
    } else {
      document.body.style.overflow = "auto";
    }
    return () => {
      document.body.style.overflow = "auto";
    };
  }, [isOpen]);

  const handleSave = () => {
    if (newPassword.length < 8) {
      setError("Password must be at least 8 characters long");
      return;
    }
    onSave(newPassword);
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 animate-popup-in bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
      <div className="bg-white p-6 rounded-lg w-full max-w-md shadow-2xl">
        <h2 className="text-[14px] sm:text-[16px] font-[600] mb-4 text-gray-700">
          Change Password
        </h2>
        <p className="text-[12px] text-gray-500 mb-2">Change password for: {email}</p>
        <input
          type="password"
          value={newPassword}
          onChange={(e) => {
            setNewPassword(e.target.value);
            if (e.target.value.length >= 8) setError("");
          }}
          className={`w-full border ${error ? "border-red-500" : "border-gray-300"} rounded-lg px-3 py-2 text-[12px] sm:text-[14px] focus:outline-none focus:ring-2 focus:ring-brand-primary focus:border-transparent`}
          placeholder="Enter new 8-character password"
        />
        {error && <p className="text-red-500 text-[10px] mt-1">{error}</p>}
        <div className="flex justify-end gap-2 mt-4">
          <button
            onClick={onClose}
            className="px-3 py-2 rounded-lg border border-gray-300 text-gray-700 hover:bg-gray-50 text-[10px] sm:text-[12px] font-[600] transition-colors"
          >
            Cancel
          </button>
          <button
            onClick={handleSave}
            className="px-3 py-2 rounded-lg bg-brand-primary text-white hover:bg-opacity-90 text-[10px] sm:text-[12px] font-[600] transition-colors"
          >
            Update Password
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
  const [showContactEditModal, setShowContactEditModal] = useState(false);
  const [showReferralModal, setShowReferralModal] = useState(false);
  const [showCreditLimitModal, setShowCreditLimitModal] = useState(false);
  const [showAccountTypeModal, setShowAccountTypeModal] = useState(false);
  const [isEnabled, setIsEnabled] = useState(false);
  const [isKycVerified, setIsKycVerified] = useState(false);
  const [showPrivateKey, setShowPrivateKey] = useState(false);
  const [showRateCardModal, setShowRateCardModal] = useState(false);
  const [hoveredAddress, setHoveredAddress] = useState(null);
  const [hoveredAadharAddress, setHoveredAadharAddress] = useState(null);
  const [showEarlyCODModal, setShowEarlyCODModal] = useState(false);
  const [selectedUserId, setSelectedUserId] = useState(null);
  const [notificationSettings, setNotificationSettings] = useState(null);
  const [apiAccess, setApiAccess] = useState(false);
  // API Details: B2C and B2B shown separately. B2B = the admin's B2B switch for this seller (adminB2BApiAccess,
  // separate from the B2C API Access switch) + the seller's own B2B switch and key status (read-only here).
  const [apiMode, setApiMode] = useState("B2C");
  // Ratecard Management: B2C (weight slabs, add / assign / upload) or B2B (zone matrix + charges, assign plan)
  const [rateMode, setRateMode] = useState("B2C");
  const [b2bRatesReload, setB2bRatesReload] = useState(0);
  const [b2bAccess, setB2bAccess] = useState(null);
  const [b2bAccessError, setB2bAccessError] = useState("");
  useEffect(() => {
    if (apiMode !== "B2B" || !id) return undefined;
    let alive = true;
    setB2bAccessError("");
    setB2bAccess(null); // never show the previous seller's switch while this one loads
    axios
      .get(`${process.env.REACT_APP_BACKEND_URL}/b2b-api/access`, {
        headers: { Authorization: `Bearer ${Cookies.get("session")}` },
        params: { userId: id },
      })
      .then((res) => alive && setB2bAccess(res.data?.data || null))
      .catch((error) => {
        if (!alive) return;
        setB2bAccess(null);
        setB2bAccessError(error?.response?.data?.message || "Could not load B2B API access");
      });
    return () => {
      alive = false;
    };
  }, [apiMode, id]);
  const handleB2BAdminToggle = async () => {
    if (!b2bAccess) return;
    const next = !b2bAccess.adminB2BApiAccess;
    setB2bAccess({ ...b2bAccess, adminB2BApiAccess: next });
    try {
      const res = await axios.put(
        `${process.env.REACT_APP_BACKEND_URL}/b2b-api/access`,
        { userId: id, enabled: next },
        { headers: { Authorization: `Bearer ${Cookies.get("session")}` } }
      );
      if (res.data?.data) setB2bAccess((prev) => (prev ? { ...prev, ...res.data.data } : prev));
      Notification(next ? "B2B API access turned on" : "B2B API access turned off", "success");
    } catch (error) {
      setB2bAccess({ ...b2bAccess, adminB2BApiAccess: !next });
      Notification(error?.response?.data?.message || "Error updating B2B API access", "error");
    }
  };
  const [showKAMEditModal, setShowKAMEditModal] = useState(false);
  const [showChangePasswordModal, setShowChangePasswordModal] = useState(false);
  const [rateCardType, setRateCardType] = useState("");
  const [selectedService, setSelectedService] = useState(null);
  const [editedRates, setEditedRates] = useState({});
  const [rates, setRates] = useState([]);
  const [allPlans, setAllPlans] = useState([]);
  const [isUploadRatecardModalOpen, setIsUploadRatecardModalOpen] = useState(false);
  const [isAssignPopupOpen, setIsAssignPopupOpen] = useState(false);
  const [rateSearch, setRateSearch] = useState("");
  const [rateLoading, setRateLoading] = useState(false);
  const [currentRatePlan, setCurrentRatePlan] = useState("");
  const [isPlanDropdownOpen, setIsPlanDropdownOpen] = useState(false);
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
  const navigate = useNavigate();

  const fetchPlans = async () => {
    try {
      const response = await axios.get(`${REACT_APP_BACKEND_URL}/saveRate/getPlanNames`, {
        headers: { Authorization: `Bearer ${Cookies.get("session")}` }
      });
      setAllPlans(response.data.planNames || []);
    } catch (error) {
      console.error("Failed to fetch plan names", error);
    }
  };

  // The Ratecard Management table and its add / assign / upload / edit / delete actions are all B2C, so it always
  // shows the seller's B2C rate cards. (It used to follow rateCardType, which the B2B "edit plan" button also sets:
  // B2B cards have no weight slabs, the table crashed to a white page, and "Add Rate Card" would have sent those
  // B2B cards to the B2C plan assignment.) rateCardType now only tells the plan popup which kind to assign.
  const refreshRates = async () => {
    setRateLoading(true);
    try {
      const response = await axios.get(`${REACT_APP_BACKEND_URL}/saveRate/getRateCard`, {
        headers: { Authorization: `Bearer ${Cookies.get("session")}` },
        params: { userId: id }
      });
      setRates(response.data.rateCards || []);
    } catch (error) {
      console.error("Failed to fetch rate cards", error);
      setRates([]);
    } finally {
      setRateLoading(false);
    }
  };

  const handleDeleteRateCard = async (rateId) => {
    if (await appConfirm("Are you sure you want to delete this rate card?")) {
      try {
        await axios.delete(`${REACT_APP_BACKEND_URL}/saveRate/deleteRateCard/${rateId}`, {
          data: { userId: id },
          headers: { Authorization: `Bearer ${Cookies.get("session")}` }
        });
        Notification("Rate card deleted successfully", "success");
        refreshRates();
      } catch (error) {
        Notification("Failed to delete rate card", "error");
      }
    }
  };

  useEffect(() => {
    fetchPlans();
    refreshRates();
  }, [id]);

  useEffect(() => {
    if (userData?.rateCard) {
      setCurrentRatePlan(userData.rateCard);
      setRateCardType("B2C");
    } else if (userData?.b2bRateCard) {
      setCurrentRatePlan(userData.b2bRateCard);
      setRateCardType("B2B");
    }
  }, [userData]);

  const filteredUserRates = rates;

  const handleAutoCreateUserPlan = async () => {
    const sharedPlans = ["Basic Plan", "Silver", "Gold", "Platinum", "Bronze"];
    const currentPlan = String(userData?.rateCard || "");
    const uId = String(userData?.userId || "");
    const isShared = sharedPlans.includes(currentPlan) || (currentPlan !== "" && !currentPlan.includes(uId));

    if (!isShared) return userData?.rateCard;

    const desiredPlan = `${userData.fullname.replace(/\s+/g, '_')}_${userData.userId}`;
    try {
      const token = Cookies.get("session");
      // Skip createPlanName as it's only for the global collection

      const assignData = {
        userId: id,
        userName: userData.fullname,
        planName: desiredPlan,
        rateCards: rates.length > 0 ? rates : [], // Ensure we pass current rates if any
        allowEmpty: true, // a seller with no rate cards yet still gets their own (empty) plan to add cards to
      };
      await axios.put(`${REACT_APP_BACKEND_URL}/users/assignPlan`, assignData, { headers: { Authorization: `Bearer ${token}` } });

      Notification(`User-specific plan ${desiredPlan} is active!`, "success");
      fetchUsers(true);
      fetchPlans();
      setCurrentRatePlan(desiredPlan);
      return desiredPlan;
    } catch (error) {
      console.error("Plan assignment failed:", error);
      Notification("Failed to assign user-specific plan", "error");
      return null;
    }
  };



  const renderRateTable = () => (
    <div className="overflow-auto bg-white mt-2 max-h-[535px]">
      <table className="w-full text-center border-collapse">
        <thead className="sticky top-0 z-10 bg-brand-primary text-[10px] sm:text-[11px] text-white">
          <tr>
            <th className="px-2 py-2 font-bold">Provider</th>
            <th className="px-2 py-2 font-bold">Service</th>
            <th className="px-2 py-2 font-bold">Mode</th>
            <th className="px-2 py-2 font-bold">Weight</th>
            <th className="px-2 py-2 font-bold">Zone A</th>
            <th className="px-2 py-2 font-bold">Zone B</th>
            <th className="px-2 py-2 font-bold">Zone C</th>
            <th className="px-2 py-2 font-bold">Zone D</th>
            <th className="px-2 py-2 font-bold">Zone E</th>
            <th className="px-2 py-2 font-bold">COD</th>
            <th className="px-2 py-2 font-bold">Action</th>
          </tr>
        </thead>
        <tbody>
          {rateLoading ? (
            <tr><td colSpan="11" className="py-10"><Loader /></td></tr>
          ) : filteredUserRates.length > 0 ? (
            filteredUserRates.map((card, index) => (
              <React.Fragment key={index}>
                <tr className="border-b border-gray-50 text-[10px] sm:text-[11px] text-gray-700">
                  <td className="px-2 py-1.5" rowSpan={2}>{card.courierProviderName}</td>
                  <td className="px-2 py-1.5" rowSpan={2}>
                    {card.courierServiceName}
                    {card.isCustomRate && (
                      <span className="ml-1 text-[10px] bg-orange-100 text-orange-600 px-1.5 py-[1px] rounded-lg font-[600] whitespace-nowrap">custom</span>
                    )}
                  </td>
                  <td className="px-2 py-1.5" rowSpan={2}>{card.mode}</td>
                  <td className="px-2 py-1.5 text-gray-400">Basic: {card.weightPriceBasic?.[0]?.weight}gm</td>
                  <td className="px-2 py-1.5 font-medium">₹{money2(card.weightPriceBasic?.[0]?.zoneA)}</td>
                  <td className="px-2 py-1.5 font-medium">₹{money2(card.weightPriceBasic?.[0]?.zoneB)}</td>
                  <td className="px-2 py-1.5 font-medium">₹{money2(card.weightPriceBasic?.[0]?.zoneC)}</td>
                  <td className="px-2 py-1.5 font-medium">₹{money2(card.weightPriceBasic?.[0]?.zoneD)}</td>
                  <td className="px-2 py-1.5 font-medium">₹{money2(card.weightPriceBasic?.[0]?.zoneE)}</td>
                  <td className="px-2 py-1.5 font-medium" rowSpan={2}>₹{money2(card.codCharge)} / {card.codPercent}%</td>
                  <td className="px-2 py-1.5" rowSpan={2}>
                    <div className="flex justify-center gap-1.5">
                      <button onClick={() => navigate(`/dashboard/ratecard/update/${card._id}?userId=${id}`)} className="text-brand-primary"><FaEdit size={12} /></button>
                      <button onClick={() => handleDeleteRateCard(card._id)} className="text-red-500"><FaTrash size={12} /></button>
                    </div>
                  </td>
                </tr>
                <tr className="border-b border-gray-50 text-[10px] sm:text-[11px] text-gray-700">
                  <td className="px-2 py-1.5 text-gray-400">Addl: {card.weightPriceAdditional?.[0]?.weight}gm</td>
                  <td className="px-2 py-1.5">₹{money2(card.weightPriceAdditional?.[0]?.zoneA)}</td>
                  <td className="px-2 py-1.5">₹{money2(card.weightPriceAdditional?.[0]?.zoneB)}</td>
                  <td className="px-2 py-1.5">₹{money2(card.weightPriceAdditional?.[0]?.zoneC)}</td>
                  <td className="px-2 py-1.5">₹{money2(card.weightPriceAdditional?.[0]?.zoneD)}</td>
                  <td className="px-2 py-1.5">₹{money2(card.weightPriceAdditional?.[0]?.zoneE)}</td>
                </tr>
              </React.Fragment>
            ))
          ) : (
            <tr><td colSpan="11" className="py-10 text-gray-400">No rates found for this plan</td></tr>
          )}
        </tbody>
      </table>
    </div>
  );

  const fetchUsers = async (silent = false) => {
    try {
      if (!silent) setLoading(true);
      const token = Cookies.get("session");
      const response = await axios.get(
        `${REACT_APP_BACKEND_URL}/user/getUserById`,
        {
          headers: { Authorization: `Bearer ${token}` },
          params: { id },
        }
      );

      const user = response.data.userDetails;
      setUserData(user);
      setIsEnabled(user.isBlocked);
      setIsKycVerified(user.kycStatus);
      setApiAccess(user.adminApiAccess);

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

  useEffect(() => {
    fetchUsers();
  }, [showAadharEditModal, showBankEditModal, id]);

  // The referral commission plan this user is on (admin only)
  const [referralPlanName, setReferralPlanName] = useState("");
  useEffect(() => {
    if (!admin || !id) return;
    axios
      .get(`${REACT_APP_BACKEND_URL}/referral/plans/user/${id}`, { headers: { Authorization: `Bearer ${Cookies.get("session")}` } })
      .then((res) => setReferralPlanName(res.data?.plan?.name || ""))
      .catch(() => {});
  }, [admin, id]);

  const handleChangePassword = async (newPassword) => {
    try {
      const token = Cookies.get("session");
      await axios.post(
        `${REACT_APP_BACKEND_URL}/external/changePasswordAdmin`,
        { email: userData.email, newPassword },
        { headers: { Authorization: `Bearer ${token}` } }
      );

      Notification("Password updated successfully!", "success");
      setShowChangePasswordModal(false);
    } catch (error) {
      Notification(error.response?.data?.message || "Failed to update password.", "error");
      console.log("Error updating password:", error);
    }
  };



  const handleKycToggle = async () => {
    const newStatus = !isKycVerified;
    setIsKycVerified(newStatus);
    try {
      const token = Cookies.get("session");
      const response = await axios.post(
        `${REACT_APP_BACKEND_URL}/user/updateKycStatus`,
        { userId: id, kycStatus: newStatus },
        { headers: { Authorization: `Bearer ${token}` } }
      );

      Notification(
        response.data?.message ||
        `KYC has been ${newStatus ? "verified" : "marked as pending"} successfully.`,
        "success"
      );
      fetchUsers(true); // Refresh data to update other parts of UI
    } catch (error) {
      console.error("Error updating user KYC status:", error);
      Notification(
        error.response?.data?.message ||
        "Failed to update KYC status. Please try again.",
        "error"
      );
      setIsKycVerified(!newStatus);
    }
  };

  const handleToggle = async () => {
    const newStatus = !isEnabled;
    setIsEnabled(newStatus);
    try {
      const token = Cookies.get("session");
      const response = await axios.post(
        `${REACT_APP_BACKEND_URL}/user/updateBlockStatus`,
        { userId: id, isBlocked: newStatus },
        { headers: { Authorization: `Bearer ${token}` } }
      );

      Notification(
        response.data?.message ||
        `User has been ${newStatus ? "blocked" : "unblocked"} successfully.`,
        "success"
      );
    } catch (error) {
      console.error("Error updating user block status:", error);
      Notification(
        error.response?.data?.message ||
        "Failed to update user block status. Please try again.",
        "error"
      );
      setIsEnabled(!newStatus);
    }
  };

  const handleNotificationToggle = async (field, value) => {
    try {
      // ✅ Instantly reflect the toggle in UI
      setNotificationSettings((prev) => ({
        ...prev,
        [field]: value,
      }));

      // ✅ Send update to backend
      await axios.put(
        `${REACT_APP_BACKEND_URL}/notification/updateNotification`,
        { field, value, userId: id },
        {
          headers: {
            Authorization: `Bearer ${Cookies.get("session")}`,
          },
        }
      );

      const getChannelName = (f) => {
        if (f === "isAdminWhatsAppEnable") return "WhatsApp";
        if (f === "isAdminEmailEnable") return "Email";
        return "SMS";
      };

      Notification(
        `${getChannelName(field)} notification ${value ? "enabled" : "disabled"}.`,
        "success"
      );
    } catch (error) {
      console.error("Error updating notification setting:", error);
      Notification("Failed to update notification setting", "error");

      // ❌ Revert UI if API fails
      setNotificationSettings((prev) => ({
        ...prev,
        [field]: !value,
      }));
    }
  };
  useEffect(() => {
    const fetchNotificationSettings = async () => {
      try {
        const res = await axios.get(
          `${REACT_APP_BACKEND_URL}/notification/getNotification`,
          {
            headers: {
              Authorization: `Bearer ${Cookies.get("session")}`,
            },
            params: { userId: id }, // ✅ Pass userId here
          }
        );

        // console.log("Fetched notification data:", res.data);
        setNotificationSettings(res.data || {});
      } catch (error) {
        console.error("Error fetching notification settings:", error);
        Notification("Failed to load notification settings", "error");
      }
    };

    if (id) fetchNotificationSettings();
  }, [id]);

  // API call when toggle changes
  const handleApiToggle = async () => {
    const newValue = !apiAccess;
    setApiAccess(newValue);
    const token = Cookies.get("session");
    try {
      await axios.post(`${REACT_APP_BACKEND_URL}/user/apiAccess`, {
        userId: id,
        adminApiAccess: newValue,
      }, { headers: { Authorization: `Bearer ${token}` } });
      // console.log("API Access Updated:", newValue);
      Notification("API Access Updated", "success")
    } catch (error) {
      // console.error("Error updating API access:", error);
      Notification("Error updating API access", "error")
    }
  };


  const renderTabContent = () => {
    if (activeTab === "My Profile") {
      return (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-2 sm:gap-2">
          {/* LEFT SIDE - Main Details (Takes more width) */}
          <div className="lg:col-span-8 space-y-2 sm:space-y-2">
            {/* Contact Details */}
            <div className="bg-white rounded-lg border border-gray-200 overflow-hidden shadow-sm">
              <div className="flex items-center justify-between px-4 sm:px-4 py-1 sm:py-1 bg-gray-50 border-b border-gray-200">
                <h3 className="text-[12px] sm:text-[14px] font-[600] text-gray-700 flex items-center gap-2">
                  <User size={16} className="text-gray-600" />
                  Contact Details
                </h3>

                {!!admin && (
                  <button onClick={() => setShowContactEditModal(true)} title="Edit email and mobile" className="p-1.5 sm:p-2 hover:bg-gray-200 rounded-lg transition-colors">
                    <FiEdit size={14} className="text-gray-600 sm:w-4 sm:h-4" />
                  </button>
                )}
              </div>

              <div className="p-4 sm:p-4 grid grid-cols-1 sm:grid-cols-3 gap-2 sm:gap-4">
                {Object.entries(tabContent["Contact Details"] || {}).map(([label, value]) => {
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
                        {(isEmail || isPhone) && (
                          isVerified ? (
                            <CheckCircleIcon size={14} className="text-brand-primary" />
                          ) : (
                            <FiAlertCircle size={14} className="text-red-400" />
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
              <div className="flex items-center justify-between px-4 sm:px-4 py-1 sm:py-1 bg-gray-50 border-b border-gray-200">
                <h3 className="text-[12px] sm:text-[14px] font-[600] text-gray-700 flex items-center gap-2">
                  <MapPin size={16} className="text-gray-600" /> Address Details
                </h3>
                {!!admin && (
                  <button onClick={() => setShowGstEditModal(true)} title="Edit GST details" className="p-1.5 sm:p-2 hover:bg-gray-200 rounded-lg transition-colors">
                    <FiEdit size={14} className="text-gray-600 sm:w-4 sm:h-4" />
                  </button>
                )}
              </div>
              <div className="p-4 sm:p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 sm:gap-4">
                {Object.entries(tabContent["Address Details"] || {}).map(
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
                            <p className="md:hidden text-[10px] sm:text-[12px] text-gray-700 font-[600] break-words flex-1">
                              {value}
                            </p>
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
              <div className="flex items-center justify-between px-4 sm:px-4 py-1 sm:py-1 bg-gray-50 border-b border-gray-200">
                <h3 className="text-[12px] sm:text-[14px] font-[600] text-gray-700 flex items-center gap-2">
                  <CreditCard size={16} className="text-gray-600" /> Bank Details
                </h3>
                {admin && (
                  <button
                    onClick={() => setShowBankEditModal(true)}
                    className="p-1.5 sm:p-2 hover:bg-gray-200 rounded-lg transition-colors"
                  >
                    <FiEdit size={14} className="text-gray-600 sm:w-4 sm:h-4" />
                  </button>
                )}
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
              <div className="flex items-center justify-between px-4 sm:px-4 py-1 sm:py-1 bg-gray-50 border-b border-gray-200">
                <h3 className="text-[12px] sm:text-[14px] font-[600] text-gray-700 flex items-center gap-2">
                  <IdCard size={16} className="text-gray-600" /> Aadhar Details
                </h3>
                {admin && (
                  <button
                    onClick={() => setShowAadharEditModal(true)}
                    className="p-1.5 sm:p-2 hover:bg-gray-200 rounded-lg transition-colors"
                  >
                    <FiEdit size={14} className="text-gray-600 sm:w-4 sm:h-4" />
                  </button>
                )}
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
                            <p className="md:hidden text-[10px] sm:text-[12px] text-gray-700 font-[600] break-words flex-1">
                              {value}
                            </p>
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
              <div className="flex items-center justify-between px-4 sm:px-4 py-1 sm:py-1 bg-gray-50 border-b border-gray-200">
                <h3 className="text-[12px] sm:text-[14px] font-[600] text-gray-700 flex items-center gap-2">
                  <FileText size={16} className="text-gray-600" /> PAN Details
                </h3>
                {admin && (
                  <button
                    onClick={() => setShowPanEditModal(true)}
                    className="p-1.5 sm:p-2 hover:bg-gray-200 rounded-lg transition-colors"
                  >
                    <FiEdit size={14} className="text-gray-600 sm:w-4 sm:h-4" />
                  </button>
                )}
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
            {/* Ratecard Management */}
            <div className="bg-white rounded-lg border border-gray-200 overflow-hidden shadow-sm mt-2">
              <div className="flex flex-col sm:flex-row items-center justify-between px-4 py-2 bg-gray-50 border-b border-gray-200 gap-2">
                <h3 className="text-[12px] sm:text-[14px] font-[600] text-gray-700 flex items-center gap-2">
                  <CreditCard size={16} className="text-gray-600" />
                  Ratecard Management
                  {/* B2C and B2B rate cards are separate: each side shows and manages only its own */}
                  <span className="flex rounded-lg border border-gray-300 overflow-hidden ml-1">
                    {["B2C", "B2B"].map((mode) => (
                      <button
                        key={mode}
                        type="button"
                        onClick={() => setRateMode(mode)}
                        className={`px-2.5 py-0.5 text-[10px] sm:text-[11px] font-[600] transition-colors ${rateMode === mode ? "bg-brand-primary text-white" : "bg-white text-gray-700 hover:bg-brand-secondary/10"}`}
                      >
                        {mode}
                      </button>
                    ))}
                  </span>
                </h3>
                {rateMode === "B2B" ? (
                  <div className="flex flex-wrap justify-center gap-2">
                    <button
                      onClick={() => {
                        setRateCardType("B2B");
                        setShowRateCardModal(true);
                      }}
                      className="bg-brand-primary text-white px-3 py-1.5 rounded-lg text-[10px] font-bold hover:bg-green-600 transition-colors"
                    >
                      Assign B2B
                    </button>
                    <button
                      onClick={() => setB2bRatesReload((n) => n + 1)}
                      className="bg-white border border-gray-300 text-gray-700 px-3 py-1.5 rounded-lg text-[10px] font-bold hover:bg-brand-secondary/10 transition-colors"
                    >
                      Refresh
                    </button>
                  </div>
                ) : (
                <div className="flex flex-wrap justify-center gap-2">
                  <button
                    onClick={async () => {
                      let planToUse = userData?.rateCard;
                      try {
                        const sharedPlans = ["Basic Plan", "Silver", "Gold", "Platinum", "Bronze"];
                        const currentPlan = String(userData?.rateCard || "");
                        const uId = String(userData?.userId || "");
                        const isShared = sharedPlans.includes(currentPlan) || (currentPlan !== "" && !currentPlan.includes(uId));

                        if (userData?.rateCard && isShared) {
                          Notification("Preparing user-specific plan...", "info");
                          const newPlan = await handleAutoCreateUserPlan();
                          // If the seller's own plan could not be made, stop here: carrying on would add the
                          // new rate card to the shared plan (e.g. Bronze) that other sellers use too.
                          if (!newPlan) return;
                          planToUse = newPlan;
                        }
                      } catch (err) {
                        console.error("Plan auto-creation failed:", err);
                        return;
                      }
                      {
                        navigate(`/dashboard/ratecard/rateCardform?plan=${planToUse || ""}&userId=${id}`);
                      }
                    }}
                    className="bg-brand-primary text-white px-3 py-1.5 rounded-lg text-[10px] font-bold hover:bg-green-600 transition-colors"
                  >
                    Add Rate Card
                  </button>
                  <button
                    onClick={() => {
                      setRateCardType("B2C");
                      setShowRateCardModal(true);
                    }}
                    className="bg-brand-primary text-white px-3 py-1.5 rounded-lg text-[10px] font-bold hover:bg-green-600 transition-colors"
                  >
                    Assign
                  </button>
                  <button
                    onClick={() => {
                      const desiredPlan = `${userData.fullname.replace(/\s+/g, '_')}_${userData.userId}`;
                      setIsUploadRatecardModalOpen(true);
                    }}
                    className="bg-brand-primary text-white px-3 py-1.5 rounded-lg text-[10px] font-bold hover:bg-green-600 transition-colors"
                  >
                    Upload
                  </button>
                </div>
                )}
              </div>
              <div className="p-4 space-y-3">
                {rateMode === "B2B" ? <B2BRateCardsView userId={id} reloadKey={b2bRatesReload} /> : renderRateTable()}
              </div>
            </div>
          </div>

          {/* RIGHT SIDE - Account Info & API Details */}
          <div className="lg:col-span-4 space-y-2 sm:space-y-2">
            {/* Account Information */}
            <div className="bg-white rounded-lg border border-gray-200 overflow-hidden shadow-sm sticky top-4">
              <div className="px-4 sm:px-4 py-2.5 sm:py-2.5 bg-gray-50 border-b border-gray-200">
                <h3 className="text-[12px] sm:text-[14px] font-[600] text-gray-700 flex items-center gap-2">
                  <Info size={16} className="text-gray-600" />
                  Account Information
                </h3>
              </div>

              <div className="p-4 sm:p-4 space-y-2 sm:space-y-2">
                {[
                  { label: "User ID", value: userData?.userId || "N/A" },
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
                      <span className={`inline-flex items-center gap-1.5 text-[10px] font-[600] ${userData?.kycStatus ? "text-brand-primary" : "text-yellow-700"}`}>
                        {userData?.kycStatus ? (
                          <><CheckCircleIcon size={12} /> Verified</>
                        ) : (
                          <><Clock size={12} /> Pending</>
                        )}
                      </span>
                    ),
                  },
                  {
                    label: "COD Cycle",
                    value: (
                      <div className="flex items-center gap-2">
                        <span>{userData?.codPlan || "Standard"}</span>
                        {!!admin && (
                          <button
                            onClick={() => {
                              setSelectedUserId(userData?._id);
                              setShowEarlyCODModal(true);
                            }}
                            className="text-brand-primary hover:text-green-500"
                          >
                            <FiEdit size={12} />
                          </button>
                        )}
                      </div>
                    ),
                  },
                  {
                    label: "B2C Rate Card Plan Name",
                    value: admin ? (
                      <div className="flex items-center gap-2">
                        <span>{userData?.rateCard || "Basic Plan"}</span>
                        <button
                          onClick={() => { setShowRateCardModal(true); setRateCardType("B2C") }}
                          className="text-brand-primary hover:text-green-500"
                        >
                          <FiEdit size={12} />
                        </button>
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
                        <button
                          onClick={() => { setShowRateCardModal(true); setRateCardType("B2B") }}
                          className="text-brand-primary hover:text-green-500"
                        >
                          <FiEdit size={12} />
                        </button>
                      </div>
                    ) : (
                      userData?.b2bRateCard || "Basic Plan"
                    ),
                  },
                  { label: "Referral Code", value: userData?.referralCode || "N/A" },
                  {
                    label: "Change Password",
                    value: admin ? (
                      <button
                        onClick={() => setShowChangePasswordModal(true)}
                        className="text-brand-primary hover:text-green-500 flex items-center gap-1 font-[600]"
                      >
                        <Settings size={14} />
                        Change
                      </button>
                    ) : null,
                  },
                ].map((item, index) => (
                  <div key={index} className="flex justify-between items-center">
                    <p className="text-[10px] sm:text-[12px] font-[600] text-gray-500">{item.label}</p>
                    <p className="text-[10px] sm:text-[12px] text-gray-700 font-[600] text-right">{item.value}</p>
                  </div>
                ))}

                {!!admin && !!userData && (
                  <div className="flex justify-between items-center">
                    <p className="text-[10px] sm:text-[12px] font-[600] text-gray-500">Referral Commission Plan</p>
                    <div className="flex items-center gap-2">
                      <p className="text-[10px] sm:text-[12px] text-gray-700 font-[600]">{referralPlanName || "-"}</p>
                      <button onClick={() => setShowReferralModal(true)} className="text-brand-primary hover:text-green-500">
                        <FiEdit size={12} />
                      </button>
                    </div>
                  </div>
                )}

                {/* Prepaid (no credit limit) / postpaid (may get one): backend PUT /user/updateAccountType */}
                {/* only sent by the backend while Wallet Recovery is switched on */}
                {!!admin && !!userData?.accountType && (
                  <div className="flex justify-between items-center">
                    <p className="text-[10px] sm:text-[12px] font-[600] text-gray-500">Account Type</p>
                    <div className="flex items-center gap-2">
                      <p className="text-[10px] sm:text-[12px] text-gray-700 font-[600]">
                        {userData?.accountType === "postpaid" ? "Postpaid" : userData?.accountType === "prepaid" ? "Prepaid" : "-"}
                      </p>
                      {!!userData?.accountType && (
                        <button onClick={() => setShowAccountTypeModal(true)} className="text-brand-primary hover:text-green-500">
                          <FiEdit size={12} />
                        </button>
                      )}
                    </div>
                  </div>
                )}

                <div className="flex justify-between items-center">
                  <p className="text-[10px] sm:text-[12px] font-[600] text-gray-500">Credit Limit</p>
                  <div className="flex items-center gap-2">
                    <p className="text-[10px] sm:text-[12px] text-gray-700 font-[600]">
                      {userData?.creditLimit || 0}
                      {userData?.accountType === "prepaid" && <span className="font-normal text-gray-400"> (Prepaid: no credit limit)</span>}
                    </p>
                    {userData?.accountType !== "prepaid" && (
                      <button onClick={() => setShowCreditLimitModal(true)} className="text-brand-primary hover:text-green-500">
                        <FiEdit size={12} />
                      </button>
                    )}
                  </div>
                </div>

                <div className="flex justify-between items-center">
                  <p className="text-[10px] sm:text-[12px] font-[600] text-gray-500">WhatsApp Notification</p>
                  <label className="relative inline-flex items-center cursor-pointer">
                    <input
                      type="checkbox"
                      checked={!!notificationSettings?.isAdminWhatsAppEnable}
                      onChange={(e) => handleNotificationToggle("isAdminWhatsAppEnable", e.target.checked)}
                      className="sr-only peer"
                    />
                    <div className="w-9 h-5 bg-gray-300 peer-focus:outline-none rounded-full peer peer-checked:bg-brand-primary transition-all"></div>
                    <div className="absolute left-1 top-1 bg-white w-3 h-3 rounded-full transition-transform peer-checked:translate-x-4"></div>
                  </label>
                </div>

                <div className="flex justify-between items-center">
                  <p className="text-[10px] sm:text-[12px] font-[600] text-gray-500">SMS Notification</p>
                  <label className="relative inline-flex items-center cursor-pointer">
                    <input
                      type="checkbox"
                      checked={!!notificationSettings?.isAdminSMSEnable}
                      onChange={(e) => handleNotificationToggle("isAdminSMSEnable", e.target.checked)}
                      className="sr-only peer"
                    />
                    <div className="w-9 h-5 bg-gray-300 peer-focus:outline-none rounded-full peer peer-checked:bg-brand-primary transition-all"></div>
                    <div className="absolute left-1 top-1 bg-white w-3 h-3 rounded-full transition-transform peer-checked:translate-x-4"></div>
                  </label>
                </div>

                <div className="flex justify-between items-center">
                  <p className="text-[10px] sm:text-[12px] font-[600] text-gray-500">Email Notification</p>
                  <label className="relative inline-flex items-center cursor-pointer">
                    <input
                      type="checkbox"
                      checked={!!notificationSettings?.isAdminEmailEnable}
                      onChange={(e) => handleNotificationToggle("isAdminEmailEnable", e.target.checked)}
                      className="sr-only peer"
                    />
                    <div className="w-9 h-5 bg-gray-300 peer-focus:outline-none rounded-full peer peer-checked:bg-brand-primary transition-all"></div>
                    <div className="absolute left-1 top-1 bg-white w-3 h-3 rounded-full transition-transform peer-checked:translate-x-4"></div>
                  </label>
                </div>
              </div>
            </div>

            {/* KAM Details */}
            <div className="bg-white rounded-lg border w-full border-gray-200 overflow-hidden shadow-sm">
              <div className="flex items-center justify-between px-4 py-1 bg-gray-50 border-b border-gray-200">
                <h3 className="text-[12px] sm:text-[14px] font-[600] text-gray-700 flex items-center gap-2">
                  <BadgeCheck size={16} className="text-gray-600" /> KAM Details
                </h3>
                {!!admin && (
                  <button onClick={() => setShowKAMEditModal(true)} className="p-1.5 sm:p-2 hover:bg-gray-200 rounded-lg transition-colors">
                    <FiEdit size={14} className="text-gray-600 sm:w-4 sm:h-4" />
                  </button>
                )}
              </div>
              <div className="p-4 space-y-3 w-full">
                {Object.entries(tabContent["KAM Details"] || {}).map(([label, value]) => (
                  <div key={label} className="flex justify-between gap-2">
                    <p className="text-[11px] sm:text-[12px] font-semibold text-gray-500">{label}:</p>
                    <p className="text-[11px] sm:text-[12px] text-gray-700 font-semibold break-words">{value}</p>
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
                {/* B2C and B2B APIs are separate: each side shows only its own switch and status */}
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
                    {b2bAccess && !b2bAccess.b2bApiAccess && <span className="text-gray-400 text-[9px] ml-1">(seller has it off)</span>}
                  </p>
                  <label className={`relative inline-flex items-center ${b2bAccess ? "cursor-pointer" : "cursor-not-allowed opacity-70"}`}>
                    <input
                      type="checkbox"
                      className="sr-only peer"
                      checked={b2bAccess ? b2bAccess.adminB2BApiAccess : false}
                      onChange={handleB2BAdminToggle}
                      disabled={!b2bAccess}
                    />
                    <div className="w-9 h-5 bg-gray-300 peer-focus:outline-none rounded-full peer peer-checked:bg-brand-primary transition-all"></div>
                    <div className="absolute left-1 top-1 bg-white w-3 h-3 rounded-full transition-transform peer-checked:translate-x-4"></div>
                  </label>
                </div>
                {b2bAccessError && <p className="text-[10px] sm:text-[12px] text-red-500">{b2bAccessError}</p>}
                <div className="flex items-center justify-between gap-2 text-[10px] sm:text-[12px] font-[600]">
                  <p>B2B API Key</p>
                  <span className={`truncate max-w-[200px] ${b2bAccess?.key?.exists ? "font-mono text-gray-600" : "text-gray-400"}`} title={b2bAccess?.key?.keyPreview || ""}>
                    {!b2bAccess ? "…" : b2bAccess.key.exists ? b2bAccess.key.keyPreview : "Not generated"}
                  </span>
                </div>
                {b2bAccess?.key?.exists && (
                  <div className="flex items-center justify-between text-[10px] sm:text-[12px] font-[600]">
                    <p>Key last used</p>
                    <span className="text-gray-500">{b2bAccess.key.lastUsedAt ? new Date(b2bAccess.key.lastUsedAt).toLocaleString("en-IN") : "Not used yet"}</span>
                  </div>
                )}
              </div>
              ) : (
              <div className="p-4 sm:p-4 space-y-2">
                <div className="flex items-center gap-2 text-[10px] sm:text-[12px] font-[600]">
                  <p>Check latest version of API documentation</p>
                  <button
                    // this company's own B2C API documentation (Shipex-backend API/b2cApiDocs.js), not ShipexIndia's site
                    onClick={async () => {
                      const tab = window.open("", "_blank");
                      try {
                        const res = await axios.get(`${process.env.REACT_APP_BACKEND_URL}/b2c-api/docs`, { headers: { Authorization: `Bearer ${Cookies.get("session")}` } });
                        const url = URL.createObjectURL(new Blob([res.data?.data?.html || ""], { type: "text/html" }));
                        if (tab) tab.location.href = url; else window.open(url, "_blank");
                        setTimeout(() => URL.revokeObjectURL(url), 60000);
                      } catch {
                        if (tab) tab.close();
                        Notification("Could not open the API documentation", "error");
                      }
                    }}
                    className="hover:text-green-500 text-brand-primary transition-colors"
                  >
                    <ExternalLink size={16} />
                  </button>
                </div>
                <div className="flex items-center gap-2 text-[10px] sm:text-[12px] font-[600]">
                  <p>Download Postman Collection <span className="text-brand-primary text-[9px]">(Recommended)</span></p>
                  <button
                    // this company's own B2C collection (Shipex-backend API/b2cApiDocs.js), not ShipexIndia's public page
                    onClick={async () => {
                      try {
                        const res = await axios.get(`${process.env.REACT_APP_BACKEND_URL}/b2c-api/postman`, { headers: { Authorization: `Bearer ${Cookies.get("session")}` } });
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
                      }
                    }}
                    className="hover:text-green-500 text-brand-primary transition-colors"
                  >
                    <Download size={16} />
                  </button>
                </div>
                <div className="flex items-center justify-between text-[10px] sm:text-[12px] font-[600]">
                  <p>API Access</p>
                  <label className="relative inline-flex items-center cursor-pointer">
                    <input type="checkbox" className="sr-only peer" checked={apiAccess} onChange={handleApiToggle} />
                    <div className="w-9 h-5 bg-gray-300 peer-focus:outline-none rounded-full peer peer-checked:bg-brand-primary transition-all"></div>
                    <div className="absolute left-1 top-1 bg-white w-3 h-3 rounded-full transition-transform peer-checked:translate-x-4"></div>
                  </label>
                </div>
              </div>
              )}
            </div>
            {!!admin && (
              <UserServiceManagement
                userId={id}
                section="right"
                selectedService={selectedService}
                onServiceSelect={setSelectedService}
                editedRates={editedRates}
                onRateEdit={setEditedRates}
              />
            )}

          </div>
          {/* Mobile view only: section left moves to the end */}
          <div className="lg:hidden">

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
    <div className="bg-gray-50">
      {loading ? (
        <div className="flex items-center justify-center h-screen">
          <ThreeDotLoader />
        </div>
      ) : (
        <>
          {/* Header Banner with Gradient */}
          <div className="relative bg-gradient-to-br from-brand-primary/20 via-teal-50 to-green-100 h-24 sm:h-36">
            <div className="absolute inset-0 bg-gradient-to-r from-brand-primary/15 via-cyan-200/25 to-purple-200/30"></div>
            <div className="absolute top-10 left-20 w-32 h-32 bg-gradient-to-br from-brand-primary/40 to-cyan-300/40 rounded-full blur-2xl"></div>
            <div className="absolute bottom-10 right-32 w-40 h-40 bg-gradient-to-br from-green-300/40 to-purple-300/40 rounded-full blur-2xl"></div>
          </div>

          <div className="max-w-full mx-auto px-1 sm:px-2 lg:px-2 -mt-14 sm:-mt-24">
            <div className="bg-white rounded-2xl shadow-sm p-4 sm:p-4 lg:p-4 mb-2 sm:mb-2">
              <div className="flex flex-row sm:flex-row items-center sm:items-start gap-4 sm:gap-4">
                <div className="relative">
                  <div className="w-20 h-20 sm:w-24 sm:h-24 rounded-full bg-gradient-to-br from-green-400 to-green-500 flex items-center justify-center p-1">
                    <img
                      src={userData?.logo || avatar}
                      alt="Profile"
                      className="w-full h-full rounded-full object-cover bg-white"
                    />
                  </div>
                </div>

                <div className="flex-1 w-full">
                  <div className="flex flex-row sm:flex-row items-center sm:items-start justify-between gap-4 sm:gap-6 mt-12 sm:mt-24">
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
                    </div>

                    {!!admin && (
                      <div className="flex flex-col gap-2">
                        <div className="flex items-center gap-2">
                          <span className="text-[10px] sm:text-xs font-semibold text-gray-600 min-w-[85px]">
                            {isEnabled ? "User Blocked" : "User Active"}
                          </span>
                          <label className="relative inline-flex items-center cursor-pointer">
                            <input
                              type="checkbox"
                              checked={isEnabled}
                              onChange={handleToggle}
                              className="sr-only peer"
                            />
                            <div className="w-11 h-6 bg-gray-300 rounded-full peer peer-checked:bg-red-500 transition-colors"></div>
                            <div className="absolute left-1 top-1 bg-white w-4 h-4 rounded-full peer-checked:translate-x-5 transition-transform shadow-md"></div>
                          </label>
                        </div>

                        <div className="flex items-center gap-2">
                          <span className="text-[10px] sm:text-xs font-semibold text-gray-600 min-w-[85px]">
                            {isKycVerified ? "KYC Verified" : "KYC Pending"}
                          </span>
                          <label className="relative inline-flex items-center cursor-pointer">
                            <input
                              type="checkbox"
                              checked={isKycVerified}
                              onChange={handleKycToggle}
                              className="sr-only peer"
                            />
                            <div className="w-11 h-6 bg-gray-300 rounded-full peer peer-checked:bg-brand-primary transition-colors"></div>
                            <div className="absolute left-1 top-1 bg-white w-4 h-4 rounded-full peer-checked:translate-x-5 transition-transform shadow-md"></div>
                          </label>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </div>

            <div className="pb-2">{renderTabContent()}</div>
            {!!admin && twoFactorEnabled && id && <div className="pb-2"><TwoFactorAdminCard userId={id} /></div>}
            {!!admin && id && <div className="pb-2"><WebhookHistoryPushCard userId={id} /></div>}
          </div>
        </>
      )}

      {/* Modals */}
      <BankDetailsEditModal
        isOpen={showBankEditModal}
        onClose={() => setShowBankEditModal(false)}
      />
      <AadharDetailsEditModal
        isOpen={showAadharEditModal}
        onClose={() => setShowAadharEditModal(false)}
      />
      <PanDetailsEditModal
        isOpen={showPanEditModal}
        onClose={() => setShowPanEditModal(false)}
        onSaved={fetchUsers}
        initial={{ number: userData?.panDetails?.panNumber || "", name: userData?.panDetails?.nameOnPan || "" }}
      />
      <GstDetailsEditModal
        isOpen={showGstEditModal}
        onClose={() => setShowGstEditModal(false)}
        onSaved={fetchUsers}
        initial={{
          gstin: userData?.gstDetails?.gstNumber || "",
          businessName: userData?.gstDetails?.companyName || userData?.company || "",
          address: userData?.gstDetails?.companyAddress || "",
          city: userData?.gstDetails?.city || "",
          state: userData?.gstDetails?.state || "",
          pincode: userData?.gstDetails?.pincode ? String(userData.gstDetails.pincode) : "",
        }}
      />
      <SellerDetailsEditModal
        isOpen={showContactEditModal}
        onClose={() => setShowContactEditModal(false)}
        onSaved={fetchUsers}
        section="contact"
        title="Edit Email & Mobile"
        note="The seller signs in with these. Their old email is told about the change."
        initial={{ email: userData?.email || "", phoneNumber: userData?.phoneNumber || "" }}
        fields={[
          { key: "email", label: "Email" },
          { key: "phoneNumber", label: "Mobile Number", numeric: true, maxLength: 10 },
        ]}
      />
      {showReferralModal && (
        <UserPlanModal userId={id} onClose={() => setShowReferralModal(false)} onSaved={(name) => setReferralPlanName(name)} />
      )}
      <UpdateCreditLimitEditModal
        isOpen={showCreditLimitModal}
        onClose={() => setShowCreditLimitModal(false)}
        userId={id}
        currentValue={userData?.creditLimit}
        refreshUserData={fetchUsers}
      />
      {showAccountTypeModal && (
        <AccountTypeModal
          userId={id}
          current={userData?.accountType}
          creditLimit={userData?.creditLimit}
          onClose={() => setShowAccountTypeModal(false)}
          onSaved={() => fetchUsers(true)}
        />
      )}
      <KamDetailsEditModal
        isOpen={showKAMEditModal}
        onClose={() => setShowKAMEditModal(false)}
        userId={id}
      />

      {!!showChangePasswordModal && (
        <ChangePasswordModal
          isOpen={showChangePasswordModal}
          onClose={() => setShowChangePasswordModal(false)}
          email={userData?.email}
          onSave={handleChangePassword}
        />
      )}

      <EarlyCODModal
        isOpen={showEarlyCODModal}
        onClose={() => setShowEarlyCODModal(false)}
        userId={selectedUserId}
        isAdmin={admin}
      />

      {showRateCardModal && (
        <UpdateRateCardPopup
          id={id}
          userName={userData?.fullname}
          selectedRateCardValue={userData?.rateCard}
          isOpen={showRateCardModal}
          onClose={() => {
            setShowRateCardModal(false);
          }}
          onSubmit={() => {
            setShowRateCardModal(false);
            fetchUsers();
            setB2bRatesReload((n) => n + 1); // a new B2B plan: show its rates
          }}
          rateCardType={rateCardType}
        />
      )}

      <UploadRatecard
        isOpen={isUploadRatecardModalOpen}
        onClose={() => setIsUploadRatecardModalOpen(false)}
        setRefresh={refreshRates}
        defaultPlanName={`${userData?.fullname?.replace(/\s+/g, '_')}_${userData?.userId}`}
        replaceExisting={true}
        hidePlan={true}
        userId={id}
      />
    </div>
  );
}
