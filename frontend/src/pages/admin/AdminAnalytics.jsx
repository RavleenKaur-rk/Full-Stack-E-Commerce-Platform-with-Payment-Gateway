
import { useEffect, useState } from "react";
import { getAdminAnalytics } from "../../utils/adminApi";
import "./AdminAnalytics.css";

const money = value =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0
  }).format(value || 0);

export default function AdminAnalytics() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [refresh, setRefresh] = useState(0);

  useEffect(() => {
    const controller = new AbortController();

    setLoading(true);
    setError("");

    getAdminAnalytics(controller.signal)
      .then(result => {
        if (!controller.signal.aborted) {
          setData(result);
        }
      })
      .catch(error => {
        if (!controller.signal.aborted) {
          setError(error.message);
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      });

    return () => controller.abort();
  }, [refresh]);

  const summary = data?.summary || {};
  const refunds = data?.refundStatistics || {};
  const sales = data?.salesTrend || [];
  const distribution = data?.orderDistribution || [];
  const products = data?.topProducts || [];

  const maxRevenue = Math.max(
    1,
    ...sales.map(day => day.revenue)
  );

  const cards = [
    ["Gross Revenue", money(summary.grossRevenue)],
    ["Net Revenue", money(summary.netRevenue)],
    ["Total Refunds", money(summary.totalRefunds)],
    ["Pending Refunds", money(summary.pendingRefunds)],
    ["Total Orders", summary.totalOrders || 0],
    ["Successful Orders", summary.successfulOrders || 0],
    ["Registered Customers", summary.totalCustomers || 0],
    ["Products Sold", summary.productsSold || 0]
  ];

  const refundCards = [
    ["Total Requests", refunds.totalRequests || 0],
    ["Requested", refunds.requested || 0],
    ["Processing", refunds.processing || 0],
    ["Processed", refunds.processed || 0],
    ["Failed", refunds.failed || 0],
    [
      "Verification Required",
      refunds.verificationRequired || 0
    ]
  ];

  return (
    <div className="va-page">

      <div className="va-heading">
        <div>
          <span className="va-eyebrow">
            BUSINESS INTELLIGENCE
          </span>

          <h1>Sales Analytics</h1>

          <p>
            Monitor store performance, revenue and
            customer activity.
          </p>
        </div>

        <button
          className="va-refresh"
          disabled={loading}
          onClick={() => setRefresh(value => value + 1)}
        >
          ↻ Refresh Analytics
        </button>
      </div>

      {loading ? (
        <div className="va-panel">
          Loading analytics...
        </div>
      ) : error ? (
        <div className="va-error">{error}</div>
      ) : (
        <>
          <div className="va-notice">
            TEST MODE — All financial figures represent
            simulated transactions.
          </div>

          {/* Main business statistics */}

          <div className="va-cards">
            {cards.map(([label, value]) => (
              <div className="va-card" key={label}>
                <p>{label}</p>
                <h2>{value}</h2>
              </div>
            ))}
          </div>

          {/* Refund analytics */}

          <section className="va-refund-section">
            <div className="va-section-heading">
              <div>
                <span className="va-eyebrow">
                  PAYMENT MANAGEMENT
                </span>
                <h2>Refund Analytics</h2>
                <p>
                  Monitor customer refund requests and
                  their processing status.
                </p>
              </div>
            </div>

            <div className="va-cards va-refund-cards">
              {refundCards.map(([label, value]) => (
                <div
                  className="va-card va-refund-card"
                  key={label}
                >
                  <p>{label}</p>
                  <h2>{value}</h2>
                </div>
              ))}
            </div>
          </section>

          {/* Sales and order charts */}

          <div className="va-chart-grid">

            <section className="va-panel">
              <h2>Sales Overview</h2>
              <p>Captured payments — Last 30 days</p>

              {sales.length === 0 ? (
                <div className="va-empty">
                  No sales recorded yet.
                </div>
              ) : (
                <div className="va-sales-chart">
                  {sales.map(day => (
                    <div
                      className="va-chart-column"
                      key={day._id}
                    >
                      <span className="va-bar-value">
                        {money(day.revenue)}
                      </span>

                      <div className="va-bar-track">
                        <div
                          className="va-sales-bar"
                          style={{
                            height: `${
                              day.revenue / maxRevenue * 100
                            }%`
                          }}
                        />
                      </div>

                      <small>{day._id.slice(5)}</small>
                    </div>
                  ))}
                </div>
              )}
            </section>

            <section className="va-panel">
              <h2>Order Distribution</h2>
              <p>Orders by fulfilment status</p>

              {distribution.length === 0 && (
                <div className="va-empty">
                  No orders available.
                </div>
              )}

              {distribution.map(item => {
                const percent = summary.totalOrders
                  ? item.count / summary.totalOrders * 100
                  : 0;

                return (
                  <div
                    className="va-distribution"
                    key={item._id}
                  >
                    <div className="va-distribution-label">
                      <span>{item._id}</span>
                      <strong>{item.count}</strong>
                    </div>

                    <div className="va-progress">
                      <div
                        style={{ width: `${percent}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </section>

          </div>

          {/* Best-selling products */}

          <section className="va-panel">
            <h2>Best-selling Products</h2>
            <p>Based on non-refunded paid orders</p>

            {products.length === 0 ? (
              <div className="va-empty">
                No eligible product sales recorded yet.
              </div>
            ) : (
              <div className="va-table-wrapper">
                <table className="va-table">
                  <thead>
                    <tr>
                      <th>Rank</th>
                      <th>Product</th>
                      <th>Units Sold</th>
                      <th>Product Revenue</th>
                    </tr>
                  </thead>

                  <tbody>
                    {products.map((product, index) => (
                      <tr key={product._id}>
                        <td>#{index + 1}</td>

                        <td>
                          <div className="va-product">
                            <img
                              src={product.image}
                              alt={product.name}
                            />
                            <span>{product.name}</span>
                          </div>
                        </td>

                        <td>{product.quantity}</td>
                        <td>{money(product.revenue)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
}
