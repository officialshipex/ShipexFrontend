import React from "react";
import { DISPUTE_PHOTOS } from "../../../../Common/weightDispute";

// The seller's dispute: remark + the 4 labelled photos (older disputes have a single image).
const DetailsModal = ({ isOpen, onClose, data }) => {
  if (!isOpen) return null;
  const images = data?.images || {};
  const labelled = DISPUTE_PHOTOS.filter((p) => images[p.field]);

  return (
    <div className="fixed inset-0 flex animate-popup-in items-center z-[50] justify-center bg-black bg-opacity-50 p-4">
      <div className="bg-white p-4 sm:p-6 rounded-lg shadow-lg w-11/12 sm:w-2/3 md:w-1/2 max-h-[85vh] overflow-y-auto">
        <h2 className="text-[14px] font-[600] text-gray-700 mb-4 text-center">Discrepancy Details</h2>
        {data?.text && <p className="text-gray-700 text-[12px] mb-3 whitespace-pre-wrap">{data.text}</p>}
        {labelled.length > 0 ? (
          <div className="grid grid-cols-2 gap-2">
            {labelled.map((p) => (
              <a key={p.field} href={images[p.field]} target="_blank" rel="noreferrer" className="block rounded-lg border border-gray-200 overflow-hidden hover:border-brand-primary">
                <img src={images[p.field]} alt={p.label} className="w-full aspect-[4/3] object-cover bg-gray-50" />
                <div className="px-2 py-1 text-[10px] sm:text-[11px] font-semibold text-gray-600">{p.label}</div>
              </a>
            ))}
          </div>
        ) : data?.imageUrl ? (
          <a href={data.imageUrl} target="_blank" rel="noreferrer">
            <img src={data.imageUrl} alt="Discrepancy" className="w-full h-auto mb-3 rounded-lg" />
          </a>
        ) : null}
        {!data?.text && !data?.imageUrl && labelled.length === 0 && <p className="text-gray-400 text-[12px] text-center">No details available.</p>}
        <div className="flex justify-center">
          <button
            className="mt-4 bg-brand-primary text-[12px] font-[600] hover:bg-opacity-90 transition-all text-white px-3 py-2 rounded-lg w-full sm:w-auto"
            onClick={onClose}
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};

export default DetailsModal;
