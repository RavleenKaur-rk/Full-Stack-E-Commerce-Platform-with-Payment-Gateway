import { useState, useEffect } from "react";
import { Link } from "react-router-dom";

import {
  getProducts,
  getTotalStock
} from "../utils/productApi";

import {
  getWishlist,
  removeFromWishlist
} from "../utils/shop";

import { getToken, getSessionId } from "../utils/auth";
import "./Wishlist.css";

function Wishlist() {
  const [wishlist, setWishlist] = useState([]);
  const [products, setProducts] = useState([]);

  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [loadError, setLoadError] = useState("");
  const [reload, setReload] = useState(0);

  useEffect(() => {
    let active = true;
    const controller = new AbortController();

    async function loadWishlist() {
      const token = getSessionId();

      setLoading(true);
      setLoadError("");

      try {
        const [savedItems, catalogue] =
          await Promise.all([
            getWishlist(),
            getProducts({}, controller.signal)
          ]);

        if (active && getSessionId() === token) {
          setWishlist(savedItems);
          setProducts(catalogue);
        }

      } catch (error) {
        if (active && getSessionId() === token) {
          setLoadError(error.message);
        }

      } finally {
        if (active && getSessionId() === token) {
          setLoading(false);
        }
      }
    }

    function handleAuthChange() {
      setWishlist([]);
      setProducts([]);
      setMessage("");
      setLoading(true);
      setBusy(false);
      setReload(value => value + 1);
    }

    loadWishlist();

    window.addEventListener(
      "authUpdated",
      handleAuthChange
    );

    return () => {
      active = false;
      controller.abort();

      window.removeEventListener(
        "authUpdated",
        handleAuthChange
      );
    };
  }, [reload]);

  const savedProducts = wishlist.map(id => ({
    id,
    product: products.find(item => item.id === id)
  }));

  async function removeItem(id) {
    if (busy) return;

    const token = getSessionId();

    setBusy(true);
    setMessage("");

    try {
      const updated = await removeFromWishlist(id);

      if (getSessionId() === token) {
        setWishlist(updated);
      }

    } catch (error) {
      if (getSessionId() === token) {
        setMessage(error.message);
      }

    } finally {
      if (getSessionId() === token) {
        setBusy(false);
      }
    }
  }

  return (
    <main className="wishlist-page">

      <div className="wishlist-heading">
        <span>YOUR PERSONAL EDIT</span>

        <h1>My Wishlist</h1>

        <p>
          Pieces you love, thoughtfully kept together.
        </p>
      </div>

      {message && (
        <p className="wishlist-message" role="alert">
          {message}
        </p>
      )}

      {loading ? (

        <div className="wishlist-empty">
          <h2>Loading your wishlist...</h2>
          <p>Please wait a moment.</p>
        </div>

      ) : loadError ? (

        <div className="wishlist-empty">
          <h2>Unable to load wishlist</h2>
          <p role="alert">{loadError}</p>

          <button
            className="wishlist-retry"
            onClick={() => setReload(value => value + 1)}
          >
            TRY AGAIN
          </button>
        </div>

      ) : savedProducts.length === 0 ? (

        <div className="wishlist-empty">
          <h2>Your wishlist is empty.</h2>

          <p>Discover something beautiful to save.</p>

          <Link to="/products">
            EXPLORE COLLECTION
          </Link>
        </div>

      ) : (

        <div className="wishlist-grid">

          {savedProducts.map(({ id, product }) => (

            <div className="wishlist-card" key={id}>

              <div className="wishlist-image">

                {product ? (

                  <Link to={`/products/${id}`}>
                    <img
                      src={product.image}
                      alt={product.name}
                    />
                  </Link>

                ) : (

                  <div className="wishlist-placeholder">
                    PRODUCT UNAVAILABLE
                  </div>

                )}

                <button
                  disabled={busy}
                  aria-label="Remove from wishlist"
                  onClick={() => removeItem(id)}
                >
                  ×
                </button>

              </div>

              {product ? (

                <>
                  <p>{product.category}</p>

                  <h3>{product.name}</h3>

                  <span>
                    ₹{product.price.toLocaleString("en-IN")}
                  </span>

                  <div
                    className={`wishlist-stock ${
                      getTotalStock(product) > 0
                        ? "available"
                        : "unavailable"
                    }`}
                  >
                    {getTotalStock(product) > 0
                      ? "IN STOCK"
                      : "OUT OF STOCK"}
                  </div>

                  <Link
                    className="wishlist-view"
                    to={`/products/${id}`}
                  >
                    VIEW PRODUCT
                  </Link>
                </>

              ) : (

                <>
                  <p>NO LONGER AVAILABLE</p>

                  <h3>Unavailable product</h3>

                  <span className="wishlist-unavailable-text">
                    This item is no longer in our collection.
                  </span>

                  <button
                    className="wishlist-remove-unavailable"
                    disabled={busy}
                    onClick={() => removeItem(id)}
                  >
                    REMOVE ITEM
                  </button>
                </>

              )}

            </div>

          ))}

        </div>

      )}

    </main>
  );
}

export default Wishlist;