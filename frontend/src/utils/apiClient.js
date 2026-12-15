import axios from "axios";

import {
  getToken,
  getSessionId,
  updateAccessToken,
  clearAuth
} from "./session";

const apiClient = axios.create({
  baseURL: "/api",
  timeout: 30000,
  withCredentials: true
});

// Separate client to prevent interceptor loops
export const sessionClient = axios.create({
  baseURL: "/api/auth",
  timeout: 30000,
  withCredentials: true
});

let refreshPromise = null;
let refreshSessionId = null;

export function readTokenFamily(token) {
  try {
    const payload = token.split(".")[1]
      .replace(/-/g, "+")
      .replace(/_/g, "/");

    return JSON.parse(atob(payload)).sid;
  } catch {
    return null;
  }
}

async function performRefresh(expectedSession) {
  async function refresh() {
    if (getSessionId() !== expectedSession) {
      throw new Error("Account session changed");
    }

    const previousFamily = readTokenFamily(getToken());

    if (!previousFamily) {
      clearAuth();
      throw new Error("Please login again");
    }

    const { data } = await sessionClient.post(
      "/refresh",
      {
        sessionFamily: previousFamily
      }
    );

    if (!data.success || !data.token) {
      throw new Error("Unable to refresh session");
    }

    if (
      readTokenFamily(data.token) !== previousFamily
    ) {
      if (getSessionId() === expectedSession) {
        clearAuth();
      }

      throw new Error("Browser account session changed");
    }

    updateAccessToken(data, expectedSession);

    return data.token;
  }

  // Coordinate refresh requests across browser tabs
  if (navigator.locks?.request) {
    return navigator.locks.request(
      "velora-auth-session",
      refresh
    );
  }

  return refresh();
}

function refreshAccessToken(expectedSession) {
  if (
    refreshPromise &&
    refreshSessionId === expectedSession
  ) {
    return refreshPromise;
  }

  if (refreshPromise) {
    return Promise.reject(
      new Error("Another session request is in progress")
    );
  }

  refreshSessionId = expectedSession;

  refreshPromise = performRefresh(expectedSession)
    .catch(error => {
      if (
        error.response?.status === 401 &&
        getSessionId() === expectedSession
      ) {
        clearAuth();
      }

      throw error;
    })
    .finally(() => {
      refreshPromise = null;
      refreshSessionId = null;
    });

  return refreshPromise;
}

// Attach JWT to protected requests
apiClient.interceptors.request.use(config => {
  if (config.requiresAuth === false) {
    return config;
  }

  const token = getToken();
  const sessionId = getSessionId();

  if (!token || !sessionId) {
    throw new Error("Please login to continue");
  }

  if (
    config._sessionId &&
    config._sessionId !== sessionId
  ) {
    throw new Error("Account session changed");
  }

  config._sessionId = sessionId;
  config._sentToken = token;

  config.headers.Authorization = `Bearer ${token}`;

  return config;
});

// Handle expired access tokens
apiClient.interceptors.response.use(
  response => {
    const config = response.config;

    if (
      config.requiresAuth !== false &&
      config._sessionId !== getSessionId()
    ) {
      throw new Error("Account session changed");
    }

    return response;
  },

  async error => {
    const original = error.config;

    if (
      !original ||
      original.requiresAuth === false ||
      axios.isCancel(error)
    ) {
      return Promise.reject(error);
    }

    const expectedSession = original._sessionId;

    if (expectedSession !== getSessionId()) {
      throw new Error("Account session changed");
    }

    const status = error.response?.status;

    if (error.response?.data instanceof ArrayBuffer) {
      try {
        error.response.data = JSON.parse(
          new TextDecoder().decode(error.response.data)
        );
      } catch {
        // Response is not JSON
      }
    }

    const code = error.response?.data?.code;

    if (
      status === 401 &&
      code === "TOKEN_EXPIRED" &&
      !original._retried
    ) {
      original._retried = true;

      // Another request may have refreshed the token
      if (original._sentToken === getToken()) {
        await refreshAccessToken(expectedSession);
      }

      if (getSessionId() !== expectedSession) {
        throw new Error("Account session changed");
      }

      if (original.signal?.aborted) {
        throw new axios.CanceledError();
      }

      return apiClient(original);
    }

    if (
      status === 401 &&
      [
        "SESSION_REVOKED",
        "INVALID_TOKEN",
        "AUTH_REQUIRED",
        "TOKEN_EXPIRED"
      ].includes(code)
    ) {
      clearAuth();
    }

    return Promise.reject(error);
  }
);

export async function apiRequest(
  url,
  method = "GET",
  body,
  options = {}
) {
  try {
    const response = await apiClient.request({
      url,
      method,
      data: body,
      ...options
    });

    if (!response.data?.success) {
      throw new Error(
        response.data?.message || "Request failed"
      );
    }

    return response.data;

  } catch (error) {
    if (axios.isCancel(error)) {
      throw error;
    }

    const message =
      error.response?.data?.message ||
      error.message ||
      "Request failed";

    const result = new Error(message);

    result.status = error.response?.status;
    result.code = error.response?.data?.code;

    throw result;
  }
}

export default apiClient;
