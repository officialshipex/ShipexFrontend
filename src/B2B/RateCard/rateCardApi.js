import axios from "axios";

// Uses the shared axios object (its interceptors are set up once in
// axiosInterceptor.js) instead of its own axios.create() instance -- a
// separate instance never picks up that global interceptor, so it was
// silently missing the Authorization token's matching tenant header
// (x-tenant-key, used for local multi-company testing) and the per-company
// API domain rewrite, causing 401s whenever a non-default tenant was active.
const API = process.env.REACT_APP_BACKEND_URL;
const BASE = `${API}/b2b/ratecard`;

export const getMeta = () => axios.get(`${BASE}/getMeta`);
// the B2B plan every newly registered seller gets (none marked = LITE); same as the B2C "Set as default"
export const getB2BPlanNames = () => axios.get(`${API}/b2b/saveRate/getPlanNames`);
export const setB2BDefaultPlan = (planName) => axios.post(`${API}/b2b/saveRate/setDefaultPlan`, { planName });
export const getRateCard = (courierId, planId) =>
  axios.get(`${BASE}/getRateCard/?courierId=${courierId}&planId=${planId}`);
export const createRateCard = (data) => axios.post(`${BASE}/createRateCard`, data);
export const updateRateCard = (id, data) => axios.put(`${BASE}/updateRateCard/${id}`, data);
export const deleteRateCard = (id) => axios.delete(`${BASE}/deleteRateCard/${id}`);
// Excel upload of the zone prices only (overhead charges are not changed by it)
// courierId: one courier (account) -> its services with its own zone matrix; omitted = every courier
export const downloadRateTemplate = (planId, courierId) =>
  axios.get(`${BASE}/uploadTemplate`, {
    params: { ...(planId ? { planId } : {}), ...(courierId ? { courierId } : {}) },
    responseType: "blob",
  });
// Overhead charges (Excel) per courier provider + plan: saved on every card of the provider's services in the plan,
// and kept for the provider's services added later
export const downloadOverheadTemplate = (provider, planId) =>
  axios.get(`${BASE}/overheadTemplate`, { params: { provider, planId }, responseType: "blob" });
// dryRun: check only, nothing saved -> { preview, provider, planName, cards[], noCard[] } for the confirm popup
export const uploadOverheadFile = (file, provider, planId, dryRun = false) => {
  const form = new FormData();
  form.append("file", file);
  form.append("provider", provider);
  form.append("planId", planId);
  if (dryRun) form.append("dryRun", "1");
  return axios.post(`${BASE}/uploadOverheads`, form, { headers: { "Content-Type": "multipart/form-data" } });
};
// what a card's overhead charges can be copied from: { preset (the provider's uploaded charges) | null, cards[] }
export const getOverheadSources = (planId, courierId) => axios.get(`${BASE}/overheadSources`, { params: { planId, courierId } });
export const uploadRateFile = (file) => {
  const form = new FormData();
  form.append("file", file);
  return axios.post(`${BASE}/uploadRates`, form, { headers: { "Content-Type": "multipart/form-data" } });
};
