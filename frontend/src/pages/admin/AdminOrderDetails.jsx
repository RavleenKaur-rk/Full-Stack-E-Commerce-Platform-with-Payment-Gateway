import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";

import {
  getAdminOrder,
  updateAdminOrderStatus
} from "../../utils/adminApi";

import { getToken, getSessionId } from "../../utils/auth";
import { money, formatDate } from "./AdminOrders";
import "./AdminOrders.css";

const nextStatus = {
  paid: "packed",
  packed: "shipped",
  shipped: "delivered"
};

const stages = [
  "created",
  "paid",
  "packed",
  "shipped",
  "delivered"
];

export default function AdminOrderDetails() {
  const { id } = useParams();

  const [order, setOrder] = useState(null);
  const [loading, setLoading] = useState(true);
  const [updating, setUpdating] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [reload, setReload] = useState(0);

  useEffect(() => {
    const controller = new AbortController();

    setLoading(true);
    setOrder(null);
    setError("");

    getAdminOrder(id, controller.signal)
      .then(data => {
        if (!controller.signal.aborted) {
          setOrder(data.order);
        }
      })
      .catch(err => {
        if (!controller.signal.aborted) {
          setError(err.message);
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      });

    return () => controller.abort();
  }, [id, reload]);

  async function handleStatusUpdate() {
    const status = nextStatus[order?.status];

    if (!status || updating) return;

    const confirmed = window.confirm(
      `Mark this order as ${status}?`
    );

    if (!confirmed) return;

    const token = getSessionId();

    try {
      setUpdating(true);
      setError("");
      setMessage("");

      await updateAdminOrderStatus(id, status);

      if (getSessionId() !== token) return;

      setMessage(`Order marked as ${status} successfully.`);
      setReload(v => v + 1);

    } catch (err) {
      if (getSessionId() === token) {
        setError(err.message);
      }
    } finally {
      setUpdating(false);
    }
  }

  if (loading) {
    return (
      <div className="vao-empty">
        Loading order details...
      </div>
    );
  }

  if (!order) {
    return (
      <div className="vao-empty">
        <p>{error || "Order not found."}</p>
        <Link to="/admin/orders">← Back to Orders</Link>
      </div>
    );
  }

  const address = order.address || {};
  const amount = order.amountBreakup;

  const canUpdate =
    order.paymentStatus === "paid" &&
    order.stockStatus === "committed" &&
    Boolean(nextStatus[order.status]);

  const isClosed = ["cancelled", "refunded"]
    .includes(order.status);

  const currentStage = stages.indexOf(order.status);

  return (
    <div className="vao-page">
      <div className="admin-page-heading">
        <div>
          <span>ORDER MANAGEMENT</span>
          <h1>Order Details</h1>
          <p>{order.orderNumber}</p>
        </div>

        <Link
          className="vao-button"
          to="/admin/orders"
        >
          ← All Orders
        </Link>
      </div>

      {message && (
        <div className="vao-success">{message}</div>
      )}

      {error && (
        <div className="vao-error" role="alert">
          {error}

          <button
            onClick={() => setReload(v => v + 1)}
          >
            Refresh Order
          </button>
        </div>
      )}

      <section className="vao-panel vao-section">
        <div className="vao-section-header">
          <div>
            <h2>Fulfilment Status</h2>
            <p>Order placed on {formatDate(order.createdAt)}</p>
          </div>

          <span className={`vao-status ${order.status}`}>
            {order.status}
          </span>
        </div>

        {isClosed ? (
          <div className="vao-empty">
            This order has been {order.status}.
          </div>
        ) : (
          <div className="vao-tracking">
            {stages.map((stage, index) => (
              <div
                key={stage}
                className={`vao-step ${
                  index <= currentStage ? "complete" : ""
                }`}
              >
                <div>
                  {index <= currentStage ? "✓" : index + 1}
                </div>

                <span>{stage}</span>
              </div>
            ))}
          </div>
        )}

        {canUpdate && (
          <button
            className="admin-primary"
            disabled={updating || loading}
            onClick={handleStatusUpdate}
          >
            {updating
              ? "Updating..."
              : `Mark as ${nextStatus[order.status]}`}
          </button>
        )}

        {!canUpdate && !isClosed &&
          order.status !== "delivered" && (
            <p>Awaiting verified payment.</p>
          )}
      </section>

      <div className="vao-details-grid">
        <div>
          <section className="vao-panel vao-section">
            <h2>Ordered Products</h2>

            {order.items.map((item, index) => (
              <div className="vao-product" key={index}>
                <img src={item.image} alt={item.name} />

                <div>
                  <h3>{item.name}</h3>
                  <p>Size: {item.size}</p>
                  <p>Quantity: {item.quantity}</p>
                  <p>Unit price: {money(item.price)}</p>
                </div>

                <strong>{money(item.lineTotal)}</strong>
              </div>
            ))}
          </section>

          <section className="vao-panel vao-section">
            <h2>Order Timeline</h2>

            <div className="vao-timeline">
              {[...(order.timeline || [])]
                .reverse()
                .map((event, index) => (
                  <div className="vao-event" key={index}>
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
          <section className="vao-panel vao-section">
            <h2>Customer Information</h2>

            <div className="vao-info">
              <strong>
                {order.userId?.name || address.fullName}
              </strong>
              <p>{order.userId?.email}</p>
              <p>{address.phone}</p>
            </div>

            <hr />

            <h2>Delivery Address</h2>

            <div className="vao-info">
              <strong>{address.fullName}</strong>
              <p>{address.addressLine1}</p>
              <p>{address.addressLine2}</p>
              <p>{address.landmark}</p>
              <p>
                {address.city}, {address.state}
                {" - "}{address.pincode}
              </p>
              <p>{address.country}</p>
            </div>
          </section>

          <section className="vao-panel vao-section">
            <h2>Payment Information</h2>

            {[
              ["Subtotal", money(amount.subtotal)],
              ["Discount", `-${money(amount.discount || 0)}`],
              ["Shipping", amount.shipping
                ? money(amount.shipping)
                : "FREE"],
              ["Additional Tax", money(amount.tax || 0)]
            ].map(([label, value]) => (
              <div className="vao-price" key={label}>
                <span>{label}</span>
                <strong>{value}</strong>
              </div>
            ))}

            <div className="vao-price vao-total">
              <strong>Total</strong>
              <strong>{money(amount.total)}</strong>
            </div>

            <div className="vao-info">
              <p>Method: Razorpay</p>
              <p>Payment: {order.paymentStatus}</p>
              <p>Inventory: {order.stockStatus}</p>

              {order.razorpayOrderId && (
                <p>Razorpay Order: {order.razorpayOrderId}</p>
              )}

              {order.razorpayPaymentId && (
                <p>Payment ID: {order.razorpayPaymentId}</p>
              )}

              <p>
                Confirmation Email:{" "}
                {order.confirmationEmailSent ? "Sent" : "Not sent"}
              </p>
            </div>

            <div className="vao-test-note">
              RAZORPAY TEST MODE
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}