import { useEffect, useState, useRef } from "react";
import { Link, useLocation } from "react-router-dom";
import { getCart, getWishlist } from "../utils/shop";
import { getToken, getSessionId } from "../utils/auth";
import "./Navbar.css";

function Navbar() {
  const location = useLocation();

  const [bagCount, setBagCount] = useState(0);
  const [wishlistCount, setWishlistCount] = useState(0);

  const [isLoggedIn, setIsLoggedIn] = useState(
    Boolean(getToken())
  );

  const previousToken = useRef(getSessionId());

  useEffect(() => {
    let active = true;
    let requestId = 0;

    async function refreshCounts() {
      const current = ++requestId;
      const token = getSessionId();

      if (!active) return;

      setIsLoggedIn(Boolean(token));

      // Reset counts when the account changes

      if (previousToken.current !== token) {
        setBagCount(0);
        setWishlistCount(0);
        previousToken.current = token;
      }


      // Ignore outdated requests

      function isCurrent() {
        return (
          active &&
          current === requestId &&
          getSessionId() === token
        );
      }

      function handleCountError(label, error) {
        if (!isCurrent()) return;

        if (
          error.message === "Account session changed." ||
          error.message === "Session expired. Please login again."
        ) {
          return;
        }

        console.error(label, error);
      }

      await Promise.allSettled([
        getCart()
          .then(bag => {
            if (isCurrent()) {
              const count = bag.reduce(
                (total, item) =>
                  total + Number(item.quantity),
                0
              );

              setBagCount(count);
            }
          })
          .catch(error => {
            handleCountError("Cart count error:", error);
          }),

        getWishlist()
          .then(wishlist => {
            if (isCurrent()) {
              setWishlistCount(wishlist.length);
            }
          })
          .catch(error => {
            handleCountError("Wishlist count error:", error);
          })
      ]);
    }

    refreshCounts();

    window.addEventListener("bagUpdated", refreshCounts);
    window.addEventListener("wishlistUpdated", refreshCounts);
    window.addEventListener("authUpdated", refreshCounts);
    window.addEventListener("storage", refreshCounts);
    window.addEventListener("focus", refreshCounts);

    return () => {
      active = false;

      window.removeEventListener("bagUpdated", refreshCounts);
      window.removeEventListener("wishlistUpdated", refreshCounts);
      window.removeEventListener("authUpdated", refreshCounts);
      window.removeEventListener("storage", refreshCounts);
      window.removeEventListener("focus", refreshCounts);
    };

  }, [location.pathname]);

  return (
    <>
      <div className="announcement">
        Complimentary Shipping on Orders Above ₹2999
      </div>

      <header className="navbar">

        <Link to="/" className="brand">
          VELORA
        </Link>

        <nav className="nav-links">
          <Link to="/">HOME</Link>
          <Link to="/new-arrivals">NEW ARRIVALS</Link>
          <Link to="/clothing">CLOTHING</Link>
          <Link to="/collections">COLLECTIONS</Link>
        </nav>

        <div className="nav-actions">

          <Link to="/wishlist">
            ♡ WISHLIST ({wishlistCount})
          </Link>

          <Link to={isLoggedIn ? "/account" : "/login"}>
            {isLoggedIn ? "MY ACCOUNT" : "ACCOUNT"}
          </Link>

          <Link to="/cart">
            BAG ({bagCount})
          </Link>

        </div>

      </header>
    </>
  );
}

export default Navbar;