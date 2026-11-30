import axios, {
  AxiosInstance,
  AxiosError,
  InternalAxiosRequestConfig,
} from "axios";
import { BACKEND_URL, AUTH_CONFIG } from "../config/config";
import { isPublicDemo, DEMO_GUEST_TOKEN } from "../src/utils/demoMode";
import { clearAllUserBrowserData } from "../src/utils/userStorage";

// Create axios instance with base configuration
const api: AxiosInstance = axios.create({
  baseURL: BACKEND_URL,
  timeout: 60000,
  headers: {
    "Content-Type": "application/json",
  },
});

// Request interceptor - Add auth token to requests
api.interceptors.request.use(
  (config: InternalAxiosRequestConfig) => {
    const token = localStorage.getItem(AUTH_CONFIG.TOKEN_KEY);

    // Block mutating requests in read-only public demo mode (Task 62)
    const isDemo = token === DEMO_GUEST_TOKEN || isPublicDemo();
    const method = config.method?.toLowerCase() || "get";
    if (isDemo && ["post", "put", "patch", "delete"].includes(method)) {
      const isAuthRoute =
        config.url?.includes("/adminLogin") ||
        config.url?.includes("/adminVerifyOtp") ||
        config.url?.includes("/forgotPassword");
      if (!isAuthRoute) {
        return Promise.reject(
          new axios.AxiosError(
            "Action disabled: The public demo environment is strictly read-only. Connect your own honeypot to manage live infrastructure.",
            "ERR_DEMO_READ_ONLY",
            config
          )
        );
      }
    }

    if (token && config.headers) {
      config.headers[AUTH_CONFIG.TOKEN_HEADER] = token;
    }
    return config;
  },
  (error) => {
    console.error("[API] Request error:", error?.message || "Unknown request failure");
    return Promise.reject(error);
  },
);

