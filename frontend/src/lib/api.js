import axios from "axios";

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL;
export const API_BASE = `${BACKEND_URL}/api`;

const api = axios.create({
  baseURL: API_BASE,
  withCredentials: true,
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem("access_token");
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

// Surface 402 (subscription) errors via a window event so the app can show a banner/redirect.
api.interceptors.response.use(
  (resp) => resp,
  (error) => {
    if (error?.response?.status === 402) {
      const detail = error.response.data?.detail;
      const code = (detail && typeof detail === "object" && detail.code) || "subscription_blocked";
      const message = (detail && typeof detail === "object" && detail.message) || (typeof detail === "string" ? detail : "Subscription blocked");
      window.dispatchEvent(new CustomEvent("subscription-blocked", { detail: { code, message } }));
    }
    return Promise.reject(error);
  }
);

export function formatApiErrorDetail(detail) {
  if (detail == null) return "Something went wrong. Please try again.";
  if (typeof detail === "string") return detail;
  if (Array.isArray(detail))
    return detail
      .map((e) => (e && typeof e.msg === "string" ? e.msg : JSON.stringify(e)))
      .filter(Boolean)
      .join(" ");
  if (detail && typeof detail.msg === "string") return detail.msg;
  return String(detail);
}

export default api;
