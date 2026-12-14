// Under the AWB of a discrepancy that was not in the courier's file but charged for the same catalogue product
// (backend WeightDispreancy/sameProductDiscrepancy.js). Sellers get only the marker (the backend strips
// sameProductRef for them) and see a short neutral line; admins get the courier counts and reference AWBs.
const SameProductNote = ({ order }) => {
  if (order?.basis !== "sameProduct") return null;
  const ref = order.sameProductRef;
  if (!ref) {
    return <p className="mt-0.5 text-[10px] leading-snug text-gray-500">Weight based on your product's measured weight</p>;
  }
  const awbs = (ref.referenceAwbs || []).slice(0, 3).join(", ");
  return (
    <p className="mt-0.5 max-w-[260px] whitespace-normal text-[10px] leading-snug text-amber-700">
      <span className="font-[600]">Same product</span> ({ref.products}): courier measured {ref.measuredWeight ?? "-"} kg on{" "}
      {ref.courierDisputedCount ?? "-"} shipment(s){awbs ? `, e.g. AWB ${awbs}` : ""}
    </p>
  );
};

export default SameProductNote;