// Response interceptor - Handle errors and unauthorized access
api.interceptors.response.use(
  (response) => {
    // Prevent frontend crashes when backend is offline and Vite falls back to index.html
    const contentType = response.headers["content-type"];
    if (
      typeof response.data === "string" &&
      contentType &&
      contentType.includes("text/html")
    ) {
      console.error(
        "[API] Received HTML instead of JSON. Backend is likely down.",
      );
      return Promise.reject(
        new axios.AxiosError(
          "Received HTML instead of JSON (Backend Unreachable)",
          "ERR_INVALID_CONTENT_TYPE",
          response.config,
          response.request,
          response,
        ),
      );
    }

    return response;
  },
  (error: AxiosError) => {
    console.error(
      "[API] Response error:",
      error.response?.status,
      error.config?.url,
    );

    // Handle 401 Unauthorized - Clear token and redirect to login
    if (error.response && error.response.status === 401) {
      if (isPublicDemo()) {
        console.warn("[API] 401 in public demo mode - suppressed redirect");
        return Promise.reject(error);
      }
      console.warn("[API] Unauthorized access - clearing all user browser data");
      clearAllUserBrowserData();
      window.dispatchEvent(new Event("auth-changed"));

      // Only redirect if not already on login page
      if (window.location.pathname !== "/login") {
        window.location.href = "/login";
      }
    }

    // Handle 400 Bad Request / Target Limit Reached (ASM customer cap)
    if (error.response && error.response.status === 400) {
      const data = error.response.data as any;
      const isTargetLimit =
        data?.reason === "target_limit_reached" ||
        (Array.isArray(data?.skipped) &&
          data.skipped.some((s: any) => s.reason === "target_limit_reached"));
      if (isTargetLimit) {
        const limitVal =
          data?.limit ||
          data?.skipped?.find((s: any) => s.reason === "target_limit_reached")?.limit ||
          25;
        console.warn("[API] 400 Target limit reached:", limitVal);
        window.dispatchEvent(
          new CustomEvent("plan-limit-reached", {
            detail: {
              status: 400,
              code: "TARGET_LIMIT_REACHED",
              limit: limitVal,
              message: `Target limit reached (${limitVal} max). Your account has reached the maximum target cap. Upgrade your plan to increase capacity.`,
              upgradeUrl: "/settings",
            },
          })
        );
      }
    }

    // Handle 402 Payment Required / Plan Inactive
    if (error.response && error.response.status === 402) {
      const data = error.response.data as any;
      console.warn("[API] 402 Plan inactive:", data?.code || "PLAN_INACTIVE");
      window.dispatchEvent(
        new CustomEvent("plan-inactive", {
          detail: {
            status: 402,
            code: data?.code || "PLAN_INACTIVE",
            message:
              data?.message ||
              "Your subscription is inactive. Please renew or upgrade your plan to access live security features.",
            upgradeUrl: data?.upgrade_url || "/settings/billing",
          },
        })
      );
    }

    // Handle 403 Forbidden / Plan Limit / Feature Unavailable
    if (error.response && error.response.status === 403) {
      const data = error.response.data as any;
      console.warn("[API] 403 Forbidden / Limit reached:", data?.code || "FORBIDDEN");

      if (data?.code === "PLAN_LIMIT_REACHED") {
        window.dispatchEvent(
          new CustomEvent("plan-limit-reached", {
            detail: {
              status: 403,
              code: "PLAN_LIMIT_REACHED",
              limit: data.limit,
              used: data.used,
              message:
                data.message ||
                `Plan limit reached (${data.used ?? "max"}/${data.limit ?? "max"}). Upgrade to Pro to increase capacity.`,
              upgradeUrl: data.upgrade_url || "/settings/billing",
            },
          })
        );
      } else if (data?.code === "PLAN_FEATURE_UNAVAILABLE") {
        window.dispatchEvent(
          new CustomEvent("plan-feature-unavailable", {
            detail: {
              status: 403,
              code: "PLAN_FEATURE_UNAVAILABLE",
              feature: data.feature,
              message:
                data.message ||
                "This feature is reserved for Pro and Enterprise subscribers. Upgrade your plan to access it.",
              upgradeUrl: data.upgrade_url || "/settings/billing",
            },
          })
        );
      } else {
        window.dispatchEvent(
          new CustomEvent("permission-denied", {
            detail: {
              status: 403,
              code: data?.code,
              message: data?.message || "Access denied. Missing required permission.",
            },
          })
        );
      }
    }

    // Handle 409 Conflict (e.g. duplicate ServerId or taken resource)
    if (error.response && error.response.status === 409) {
      const data = error.response.data as any;
      console.warn("[API] 409 Conflict:", data?.code || "CONFLICT");
      window.dispatchEvent(
        new CustomEvent("api-conflict", {
          detail: {
            status: 409,
            code: data?.code || "CONFLICT",
            message: data?.message || "Resource already exists. Please choose a different identifier.",
          },
        })
      );
    }

    // Handle 429 Too Many Requests / Account Lockout / Rescan Cooldown
    if (error.response && error.response.status === 429) {
      const data = error.response.data as any;
      console.warn("[API] 429 Rate limited:", data?.code || "TOO_MANY_REQUESTS");
      window.dispatchEvent(
        new CustomEvent("rate-limited", {
          detail: {
            status: 429,
            code: data?.code || "TOO_MANY_REQUESTS",
            message:
              data?.code === "ACCOUNT_LOCKED"
                ? data?.message || "Account temporarily locked. Reset your password to unlock or try again later."
                : data?.code === "PROXY_RATE_LIMITED"
                ? data?.message || "Security proxy rate limit exceeded, wait and retry"
                : data?.code === "RESCAN_TOO_SOON"
                ? data?.message || "Target scanned recently. Scans are limited to once per 10 minutes. Please wait before rescanning."
                : data?.message || "Too many requests, wait and retry",
          },
        })
      );
    }

    // Handle network errors
    if (!error.response) {
      console.error("[API] Network error - server may be unreachable");
    }

    return Promise.reject(error);
  },
);

export default api;

export interface ApiErrorDetail {
  status?: number;
  code?: string;
  message: string;
  limit?: number;
  used?: number;
  upgradeUrl?: string;
}

