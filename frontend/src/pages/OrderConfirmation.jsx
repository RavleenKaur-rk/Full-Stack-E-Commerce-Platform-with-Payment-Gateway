import { useEffect, useState } from "react";

import {
  Link,
  useParams
} from "react-router-dom";

import {
  getOrderById,
  downloadReceipt
} from "../utils/checkoutApi";

import {
  getToken, getSessionId,
  getUser
} from "../utils/auth";

import "./Checkout.css";

function money(amount) {
  return `₹${Number(amount).toLocaleString("en-IN")}`;
}

export default function OrderConfirmation() {
  const { id } = useParams();

  const [order, setOrder] = useState(null);
  const [loading, setLoading] = useState(true);
  const [downloading, setDownloading] = useState(false);
  const [error, setError] = useState("");
  const [refresh, setRefresh] = useState(0);

  useEffect(() => {
    let active = true;
    let timer;
    let attempts = 0;

    const token = getSessionId();

    async function checkOrder() {
      try {
        const data = await getOrderById(id);

        if (!active || getSessionId() !== token) return;

        setOrder(data);
        setError("");
        setLoading(false);

        if (
          data.paymentStatus === "paid" ||
          data.status === "cancelled" ||
          data.status === "refunded"
        ) {
          const user = getUser();

          if (user?.id) {
            const storageKey =
              `veloraCheckoutAttempt:${user.id}`;

            try {
              const attempt = JSON.parse(
                sessionStorage.getItem(storageKey) || "null"
              );

              if (attempt?.orderId === id) {
                sessionStorage.removeItem(storageKey);
              }
            } catch {
              // Preserve uncertain checkout attempts.
            }
          }

          window.dispatchEvent(
            new Event("bagUpdated")
          );

          return;
        }

        attempts++;

        if (
          data.paymentStatus === "pending" &&
          attempts < 20
        ) {
          timer = setTimeout(checkOrder, 3000);
        }

      } catch (error) {
        if (!active) return;

        setError(error.message);
        setLoading(false);
      }
    }

    checkOrder();

    return () => {
      active = false;
      clearTimeout(timer);
    };

  }, [id, refresh]);

  async function handleDownload() {
    if (downloading) return;

    setDownloading(true);
    setError("");

    try {
      await downloadReceipt(id);
    } catch (error) {
      setError(error.message);
    } finally {
      setDownloading(false);
    }
  }

  if (loading) {
    return (
      <main className="checkout-page">
        <div className="confirmation-card">
          <h2>Checking your order...</h2>
          <p>Please wait while we verify your payment.</p>
        </div>
      </main>
    );
  }

  if (!order) {
    return (
      <main className="checkout-page">
        <div className="confirmation-card">
          <h2>Unable to load order</h2>

          <p className="checkout-error">{error}</p>

          <button
            className="checkout-primary"
            onClick={() => setRefresh(value => value + 1)}
          >
            TRY AGAIN
          </button>
        </div>
      </main>
    );
  }

  const paid =
    order.paymentStatus === "paid" &&
    order.stockStatus === "committed";

  const cancelled =
    order.status === "cancelled" ||
    order.status === "refunded";

  return (
    <main className="checkout-page">

      <div className="confirmation-card">

        <span className="confirmation-brand">
          THE VELORA EXPERIENCE
        </span>

        <div
          className={
            paid
              ? "confirmation-icon success"
              : "confirmation-icon pending"
          }
        >
          {paid ? "✓" : cancelled ? "×" : "…"}
        </div>

        <h1>
          {paid
            ? "Order Confirmed"
            : cancelled
              ? "Order Closed"
              : "Payment Pending"}
        </h1>

        <p>
          {paid
            ? "Thank you for shopping with VELORA."
            : cancelled
              ? "This order is no longer active."
              : "We are waiting for verified payment confirmation. Please do not make another payment."}
        </p>

        {error && (
          <p className="checkout-error">{error}</p>
        )}

        <div className="confirmation-details">

          <div>
            <span>Order Number</span>
            <strong>{order.orderNumber}</strong>
          </div>

          <div>
            <span>Payment Status</span>
            <strong>
              {order.paymentStatus.toUpperCase()}
            </strong>
          </div>

          <div>
            <span>Order Status</span>
            <strong>{order.status.toUpperCase()}</strong>
          </div>

          {order.razorpayPaymentId && (
            <div>
              <span>Payment ID</span>
              <strong>{order.razorpayPaymentId}</strong>
            </div>
          )}

          <div>
            <span>Order Total</span>
            <strong>
              {money(order.amountBreakup.total)}
            </strong>
          </div>

        </div>

        <div className="confirmation-products">

          <h2>Your Order</h2>

          {order.items.map(item => (
            <div
              className="checkout-product"
              key={`${item.productId}-${item.size}`}
            >
              <img src={item.image} alt={item.name} />

              <div>
                <h4>{item.name}</h4>
                <p>Size: {item.size}</p>
                <p>Quantity: {item.quantity}</p>
                <strong>{money(item.lineTotal)}</strong>
              </div>
            </div>
          ))}

        </div>

        {paid && (
          <div className="confirmation-email-note">
            {order.confirmationEmailSent
              ? "Your confirmation email and PDF receipt have been sent."
              : "Your confirmation email and PDF receipt are being prepared."}
          </div>
        )}

        <div className="confirmation-actions">

          {paid && (
            <button
              className="checkout-primary"
              onClick={handleDownload}
              disabled={downloading}
            >
              {downloading
                ? "DOWNLOADING..."
                : "DOWNLOAD RECEIPT"}
            </button>
          )}

          {!paid && !cancelled && (
            <button
              className="checkout-primary"
              onClick={() => setRefresh(value => value + 1)}
            >
              CHECK PAYMENT STATUS
            </button>
          )}

          <Link
            className="confirmation-secondary"
            to="/products"
          >
            CONTINUE SHOPPING
          </Link>

          <Link
            className="confirmation-secondary"
            to="/account"
          >
            MY ACCOUNT
          </Link>

        </div>

        <p className="checkout-test-notice">
          TEST MODE — No real payment collected.
        </p>

      </div>

    </main>
  );
}