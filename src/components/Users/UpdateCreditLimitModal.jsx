import React, { useState } from "react";
import axios from "axios";
import Cookies from "js-cookie";
import { Notification } from "../../Notification";

const UpdateCreditLimitEditModal = ({
  isOpen,
  onClose,
  userId,
  currentValue,
  refreshUserData,   // 🔥 Tell parent to refresh UI
}) => {
  const [newValue, setNewValue] = useState(currentValue || "");

  const REACT_APP_BACKEND_URL = process.env.REACT_APP_BACKEND_URL;

  const handleSave = async () => {
    try {
      const token = Cookies.get("session");

      await axios.put(
        `${REACT_APP_BACKEND_URL}/user/updateCreditLimit`,
        {
          userId,
          creditLimit: newValue,
        },
        {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        }
      );

      Notification("Credit limit updated successfully!", "success");

      refreshUserData();  // 🔥 Refresh data in parent
      onClose();          // 🔥 Close the modal
    } catch (error) {
      console.error("Error updating credit limit:", error);
      // e.g. a prepaid seller: the server says why
      Notification(error?.response?.data?.message || "Failed to update credit limit", "error");
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed animate-popup-in inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
      <div className="bg-white p-4 rounded-lg w-full max-w-md shadow-2xl">
        <h2 className="text-[12px] sm:text-[14px] font-[600] mb-4 text-gray-700">
          Update Credit Limit
        </h2>

        <input
          type="number"
          value={newValue}
          onChange={(e) => setNewValue(e.target.value)}
          className="w-full border border-gray-300 rounded-lg px-3 py-2 text-[12px] sm:text-[14px] focus:outline-none focus:ring-2 focus:ring-brand-primary"
          placeholder="Enter credit limit amount"
        />

        <div className="flex justify-end gap-3 mt-4">
          <button
            onClick={onClose}
            className="px-3 py-2 rounded-lg border border-gray-300 text-gray-700 hover:bg-gray-50 text-[10px] font-[600] sm:text-[12px]"
          >
            Cancel
          </button>

          <button
            onClick={handleSave}
            className="px-3 py-2 rounded-lg bg-brand-primary text-white hover:bg-green-500 text-[10px] font-[600] sm:text-[12px]"
          >
            Save
          </button>
        </div>
      </div>
    </div>
  );
};

// Prepaid (no credit limit: it is removed from the seller's wallet) or postpaid (a credit limit can be given).
// Backend PUT /user/updateAccountType; the seller's Wallet Recovery dues follow the type.
export const AccountTypeModal = ({ userId, current, creditLimit, onClose, onSaved }) => {
  const [value, setValue] = useState(current === "postpaid" ? "postpaid" : "prepaid");
  const [saving, setSaving] = useState(false);
  const limit = Number(creditLimit) || 0;

  const save = async () => {
    setSaving(true);
    try {
      const res = await axios.put(`${process.env.REACT_APP_BACKEND_URL}/user/updateAccountType`, { userId, accountType: value }, {
        headers: { Authorization: `Bearer ${Cookies.get("session")}` },
      });
      Notification(res.data?.message || "Account type updated", "success");
      onSaved();
      onClose();
    } catch (error) {
      Notification(error?.response?.data?.message || "Failed to update the account type", "error");
    } finally {
      setSaving(false);
    }
  };

  const option = (key, title, desc) => (
    <label className={`flex gap-2 p-2.5 rounded-lg border cursor-pointer ${value === key ? "border-brand-primary bg-green-50" : "border-gray-200"}`}>
      <input type="radio" name="accountType" checked={value === key} onChange={() => setValue(key)} className="mt-0.5" />
      <div>
        <div className="text-[12px] sm:text-[13px] font-[600] text-gray-800">{title}</div>
        <div className="text-[10px] sm:text-[11px] text-gray-500">{desc}</div>
      </div>
    </label>
  );

  return (
    <div className="fixed animate-popup-in inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4" onClick={onClose}>
      <div className="bg-white p-4 rounded-lg w-full max-w-md shadow-2xl" onClick={(e) => e.stopPropagation()}>
        <h2 className="text-[12px] sm:text-[14px] font-[600] mb-3 text-gray-700">Account Type</h2>
        <div className="flex flex-col gap-2">
          {option("prepaid", "Prepaid", "Pays before shipping. No credit limit. If the wallet goes negative, the whole negative balance is due.")}
          {option("postpaid", "Postpaid", "Can be given a credit limit. Only what goes beyond the credit limit is due.")}
          {value === "prepaid" && current === "postpaid" && limit > 0 && (
            <div className="text-[10px] sm:text-[11px] rounded-lg bg-amber-50 border border-amber-200 text-amber-800 px-2.5 py-1.5">
              The seller's credit limit of ₹{limit.toFixed(2)} will be removed.
            </div>
          )}
        </div>
        <div className="flex justify-end gap-3 mt-4">
          <button onClick={onClose} className="px-3 py-2 rounded-lg border border-gray-300 text-gray-700 hover:bg-gray-50 text-[10px] font-[600] sm:text-[12px]">
            Cancel
          </button>
          <button
            onClick={save}
            disabled={saving || value === current}
            className="px-3 py-2 rounded-lg bg-brand-primary text-white hover:bg-green-500 text-[10px] font-[600] sm:text-[12px] disabled:opacity-50"
          >
            {saving ? "Saving…" : "Save"}
          </button>
        </div>
      </div>
    </div>
  );
};

export default UpdateCreditLimitEditModal;
