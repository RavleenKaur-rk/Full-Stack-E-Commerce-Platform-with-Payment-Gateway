export function getToken() {
  return sessionStorage.getItem("veloraToken");
}

export function getSessionId() {
  return sessionStorage.getItem("veloraSessionId");
}

export function getUser() {
  try {
    return JSON.parse(
      sessionStorage.getItem("veloraUser")
    );
  } catch {
    return null;
  }
}

export function saveAuth(data) {
  sessionStorage.setItem("veloraToken", data.token);

  sessionStorage.setItem(
    "veloraUser",
    JSON.stringify(data.user)
  );

  sessionStorage.setItem(
    "veloraSessionId",
    crypto.randomUUID()
  );

  window.dispatchEvent(new Event("authUpdated"));
}

export function updateAccessToken(data, expectedSession) {
  if (
    !expectedSession ||
    getSessionId() !== expectedSession ||
    !getToken()
  ) {
    throw new Error("Account session changed");
  }

  if (
    !data.token ||
    String(data.user?.id) !== String(getUser()?.id)
  ) {
    throw new Error("Invalid session response");
  }

  sessionStorage.setItem("veloraToken", data.token);

  sessionStorage.setItem(
    "veloraUser",
    JSON.stringify(data.user)
  );
}

export function clearAuth() {
  sessionStorage.removeItem("veloraToken");
  sessionStorage.removeItem("veloraUser");
  sessionStorage.removeItem("veloraSessionId");

  window.dispatchEvent(new Event("authUpdated"));
}
