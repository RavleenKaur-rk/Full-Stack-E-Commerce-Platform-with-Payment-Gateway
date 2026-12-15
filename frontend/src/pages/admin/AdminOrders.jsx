import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { getAdminOrders } from "../../utils/adminApi";
import "./AdminOrders.css";

export const money = amount =>
  `₹${Number(amount).toLocaleString("en-IN")}`;

export const formatDate = date =>
  new Date(date).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric"
  });

export default function AdminOrders() {
  const [orders, setOrders] = useState([]);
  const [summary, setSummary] = useState({});
  const [pagination, setPagination] = useState({
    page: 1,
    pages: 1,
    total: 0
  });

  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("all");
  const [payment, setPayment] = useState("all");
  const [page, setPage] = useState(1);
  const [reload, setReload] = useState(0);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    const controller = new AbortController();

    setLoading(true);
    setError("");

    const timer = setTimeout(async () => {
      try {
        const data = await getAdminOrders(
          { search, status, payment, page },
          controller.signal
        );

        if (!controller.signal.aborted) {
          setOrders(data.orders);
          setSummary(data.summary);
          setPagination(data.pagination);
        }
      } catch (err) {
        if (!controller.signal.aborted) {
          setError(err.message);
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    }, 300);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [search, status, payment, page, reload]);

  const stats = [
    ["Total Orders", summary.totalOrders],
    ["Awaiting Packing", summary.paid],
    ["Packed", summary.packed],
    ["Shipped", summary.shipped],
    ["Delivered", summary.delivered],
    ["Cancelled", summary.cancelled]
  ];

  return (
    <div className="vao-page">
      <div className="admin-page-heading">
        <div>
          <span>ORDER OPERATIONS</span>
          <h1>Order Management</h1>
          <p>Manage customer orders and fulfilment.</p>
        </div>

        <button
          className="admin-primary"
          onClick={() => setReload(v => v + 1)}
        >
          ↻ Refresh Orders
        </button>
      </div>

      <div className="vao-stats">
        {stats.map(([label, value]) => (
          <div className="vao-stat" key={label}>
            <span>{label}</span>
            <h2>{value ?? "—"}</h2>
          </div>
        ))}
      </div>

      <section className="vao-panel">
        <div className="vao-filters">
          <input
            type="search"
            placeholder="Search order, name or email..."
            value={search}
            maxLength={100}
            onChange={e => {
              setSearch(e.target.value);
              setPage(1);
            }}
          />

          <select
            value={status}
            onChange={e => {
              setStatus(e.target.value);
              setPage(1);
            }}
          >
            <option value="all">All Order Statuses</option>
            <option value="created">Created</option>
            <option value="paid">Paid</option>
            <option value="packed">Packed</option>
            <option value="shipped">Shipped</option>
            <option value="delivered">Delivered</option>
            <option value="cancelled">Cancelled</option>
            <option value="refunded">Refunded</option>
          </select>

          <select
            value={payment}
            onChange={e => {
              setPayment(e.target.value);
              setPage(1);
            }}
          >
            <option value="all">All Payments</option>
            <option value="pending">Pending</option>
            <option value="paid">Paid</option>
            <option value="failed">Failed</option>
            <option value="refund_pending">Refund Pending</option>
            <option value="refunded">Refunded</option>
          </select>
        </div>

        {loading ? (
          <div className="vao-empty">Loading orders...</div>
        ) : error ? (
          <div className="vao-empty" role="alert">
            {error}
          </div>
        ) : orders.length === 0 ? (
          <div className="vao-empty">No orders found.</div>
        ) : (
          <>
            <div className="vao-table-wrapper">
              <table className="vao-table">
                <thead>
                  <tr>
                    <th>Order</th>
                    <th>Customer</th>
                    <th>Date</th>
                    <th>Items</th>
                    <th>Total</th>
                    <th>Payment</th>
                    <th>Status</th>
                    <th>Action</th>
                  </tr>
                </thead>

                <tbody>
                  {orders.map(order => (
                    <tr key={order._id}>
                      <td>
                        <strong>
                          #{order.orderNumber.slice(-10)}
                        </strong>
                      </td>

                      <td>
                        <strong>
                          {order.userId?.name ||
                            order.address?.fullName ||
                            "Customer"}
                        </strong>

                        <small>
                          {order.userId?.email}
                        </small>
                      </td>

                      <td>{formatDate(order.createdAt)}</td>

                      <td>
                        {order.items.reduce(
                          (sum, item) => sum + item.quantity,
                          0
                        )}
                      </td>

                      <td>
                        <strong>
                          {money(order.amountBreakup.total)}
                        </strong>
                      </td>

                      <td>
                        <span
                          className={`vao-status ${order.paymentStatus}`}
                        >
                          {order.paymentStatus.replaceAll("_", " ")}
                        </span>
                      </td>

                      <td>
                        <span
                          className={`vao-status ${order.status}`}
                        >
                          {order.status}
                        </span>
                      </td>

                      <td>
                        <Link
                          className="vao-button"
                          to={`/admin/orders/${order._id}`}
                        >
                          View Details
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="vao-pagination">
              <span>
                {pagination.total} orders · Page {page} of{" "}
                {pagination.pages}
              </span>

              <div>
                <button
                  disabled={page <= 1}
                  onClick={() => setPage(v => v - 1)}
                >
                  Previous
                </button>

                <button
                  disabled={page >= pagination.pages}
                  onClick={() => setPage(v => v + 1)}
                >
                  Next
                </button>
              </div>
            </div>
          </>
        )}
      </section>
    </div>
  );
}