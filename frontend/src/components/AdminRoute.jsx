import { useEffect, useState } from "react";
import { Navigate } from "react-router-dom";

import {
  authRequest,
  getToken,
  getSessionId
} from "../utils/auth";

export default function AdminRoute({ children }) {
  const [status, setStatus] = useState("loading");
  const [verifiedSession, setVerifiedSession] = useState(null);
  const [message, setMessage] = useState("");

  useEffect(() => {
    let active = true;
    let requestId = 0;

    async function verifyAdmin() {
      const current = ++requestId;
      const sessionId = getSessionId();

      setVerifiedSession(null);
      setMessage("");

      if (!getToken() || !sessionId) {
        setStatus("guest");
        return;
      }

      setStatus("loading");

      function isCurrent() {
        return (
          active &&
          current === requestId &&
          getSessionId() === sessionId
        );
      }

      try {
        await authRequest("admin-check");

        if (isCurrent()) {
          setVerifiedSession(sessionId);
          setStatus("allowed");
        }

      } catch (error) {
        if (!isCurrent()) return;

        if (error.status === 401) {
          setStatus("guest");
        } else if (error.status === 403) {
          setStatus("denied");
        } else {
          setMessage(error.message);
          setStatus("error");
        }
      }
    }

    verifyAdmin();

    window.addEventListener("authUpdated", verifyAdmin);
    window.addEventListener("storage", verifyAdmin);

    return () => {
      active = false;

      window.removeEventListener("authUpdated", verifyAdmin);
      window.removeEventListener("storage", verifyAdmin);
    };
  }, []);

  if (!getToken() || status === "guest") {
    return <Navigate to="/login" replace />;
  }

  if (status === "denied") {
    return <Navigate to="/account" replace />;
  }

  if (status === "error") {
    return (
      <div style={{ padding: "60px", textAlign: "center" }}>
        <h2>Unable to verify administrator access</h2>
        <p>{message}</p>

        <button onClick={() => window.location.reload()}>
          Retry
        </button>
      </div>
    );
  }

  if (
    status !== "allowed" ||
    verifiedSession !== getSessionId()
  ) {
    return (
      <div style={{ padding: "60px", textAlign: "center" }}>
        Verifying administrator access...
      </div>
    );
  }

  return children;
}
