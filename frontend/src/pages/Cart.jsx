import { useState, useEffect, useRef } from "react";
import { Link, useNavigate } from "react-router-dom";

import {
  getProducts,
  getSizeStock
} from "../utils/productApi";

import {
  getCart,
  updateCartQuantity,
  removeFromCart
} from "../utils/shop";

import { getToken, getSessionId } from "../utils/auth";
import "./Cart.css";

function Cart() {
  const navigate = useNavigate();
  const [bag, setBag] = useState([]);
  const [products, setProducts] = useState([]);

  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [loadError, setLoadError] = useState("");
  const [reload, setReload] = useState(0);

  const sessionVersion = useRef(0);

  // Load cart and latest product catalogue

  useEffect(() => {
    let active = true;
    const controller = new AbortController();

    const token = getSessionId();
    const version = sessionVersion.current;

    function isCurrent() {
      return (
        active &&
        getSessionId() === token &&
        sessionVersion.current === version
      );
    }

    async function loadCart() {
      setLoading(true);
      setLoadError("");

      try {
        const [items, catalogue] = await Promise.all([
          getCart(),
          getProducts({}, controller.signal)
        ]);

        if (isCurrent()) {
          setBag(items);
          setProducts(catalogue);
        }

      } catch (error) {
        if (isCurrent()) {
          setLoadError(error.message);
        }

      } finally {
        if (isCurrent()) {
          setLoading(false);
        }
      }
    }

    function handleAuthChange() {
      sessionVersion.current += 1;

      setBag([]);
      setProducts([]);
      setMessage("");
      setLoadError("");
      setBusy(false);
      setLoading(true);

      setReload(value => value + 1);
    }

    loadCart();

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

  // Match cart items with MongoDB products

  const cartItems = bag.map(item => {
    const product = products.find(
      p => p.id === item.id
    );

    const stock = product
      ? getSizeStock(product, item.size)
      : 0;

    return {
      ...item,
      product,
      stock,
      unavailable:
        !product ||
        stock === 0 ||
        item.quantity > stock
    };
  });

  // Remove item from cart

  async function removeItem(id, size) {
    if (busy) return;

    const token = getSessionId();
    const version = sessionVersion.current;

    function isCurrent() {
      return (
        getSessionId() === token &&
        sessionVersion.current === version
      );
    }

    setBusy(true);
    setMessage("");

    try {
      const updated = await removeFromCart(id, size);

      if (isCurrent()) {
        setBag(updated);
        setMessage("Item removed from your bag.");
      }

    } catch (error) {
      if (isCurrent()) {
        setMessage(error.message);
      }

    } finally {
      if (isCurrent()) {
        setBusy(false);
      }
    }
  }

  // Update quantity with stock validation

  async function changeQuantity(id, size, amount) {
    if (busy) return;

    const item = cartItems.find(
      item => item.id === id && item.size === size
    );

    if (!item || !item.product) return;

    if (item.stock === 0) {
      setMessage("This size is currently out of stock.");
      return;
    }

    const maxQuantity = Math.min(99, item.stock);

    const quantity = Math.max(
      1,
      Math.min(maxQuantity, item.quantity + amount)
    );

    if (quantity === item.quantity) return;

    const token = getSessionId();
    const version = sessionVersion.current;

    function isCurrent() {
      return (
        getSessionId() === token &&
        sessionVersion.current === version
      );
    }

    setBusy(true);
    setMessage("");

    try {
      const updated = await updateCartQuantity(
        id,
        size,
        quantity
      );

      if (isCurrent()) {
        setBag(updated);
      }

    } catch (error) {
      if (isCurrent()) {
        setMessage(error.message);
      }

    } finally {
      if (isCurrent()) {
        setBusy(false);
      }
    }
  }

  // Calculate subtotal for available items

  const subtotal = cartItems.reduce(
    (sum, item) => {
      if (item.unavailable) return sum;

      return sum + item.product.price * item.quantity;
    },
    0
  );

  const totalQuantity = cartItems.reduce(
    (sum, item) => sum + item.quantity,
    0
  );

  const hasUnavailableItems = cartItems.some(
    item => item.unavailable
  );

  return (
    <main className="cart-page">

      <div className="cart-heading">
        <span>YOUR VELORA SELECTION</span>

        <h1>Shopping Bag</h1>

        <p>
          {loading
            ? "Loading your selection..."
            : `${totalQuantity} items in your bag`}
        </p>
      </div>

      {message && (
        <p className="cart-message" role="status">
          {message}
        </p>
      )}

      {loading ? (

        <div className="cart-empty">
          <h2>Loading your shopping bag...</h2>
          <p>Please wait a moment.</p>
        </div>

      ) : loadError ? (

        <div className="cart-empty">
          <h2>Unable to load shopping bag</h2>

          <p role="alert">{loadError}</p>

          <button
            className="cart-retry"
            onClick={() => setReload(value => value + 1)}
          >
            TRY AGAIN
          </button>
        </div>

      ) : cartItems.length === 0 ? (

        <div className="cart-empty">

          <h2>Your shopping bag is empty.</h2>

          <Link to="/products">
            CONTINUE SHOPPING
          </Link>

        </div>

      ) : (

        <div className="cart-layout">

          <div className="cart-items">

            <div className="cart-refresh-row">
              <button
                className="cart-refresh"
                disabled={busy}
                onClick={() => setReload(value => value + 1)}
              >
                REFRESH PRICES & STOCK
              </button>
            </div>

            {cartItems.map(item => (

              <div
                className="cart-item"
                key={JSON.stringify([item.id, item.size])}
              >

                {item.product ? (

                  <Link to={`/products/${item.id}`}>
                    <img
                      src={item.product.image}
                      alt={item.product.name}
                    />
                  </Link>

                ) : (

                  <div className="cart-placeholder">
                    PRODUCT UNAVAILABLE
                  </div>

                )}

                <div className="cart-item-info">

                  {item.product ? (

                    <>
                      <Link
                        className="cart-product-link"
                        to={`/products/${item.id}`}
                      >
                        <h3>{item.product.name}</h3>
                      </Link>

                      <p>Size: {item.size}</p>

                      <p>
                        ₹{item.product.price.toLocaleString("en-IN")}
                      </p>

                      {/* Stock status */}

                      {item.stock === 0 ? (

                        <p className="cart-stock unavailable">
                          OUT OF STOCK
                        </p>

                      ) : item.quantity > item.stock ? (

                        <p className="cart-stock unavailable">
                          Only {item.stock} available.
                          Please reduce quantity.
                        </p>

                      ) : item.stock <= 5 ? (

                        <p className="cart-stock low-stock">
                          Only {item.stock} left in stock
                        </p>

                      ) : (

                        <p className="cart-stock available">
                          IN STOCK
                        </p>

                      )}

                      {/* Quantity controls */}

                      <div className="cart-quantity">

                        <button
                          aria-label="Decrease quantity"
                          disabled={
                            busy ||
                            item.quantity <= 1 ||
                            item.stock === 0
                          }
                          onClick={() =>
                            changeQuantity(
                              item.id,
                              item.size,
                              -1
                            )
                          }
                        >
                          −
                        </button>

                        <span>{item.quantity}</span>

                        <button
                          aria-label="Increase quantity"
                          disabled={
                            busy ||
                            item.quantity >=
                              Math.min(99, item.stock)
                          }
                          onClick={() =>
                            changeQuantity(
                              item.id,
                              item.size,
                              1
                            )
                          }
                        >
                          +
                        </button>

                      </div>

                      {!item.unavailable && (

                        <p className="cart-line-total">
                          Item total: ₹
                          {(
                            item.product.price * item.quantity
                          ).toLocaleString("en-IN")}
                        </p>

                      )}

                    </>

                  ) : (

                    <>
                      <h3>Unavailable product</h3>

                      <p>Size: {item.size}</p>

                      <p>Quantity: {item.quantity}</p>

                      <p className="cart-stock unavailable">
                        This product is no longer available.
                      </p>
                    </>

                  )}

                  <button
                    className="cart-remove"
                    disabled={busy}
                    onClick={() =>
                      removeItem(item.id, item.size)
                    }
                  >
                    REMOVE
                  </button>

                </div>

              </div>

            ))}

          </div>

          {/* Order summary */}

          <div className="cart-summary">

            <h2>ORDER SUMMARY</h2>

            <div>
              <span>Items</span>
              <strong>{totalQuantity}</strong>
            </div>

            <div>
              <span>Subtotal</span>

              <strong>
                ₹{subtotal.toLocaleString("en-IN")}
              </strong>
            </div>

            <p>
              Shipping and taxes calculated at checkout.
            </p>

            {hasUnavailableItems && (

              <p className="cart-warning" role="alert">
                Some items are unavailable or exceed stock.
                Remove them or adjust their quantities
                before checkout. These items are excluded
                from the subtotal.
              </p>

            )}

<button
  disabled={
    busy ||
    loading ||
    hasUnavailableItems ||
    cartItems.length === 0
  }
  onClick={() => {
    if (!getToken()) {
      sessionStorage.setItem(
        "veloraAfterLogin",
        "/checkout"
      );

      navigate("/login");
    } else {
      navigate("/checkout");
    }
  }}
>
  {hasUnavailableItems
    ? "RESOLVE UNAVAILABLE ITEMS"
    : "PROCEED TO CHECKOUT"}
</button>

            <Link to="/products">
              CONTINUE SHOPPING
            </Link>

          </div>

        </div>

      )}

    </main>
  );
}

export default Cart;