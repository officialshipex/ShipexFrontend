import { appConfirm } from "../../Common/AppDialog";
import { useCallback, useEffect, useState } from "react";
import axios from "axios";
import Cookies from "js-cookie";
import { CalendarOff, Plus, Trash2, X } from "lucide-react";

// COD → Bank holidays (admin). On a bank holiday no COD remittance is generated; what is due goes out on the seller's
// next remittance day. Sundays, 2nd/4th Saturdays and 26 Jan / 15 Aug / 2 Oct / 25 Dec are built in; festival
// holidays are added here. Backend: /cod/bank-holidays (COD/bankHolidays.js), kept per company. Brand colours: brand-*.

const fmt = (d) =>
  new Date(`${d}T00:00:00Z`).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

const BankHolidaysModal = ({ onClose }) => {
  const REACT_APP_BACKEND_URL = process.env.REACT_APP_BACKEND_URL;
  const headers = { authorization: `Bearer ${Cookies.get("session")}` };
  const thisYear = new Date().getFullYear();
  const [year, setYear] = useState(thisYear);
  const [list, setList] = useState([]);
  const [rules, setRules] = useState([]);
  const [today, setToday] = useState(null);
  const [loading, setLoading] = useState(true);
  const [date, setDate] = useState("");
  const [name, setName] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const load = useCallback(async (y) => {
    setLoading(true);
    setError("");
    try {
      const res = await axios.get(`${REACT_APP_BACKEND_URL}/cod/bank-holidays`, { params: { year: y }, headers: { authorization: `Bearer ${Cookies.get("session")}` } });
      setList(res.data?.holidays || []);
      setRules(res.data?.rules || []);
      setToday(res.data?.today || null);
    } catch (e) {
      setError(e?.response?.data?.message || "Could not load bank holidays.");
    } finally {
      setLoading(false);
    }
  }, [REACT_APP_BACKEND_URL]);

  useEffect(() => { load(year); }, [year, load]);

  const add = async () => {
    if (!date || name.trim().length < 2 || saving) return;
    setSaving(true);
    setError("");
    try {
      await axios.post(`${REACT_APP_BACKEND_URL}/cod/bank-holidays`, { date, name: name.trim() }, { headers });
      setDate("");
      setName("");
      const y = Number(date.slice(0, 4));
      if (y !== year) setYear(y); else await load(year);
    } catch (e) {
      setError(e?.response?.data?.message || "Could not save the holiday.");
    } finally {
      setSaving(false);
    }
  };

  const remove = async (h) => {
    if (!h._id || !await appConfirm(`Remove ${h.name} (${fmt(h.date)})? COD will be remitted on that day if it is a remittance day.`)) return;
    try {
      await axios.delete(`${REACT_APP_BACKEND_URL}/cod/bank-holidays/${h._id}`, { headers });
      await load(year);
    } catch (e) {
      setError(e?.response?.data?.message || "Could not remove the holiday.");
    }
  };

  return (
    <div className="fixed inset-0 z-[1000] flex items-end sm:items-center justify-center bg-black/40 backdrop-blur-sm" onClick={onClose}>
      <div className="bg-white w-full sm:w-[520px] rounded-t-2xl sm:rounded-lg shadow-lg max-h-[90vh] flex flex-col overflow-hidden" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-start justify-between gap-3 px-5 py-4 border-b border-gray-100">
          <div>
            <h3 className="text-[14px] sm:text-[16px] font-bold text-gray-700 flex items-center gap-2"><CalendarOff className="w-4 h-4 text-brand-primary" />Bank Holidays</h3>
            <p className="text-[11px] sm:text-[12px] text-gray-500 mt-0.5">No COD remittance is generated on these days; it goes out on the next remittance day.</p>
          </div>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-700"><X className="w-4 h-4" /></button>
        </div>

        <div className="px-5 py-4 overflow-y-auto flex flex-col gap-3">
          {today?.holiday && (
            <div className="rounded-lg bg-amber-50 border border-amber-200 px-3 py-2 text-[11px] sm:text-[12px] text-amber-800">Today is a bank holiday ({today.name}): no remittance is generated today.</div>
          )}

          <div className="rounded-lg border border-gray-200 p-3">
            <div className="text-[10px] sm:text-[11px] font-bold uppercase tracking-wider text-gray-500 mb-2">Add a holiday</div>
            <div className="flex flex-col sm:flex-row gap-2">
              <input type="date" value={date} onChange={(e) => setDate(e.target.value)} className="h-9 px-3 rounded-lg border border-gray-200 text-[12px] sm:text-[13px] focus:outline-none focus:border-brand-primary" />
              <input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Diwali" maxLength={80}
                onKeyDown={(e) => { if (e.key === "Enter") add(); }}
                className="flex-1 h-9 px-3 rounded-lg border border-gray-200 text-[12px] sm:text-[13px] focus:outline-none focus:border-brand-primary" />
              <button onClick={add} disabled={!date || name.trim().length < 2 || saving}
                className="h-9 px-3 rounded-lg bg-brand-primary text-white text-[12px] font-bold flex items-center justify-center gap-1 disabled:opacity-50">
                <Plus className="w-3.5 h-3.5" />{saving ? "Saving…" : "Add"}
              </button>
            </div>
          </div>

          <div className="flex items-center justify-between">
            <div className="text-[10px] sm:text-[11px] font-bold uppercase tracking-wider text-gray-500">Holidays in</div>
            <select value={year} onChange={(e) => setYear(Number(e.target.value))} className="h-8 px-2 rounded-lg border border-gray-200 text-[12px]">
              {[thisYear - 1, thisYear, thisYear + 1].map((y) => <option key={y} value={y}>{y}</option>)}
            </select>
          </div>
          {rules.length > 0 && <p className="text-[11px] text-gray-500">Always: {rules.join(" · ")}.</p>}
          {error && <p className="text-[11px] sm:text-[12px] text-red-600">{error}</p>}
          {loading ? (
            <p className="py-6 text-center text-[12px] text-gray-400">Loading…</p>
          ) : (
            <div className="rounded-lg border border-gray-200 divide-y divide-gray-100">
              {list.length === 0 && <p className="px-3 py-4 text-[12px] text-gray-400 text-center">No holidays added for {year}.</p>}
              {list.map((h) => (
                <div key={h.date} className="px-3 py-2 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-[12px] sm:text-[13px] font-semibold text-gray-700 truncate">{h.name}</div>
                    <div className="text-[11px] text-gray-500">{fmt(h.date)}</div>
                  </div>
                  {h.builtIn
                    ? <span className="text-[10px] px-2 py-0.5 rounded-full bg-gray-100 text-gray-500 shrink-0">Built in</span>
                    : <button onClick={() => remove(h)} title="Remove" className="p-1.5 rounded-lg text-gray-400 hover:text-red-600 hover:bg-red-50 shrink-0"><Trash2 className="w-3.5 h-3.5" /></button>}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default BankHolidaysModal;
