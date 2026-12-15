import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { getMyOrders } from "../utils/checkoutApi";
import { getToken, getSessionId } from "../utils/auth";
import "./Orders.css";

export const money = amount =>
  `₹${Number(amount).toLocaleString("en-IN")}`;

export const formatDate = date =>
  new Date(date).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "long",
    year: "numeric"
  });

export default function MyOrders() {
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [filter, setFilter] = useState("all");

  useEffect(() => {
    let active = true;
    const token = getSessionId();

    getMyOrders()
      .then(data => {
        if (active && getSessionId() === token) {
          setOrders(data);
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
  }, []);

  const filteredOrders = orders.filter(order => {
    if (filter === "all") return true;

    if (filter === "active") {
      return ["created", "paid", "packed", "shipped"]
        .includes(order.status);
    }

    return order.status === filter;
  });

  return (
    <main className="vo-page">
      <header className="vo-heading">
        <span>YOUR VELORA JOURNEY</span>
        <h1>My Orders</h1>
        <p>View, manage and track your purchases.</p>
        <Link to="/account">← Back to My Account</Link>
      </header>

      <div className="vo-filters">
        {[
          ["all", "All Orders"],
          ["active", "Active"],
          ["delivered", "Delivered"],
          ["cancelled", "Cancelled"],
          ["refunded", "Refunded"]
        ].map(([value, label]) => (
          <button
            key={value}
            className={filter === value ? "selected" : ""}
            onClick={() => setFilter(value)}
          >
            {label}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="vo-empty">Loading your orders...</div>
      ) : error ? (
        <div className="vo-empty">{error}</div>
      ) : filteredOrders.length === 0 ? (
        <div className="vo-empty">
          <h2>No orders found</h2>
          <p>Discover your next favourite piece.</p>
          <Link className="vo-button" to="/products">
            EXPLORE COLLECTION
          </Link>
        </div>
      ) : (
        <div className="vo-list">
          {filteredOrders.map(order => (
            <article className="vo-card" key={order._id}>
              <div className="vo-card-header">
                <div>
                  <small>ORDER NUMBER</small>
                  <h3>{order.orderNumber}</h3>
                  <p>{formatDate(order.createdAt)}</p>
                </div>

                <span className={`vo-status ${order.status}`}>
                  {order.status}
                </span>
              </div>

              <div className="vo-items">
                {order.items.map((item, index) => (
                  <div className="vo-item" key={index}>
                    <img
                      src={item.image}
                      alt={item.name}
                      loading="lazy"
                    />

                    <div className="vo-item-info">
                      <h3>{item.name}</h3>
                      <p>
                        Size: {item.size} · Qty: {item.quantity}
                      </p>
                      <strong>{money(item.lineTotal)}</strong>
                    </div>
                  </div>
                ))}
              </div>

              <div className="vo-card-footer">
                <div>
                  <small>ORDER TOTAL</small>
                  <h3>{money(order.amountBreakup.total)}</h3>
                  <p>Payment: {order.paymentStatus}</p>
                </div>

                <Link
                  className="vo-button"
                  to={`/orders/${order._id}`}
                >
                  VIEW ORDER DETAILS →
                </Link>
              </div>
            </article>
          ))}
        </div>
      )}
    </main>
  );
}