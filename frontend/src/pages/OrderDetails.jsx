import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";

import {
    getOrderById,
    downloadReceipt,
    cancelOrder
  } from "../utils/checkoutApi";

import { getToken, getSessionId } from "../utils/auth";
import { money, formatDate } from "./MyOrders";
import "./Orders.css";

const steps = [
  "created",
  "paid",
  "packed",
  "shipped",
  "delivered"
];

const labels = [
  "Order Placed",
  "Payment Verified",
  "Packed",
  "Shipped",
  "Delivered"
];

export default function OrderDetails() {
  const { id } = useParams();

  const [order, setOrder] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [receiptError, setReceiptError] = useState("");
  const [downloading, setDownloading] = useState(false);
  const [reason, setReason] = useState("");
const [cancelling, setCancelling] = useState(false);
const [cancelError, setCancelError] = useState("");
const [cancelMessage, setCancelMessage] = useState("");
const [showCancel, setShowCancel] = useState(false);
const [reload, setReload] = useState(0);

  useEffect(() => {
    let active = true;
    const token = getSessionId();

    setLoading(true);
    setOrder(null);
    setError("");
    setReceiptError("");

    getOrderById(id)
      .then(data => {
        if (active && getSessionId() === token) {
          setOrder(data);
        }
      })
      .catch(err => {
        if (active && getSessionId() === token) {
          setError(err.message);
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [id,reload]);

  async function handleDownload() {
    try {
      setDownloading(true);
      setReceiptError("");

      await downloadReceipt(id);
    } catch (err) {
      setReceiptError(err.message);
    } finally {
      setDownloading(false);
    }
  }

  async function handleCancel() {
    if (cancelling) return;
  
    if (reason.trim().length < 3) {
      setCancelError("Please enter a cancellation reason.");
      return;
    }
  
    const confirmed = window.confirm(
      "Cancel this order and request a full refund?"
    );
  
    if (!confirmed) return;
  
    const token = getSessionId();
  
    try {
      setCancelling(true);
      setCancelError("");
      setCancelMessage("");
  
      const data = await cancelOrder(id, reason.trim());
  
      if (getSessionId() !== token) return;
  
      setOrder(data.order);
      setCancelMessage(data.message);
      setShowCancel(false);
      setReason("");
  
    } catch (err) {
      if (getSessionId() === token) {
        setCancelError(err.message);
        setShowCancel(false);
        setReload(v => v + 1);
      }
    } finally {
      setCancelling(false);
    }
  }

  if (loading) {
    return (
      <main className="vo-page vo-empty">
        Loading order details...
      </main>
    );
  }

  if (error || !order) {
    return (
      <main className="vo-page vo-empty">
        <p>{error || "Order not found"}</p>
        <Link to="/orders">← Back to My Orders</Link>
      </main>
    );
  }

  const currentStep = steps.indexOf(order.status);
  const isClosed = ["cancelled", "refunded"]
    .includes(order.status);

  const address = order.address || {};
  const amount = order.amountBreakup;

  const canCancel =
  ["paid", "packed"].includes(order.status) &&
  order.paymentStatus === "paid" &&
  order.stockStatus === "committed" &&
  !order.refundRequestedAt;

  return (
    <main className="vo-page">
      <header className="vo-heading">
        <span>THE VELORA EXPERIENCE</span>
        <h1>Order Details</h1>
        <p>{order.orderNumber}</p>
        <Link to="/orders">← Back to My Orders</Link>
      </header>

      <section className="vo-card">
        <div className="vo-card-header">
          <div>
            <small>ORDER PLACED ON</small>
            <h3>{formatDate(order.createdAt)}</h3>
            <p>Payment: {order.paymentStatus}</p>
          </div>

          <span className={`vo-status ${order.status}`}>
            {order.status}
          </span>
        </div>

        <div className="vo-section">
          <h2>Track Your Order</h2>

          {isClosed ? (
            <div className="vo-notice">
              This order has been {order.status}.
            </div>
          ) : (
            <div className="vo-tracking">
              {steps.map((step, index) => (
                <div
                  key={step}
                  className={`vo-step ${
                    index <= currentStep ? "complete" : ""
                  }`}
                >
                  <div className="vo-step-circle">
                    {index <= currentStep ? "✓" : index + 1}
                  </div>
                  <span>{labels[index]}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>

      <div className="vo-details-grid">
        <div>
          <section className="vo-card vo-section">
            <h2>Items in Your Order</h2>

            <div className="vo-items">
              {order.items.map((item, index) => (
                <div className="vo-item" key={index}>
                  <img src={item.image} alt={item.name} />

                  <div className="vo-item-info">
                    <h3>{item.name}</h3>
                    <p>Size: {item.size}</p>
                    <p>Quantity: {item.quantity}</p>
                    <strong>{money(item.lineTotal)}</strong>
                  </div>
                </div>
              ))}
            </div>
          </section>

          <section className="vo-card vo-section">
            <h2>Order History</h2>

            <div className="vo-timeline">
              {[...(order.timeline || [])]
                .reverse()
                .map((event, index) => (
                  <div className="vo-event" key={index}>
                    <h3>{event.status}</h3>
                    <p>{event.message}</p>
                    <small>
                      {new Date(event.timestamp)
                        .toLocaleString("en-IN")}
                    </small>
                  </div>
                ))}
            </div>
          </section>
        </div>

        <div>
          <section className="vo-card vo-section">
            <h2>Delivery Address</h2>

            <div className="vo-address">
              <strong>{address.fullName}</strong>
              <p>{address.addressLine1}</p>
              {address.addressLine2 && (
                <p>{address.addressLine2}</p>
              )}
              {address.landmark && (
                <p>{address.landmark}</p>
              )}
              <p>
                {address.city}, {address.state}
                {" - "}{address.pincode}
              </p>
              <p>{address.country}</p>
              <p>Phone: {address.phone}</p>
            </div>
          </section>

          <section className="vo-card vo-section">
            <h2>Payment Summary</h2>

            <div className="vo-price-row">
              <span>Subtotal</span>
              <span>{money(amount.subtotal)}</span>
            </div>

            <div className="vo-price-row">
              <span>Discount</span>
              <span>-{money(amount.discount || 0)}</span>
            </div>

            <div className="vo-price-row">
              <span>Delivery</span>
              <span>
                {amount.shipping
                  ? money(amount.shipping)
                  : "FREE"}
              </span>
            </div>

            <div className="vo-price-row">
              <span>Additional Tax</span>
              <span>{money(amount.tax || 0)}</span>
            </div>

            <div className="vo-price-row vo-total">
              <strong>Order Total</strong>
              <strong>{money(amount.total)}</strong>
            </div>

            <p className="vo-payment-note">
              Payment method: Razorpay
            </p>

            <p className="vo-payment-note">
              Payment status: {order.paymentStatus}
            </p>

            {order.razorpayPaymentId && (
              <p className="vo-payment-note">
                Payment ID: {order.razorpayPaymentId}
              </p>
            )}

            <p className="vo-test-note">
              TEST MODE — No real payment collected.
            </p>

            {order.paymentStatus === "paid" && (
              <button
                className="vo-button vo-full"
                disabled={downloading}
                onClick={handleDownload}
              >
                {downloading
                  ? "DOWNLOADING..."
                  : "DOWNLOAD RECEIPT ↓"}
              </button>
            )}

            {receiptError && (
              <p role="alert">{receiptError}</p>
            )}

<div className="vo-cancel-section">

{cancelMessage && (
  <p className="vo-refund-success">
    {cancelMessage}
  </p>
)}

{cancelError && (
  <p className="vo-refund-error" role="alert">
    {cancelError}
  </p>
)}

{order.paymentStatus === "refund_pending" && (
  <div className="vo-refund-notice">
    <h3>Refund Requested</h3>

    <p>
      Refund status:{" "}
      {order.refundStatus || "processing"}
    </p>

    <button
      className="vo-button vo-full"
      onClick={() => setReload(v => v + 1)}
    >
      REFRESH STATUS
    </button>
  </div>
)}

{order.paymentStatus === "refunded" && (
  <div className="vo-refund-success">
    <h3>Refund Processed</h3>

    <p>
      Refunded amount: {money(amount.total)}
    </p>

    <p>
      Refund ID: {order.razorpayRefundId}
    </p>
  </div>
)}

{canCancel && !showCancel && (
  <button
    className="vo-cancel-button"
    onClick={() => setShowCancel(true)}
  >
    CANCEL ORDER
  </button>
)}

{canCancel && showCancel && (
  <div className="vo-cancel-form">
    <h3>Cancel Your Order</h3>

    <p>
      Your entire order will be cancelled
      and a full refund will be requested.
    </p>

    <textarea
      placeholder="Enter cancellation reason..."
      value={reason}
      maxLength={300}
      disabled={cancelling}
      onChange={e => setReason(e.target.value)}
    />

    <button
      className="vo-cancel-button"
      disabled={cancelling}
      onClick={handleCancel}
    >
      {cancelling
        ? "PROCESSING..."
        : "CONFIRM CANCELLATION"}
    </button>

    <button
      className="vo-button vo-full"
      disabled={cancelling}
      onClick={() => setShowCancel(false)}
    >
      KEEP MY ORDER
    </button>
  </div>
)}

</div>
          </section>
        </div>
      </div>
    </main>
  );
}