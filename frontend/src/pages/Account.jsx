import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";

import {
  authRequest,
  getToken, getSessionId,
  logout
} from "../utils/auth";

import {
  getGuestCart,
  getGuestWishlist
} from "../utils/guestShop";

import {
  mergeGuestShopping
} from "../utils/shop";

import "./Auth.css";

export default function Account() {
  const navigate = useNavigate();

  const [user, setUser] = useState(null);
  const [message, setMessage] = useState("");

  const [syncing, setSyncing] = useState(false);
  const [syncMessage, setSyncMessage] = useState("");

  const [pendingCount, setPendingCount] = useState(
    () => getGuestCart().length +
          getGuestWishlist().length
  );

  useEffect(() => {
    function refreshPendingCount() {
      setPendingCount(
        getGuestCart().length +
        getGuestWishlist().length
      );
    }

    window.addEventListener(
      "bagUpdated", refreshPendingCount
    );

    window.addEventListener(
      "wishlistUpdated", refreshPendingCount
    );

    window.addEventListener(
      "storage", refreshPendingCount
    );

    return () => {
      window.removeEventListener(
        "bagUpdated", refreshPendingCount
      );

      window.removeEventListener(
        "wishlistUpdated", refreshPendingCount
      );

      window.removeEventListener(
        "storage", refreshPendingCount
      );
    };
  }, []);

  async function handleGuestSync() {
    if (syncing || user?.role !== "customer") return;

    const sessionId = getSessionId();

    setSyncing(true);
    setSyncMessage("");

    try {
      const result = await mergeGuestShopping();

      if (getSessionId() !== sessionId) return;

      if (result?.skipped?.length) {
        setSyncMessage(
          "Available items synced. Some items remain " +
          "unsynced because of stock or shopping limits."
        );
      } else {
        setSyncMessage(
          "Shopping bag and wishlist are up to date."
        );
      }

    } catch (error) {
      if (getSessionId() === sessionId) {
        setSyncMessage(error.message);
      }
    } finally {
      setSyncing(false);
    }
  }

  useEffect(() => {
    let active = true;
    const token = getSessionId();

    if (!token) {
      navigate("/login", { replace: true });
      return;
    }

    authRequest("profile")
      .then(data => {
        if (active && getSessionId() === token) {
          setUser(data.user);
        }
      })
      .catch(error => {
        if (active && getSessionId() === token) {
          setMessage(error.message);
        }
      });

    return () => {
      active = false;
    };
  }, [navigate]);

  async function handleLogout() {
    try {
      await logout();
      navigate("/login", { replace: true });
    } catch (error) {
      window.alert(
        error.message || "Unable to logout. Please retry."
      );
    }
  }

  return (
    <main className="velora-account">

      <span className="auth-eyebrow">
        YOUR PERSONAL SPACE
      </span>

      <h1>My Account</h1>

      {message ? (
        <p className="auth-message">{message}</p>
      ) : !user ? (
        <p>Loading your account...</p>
      ) : (
        <>
          <h2>Welcome, {user.name}</h2>

          <div className="account-details">

            <p>
              <strong>Name:</strong> {user.name}
            </p>

            <p>
              <strong>Email:</strong> {user.email}
            </p>

            <p>
              <strong>Phone:</strong>{" "}
              {user.phone || "Not added"}
            </p>

            <p>
              <strong>Email status:</strong>{" "}
              {user.isEmailVerified
                ? "Verified"
                : "Unverified"}
            </p>

            <p>
              <strong>Role:</strong> {user.role}
            </p>

          </div>

          {user.role === "admin" && (
            <div className="account-admin-panel">

              <span>ADMINISTRATOR ACCESS</span>

              <h2>Store Management</h2>

              <p>
                Manage your VELORA catalogue,
                inventory and store operations.
              </p>

              <Link
                to="/admin"
                className="account-admin-button"
              >
                OPEN ADMIN DASHBOARD →
              </Link>

            </div>
          )}

          {user.role === "customer" && (
            <>
              {pendingCount > 0 && (
                <div className="account-guest-sync">
                  <span>SAVED SHOPPING ITEMS</span>

                  <h2>Complete Your Shopping Sync</h2>

                  <p>
                    You have {pendingCount} pending
                    cart or wishlist entries saved
                    on this browser.
                  </p>

                  <button
                    className="auth-primary"
                    disabled={syncing}
                    onClick={handleGuestSync}
                  >
                    {syncing
                      ? "SYNCING..."
                      : "SYNC SHOPPING BAG & WISHLIST"}
                  </button>
                </div>
              )}

              {syncMessage && (
                <p className="auth-message" role="status">
                  {syncMessage}
                </p>
              )}
            </>
          )}

          <div className="account-links">
          <Link to="/orders">
  My Orders
</Link>

            <Link to="/products">
              Continue Shopping
            </Link>

            <Link to="/wishlist">
              My Wishlist
            </Link>

            <Link to="/cart">
              My Cart
            </Link>

          </div>
        </>
      )}

      <button
        className="auth-primary"
        onClick={handleLogout}
      >
        LOGOUT
      </button>

    </main>
  );
}