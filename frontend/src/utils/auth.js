import {
  apiRequest,
  sessionClient,
  readTokenFamily
} from "./apiClient";

import {
  getToken,
  getSessionId,
  getUser,
  saveAuth,
  clearAuth
} from "./session";

export {
  getToken,
  getSessionId,
  getUser,
  saveAuth
};

export async function authRequest(endpoint, body) {
  async function request() {
    return apiRequest(
      `/auth/${endpoint}`,
      body === undefined ? "GET" : "POST",
      body,
      {
        requiresAuth: [
          "profile",
          "admin-check"
        ].includes(endpoint)
      }
    );
  }

  if (
    endpoint === "verify-otp" &&
    navigator.locks?.request
  ) {
    return navigator.locks.request(
      "velora-auth-session",
      request
    );
  }

  return request();
}

export async function logout() {
  const expectedSession = getSessionId();

  async function revokeSession() {
    if (getSessionId() !== expectedSession) {
      throw new Error("Account session changed");
    }

    const sessionFamily = readTokenFamily(getToken());

    if (!sessionFamily) {
      clearAuth();
      return;
    }

    const { data } = await sessionClient.post(
      "/logout",
      { sessionFamily }
    );

    if (!data.success) {
      throw new Error(
        data.message || "Unable to logout"
      );
    }

    if (getSessionId() === expectedSession) {
      clearAuth();
    }
  }

  if (navigator.locks?.request) {
    return navigator.locks.request(
      "velora-auth-session",
      revokeSession
    );
  }

  return revokeSession();
}