export const handleApiError = (error: unknown): string => {
  const response = (error as any)?.response;
  if (axios.isAxiosError(error) || response) {
    const status = response?.status;
    const data = response?.data;

      // 400 Target Limit Reached (ASM customer cap)
      if (
        status === 400 &&
        (data?.reason === "target_limit_reached" ||
          (Array.isArray((data as any)?.skipped) &&
            (data as any).skipped.some((s: any) => s.reason === "target_limit_reached")))
      ) {
        const cap =
          data?.limit ||
          (data as any)?.skipped?.find((s: any) => s.reason === "target_limit_reached")?.limit ||
          25;
        return `Target limit reached (${cap} max). Your account has reached the maximum target cap. Delete existing targets or upgrade your plan.`;
      }

      // 400 Weak Password (Access Control & User Management)
      if (
        status === 400 &&
        (data?.code === "WEAK_PASSWORD" ||
          (typeof data?.message === "string" && data.message.includes("WEAK_PASSWORD")) ||
          (typeof data?.error === "string" && data.error.includes("WEAK_PASSWORD")))
      ) {
        if (typeof data?.message === "string" && data.message.includes("12 characters")) {
          return data.message;
        }
        return "Password does not meet complexity requirements: at least 12 characters with upper case, lower case, number and symbol.";
      }

      // 403 Email Not Verified (Login)
      if (
        status === 403 &&
        (data?.code === "EMAIL_NOT_VERIFIED" ||
          (typeof data?.message === "string" && data.message.toLowerCase().includes("email not verified")) ||
          (typeof data?.error === "string" && data.error.toLowerCase().includes("email not verified")))
      ) {
        if (typeof data?.message === "string" && data.message.toLowerCase().includes("confirm your email first")) {
          return data.message;
        }
        return "Please confirm your email first. A verification link was sent to your email address.";
      }

      // 402 Plan Inactive
      if (status === 402 || data?.code === "PLAN_INACTIVE") {
        return (
          data?.message ||
          "Your subscription is inactive. Please renew or upgrade your plan to continue accessing threat data."
        );
      }

      // 403 Plan Limit Reached
      if (data?.code === "PLAN_LIMIT_REACHED") {
        if (typeof data.used === "number" && typeof data.limit === "number") {
          return `Plan limit reached: ${data.used} of ${data.limit} used. Please upgrade to Pro to increase capacity.`;
        }
        return data?.message || "Plan quota reached. Upgrade your plan to add more resources.";
      }

      // 403 Plan Feature Unavailable
      if (data?.code === "PLAN_FEATURE_UNAVAILABLE") {
        return (
          data?.message ||
          "This feature is not available on your current plan. Please upgrade to Pro to unlock it."
        );
      }

      // 409 Conflict (Duplicate resource / existing account)
      if (status === 409) {
        if (data?.code === "EMAIL_ALREADY_EXISTS") {
          return (
            data?.message ||
            "An account with this email already exists. Please sign in instead."
          );
        }
        return data?.message || "A resource with this identifier already exists. Please choose another ID.";
      }

      // 429 Account Locked
      if (
        status === 429 &&
        (data?.code === "ACCOUNT_LOCKED" ||
          (typeof data?.message === "string" && data.message.toLowerCase().includes("locked")))
      ) {
        return (
          data?.message ||
          "Account temporarily locked due to too many failed attempts. Try again later or reset your password to unlock immediately."
        );
      }

      // 429 Rescan Cooldown
      if (status === 429 && data?.code === "RESCAN_TOO_SOON") {
        return (
          data?.message ||
          "This target was scanned recently. Scans are limited to once per 10 minutes. Please wait before rescanning."
        );
      }

      // 403 Security Proxy Host Not Allowed (Task 101)
      if (
        status === 403 &&
        (data?.code === "HOST_NOT_ALLOWED" ||
          (typeof data?.message === "string" && data.message.includes("HOST_NOT_ALLOWED")))
      ) {
        return (
          data?.message ||
          "Target host is not in the security proxy allowlist (403 HOST_NOT_ALLOWED)."
        );
      }

      // 413 Payload Too Large (5MB limit) (Task 101)
      if (
        status === 413 ||
        data?.code === "TOO_LARGE" ||
        (typeof data?.message === "string" && data.message.toLowerCase().includes("too large"))
      ) {
        return (
          data?.message ||
          "Response payload exceeds the 5MB proxy size limit (413 TOO_LARGE)."
        );
      }

      // 502 Upstream Error (Task 101)
      if (
        status === 502 ||
        data?.code === "UPSTREAM_ERROR" ||
        (typeof data?.message === "string" && data.message.includes("UPSTREAM_ERROR"))
      ) {
        return (
          data?.message ||
          "Upstream intelligence provider is temporarily unreachable (502 UPSTREAM_ERROR)."
        );
      }

      // 429 Proxy Rate Limit (Task 101)
      if (
        status === 429 &&
        (data?.code === "PROXY_RATE_LIMITED" ||
          (typeof data?.message === "string" && data.message.includes("PROXY_RATE_LIMITED")))
      ) {
        return (
          data?.message ||
          "Security proxy rate limit exceeded. Please wait a moment and retry (429 PROXY_RATE_LIMITED)."
        );
      }

      // 429 Generic Rate Limit
      if (status === 429) {
        return data?.message || "Too many requests, wait and retry";
      }

      if (data) {
        if (typeof data.error === "string") return data.error;
        if (typeof data.error === "object" && data.error?.message) return data.error.message;
        if (data.message) return data.message;
      }

    if ((error as any)?.message) {
      return (error as any).message;
    }
  }

  if (error instanceof Error) {
    return error.message;
  }

  return "An unknown error occurred";
};
