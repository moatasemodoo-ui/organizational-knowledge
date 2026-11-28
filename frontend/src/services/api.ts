import axios from "axios";

/**
 * The API client. The base URL comes from VITE_API_URL when the team
 * sets it, otherwise the local Laravel server. The Sanctum token lives
 * in localStorage (key below) and is attached to every request.
 */
export const TOKEN_KEY = "okp_token";

export const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL ?? "http://localhost:8000/api",
  headers: { Accept: "application/json", "Content-Type": "application/json" },
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem(TOKEN_KEY);
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  const locale = localStorage.getItem("locale");
  if (locale === "en" || locale === "ar") {
    config.headers["X-Locale"] = locale;
  }
  return config;
});

api.interceptors.response.use(
  (response) => response,
  (error) => {
    const status = (error as { response?: { status?: number } })?.response?.status;
    const url = (error as { config?: { url?: string } })?.config?.url ?? "";
    if (status === 401 && !url.includes("/auth/login")) {
      storeToken(null);
      if (typeof window !== "undefined") {
        window.dispatchEvent(new CustomEvent("okp:unauthorized"));
      }
    }
    return Promise.reject(error);
  },
);

export function getStoredToken(): string | null {
  return localStorage.getItem(TOKEN_KEY);
}

export function storeToken(token: string | null): void {
  if (token) {
    localStorage.setItem(TOKEN_KEY, token);
  } else {
    localStorage.removeItem(TOKEN_KEY);
  }
}
