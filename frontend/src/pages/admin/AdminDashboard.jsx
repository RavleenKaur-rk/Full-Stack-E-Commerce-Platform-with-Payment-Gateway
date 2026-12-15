import { useEffect, useState } from "react";
import { getAdminInventory } from "../../utils/adminApi";

export default function AdminDashboard() {

  const [summary, setSummary] = useState(null);
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [reload, setReload] = useState(0);

  useEffect(() => {

    const controller = new AbortController();

    async function loadDashboard() {

      setLoading(true);
      setError("");

      try {

        const data = await getAdminInventory(
          controller.signal
        );

        if (!controller.signal.aborted) {
          setSummary(data.summary);
          setProducts(data.inventory || []);
        }

      } catch (error) {

        if (!controller.signal.aborted) {
          setError(error.message);
        }

      } finally {

        if (!controller.signal.aborted) {
          setLoading(false);
        }

      }

    }

    loadDashboard();

    return () => controller.abort();

  }, [reload]);

  if (loading) {
    return (
      <div className="admin-state">
        Loading dashboard...
      </div>
    );
  }

  if (error || !summary) {
    return (
      <div className="admin-state">

        <h2>Unable to load dashboard</h2>

        <p role="alert">
          {error || "Inventory summary unavailable."}
        </p>

        <button
          className="admin-primary"
          onClick={() => setReload(value => value + 1)}
        >
          Try Again
        </button>

      </div>
    );
  }

  const stats = [
    {
      label: "Active Products",
      value: summary.totalProducts,
      icon: "◇",
      description: "Available catalogue"
    },
    {
      label: "Inventory Units",
      value: summary.totalUnits,
      icon: "▤",
      description: "Total available stock"
    },
    {
      label: "In Stock",
      value: summary.inStock,
      icon: "✓",
      description: "Healthy inventory",
      color: "green"
    },
    {
      label: "Low Stock",
      value: summary.lowStock,
      icon: "!",
      description: "Requires attention",
      color: "orange"
    },
    {
      label: "Out of Stock",
      value: summary.outOfStock,
      icon: "×",
      description: "Requires restocking",
      color: "red"
    }
  ];

  const stockGroups = [
    {
      label: "In Stock",
      value: summary.inStock,
      color: "#527b60"
    },
    {
      label: "Low Stock",
      value: summary.lowStock,
      color: "#c29a52"
    },
    {
      label: "Out of Stock",
      value: summary.outOfStock,
      color: "#b65d5d"
    }
  ];

  const attentionProducts = products.filter(
    product => product.status !== "in-stock"
  );

  return (
    <div className="admin-dashboard">

      <div className="admin-page-heading">

        <div>
          <span>STORE OVERVIEW</span>
          <h1>Dashboard</h1>
          <p>Monitor and manage your VELORA store.</p>
        </div>

        <button
          className="admin-primary"
          onClick={() => setReload(value => value + 1)}
        >
          ↻ Refresh Data
        </button>

      </div>

      <div className="admin-stats-grid">

        {stats.map(stat => (

          <div
            className="admin-stat-card"
            key={stat.label}
          >

            <div className="admin-stat-top">
              <span>{stat.label}</span>

              <div className="admin-stat-icon">
                {stat.icon}
              </div>
            </div>

            <h2 className={stat.color || ""}>
              {Number(stat.value).toLocaleString("en-IN")}
            </h2>

            <p>{stat.description}</p>

          </div>

        ))}

      </div>

      <div className="admin-dashboard-grid">

        <section className="admin-panel">

          <h2>Inventory Overview</h2>
          <p>Current stock distribution across active products.</p>

          <div className="admin-stock-bar">

            {stockGroups.map(group => (

              <div
                key={group.label}
                style={{
                  background: group.color,
                  width: `${
                    summary.totalProducts
                      ? group.value / summary.totalProducts * 100
                      : 0
                  }%`
                }}
              />

            ))}

          </div>

          {stockGroups.map(group => (

            <div
              className="admin-stock-row"
              key={group.label}
            >

              <span>
                <i style={{ background: group.color }} />
                {group.label}
              </span>

              <strong>{group.value} products</strong>

            </div>

          ))}

        </section>

        <section className="admin-panel">

          <h2>Stock Alerts</h2>
          <p>Products requiring inventory attention.</p>

          {attentionProducts.length === 0 ? (

            <div className="admin-healthy">

              <div>✓</div>

              <h3>Inventory is healthy</h3>

              <p>No low-stock or out-of-stock products.</p>

            </div>

          ) : (

            <div className="admin-alert-list">

              {attentionProducts.slice(0, 5).map(product => (

                <div
                  className="admin-alert-item"
                  key={product.productId}
                >

                  <div>
                    <strong>{product.name}</strong>
                    <p>{product.category}</p>
                  </div>

                  <span>
                    {product.totalStock} units
                  </span>

                </div>

              ))}

              {attentionProducts.length > 5 && (
                <p>
                  And {attentionProducts.length - 5} more products.
                </p>
              )}

            </div>

          )}

        </section>

      </div>

      <section className="admin-panel admin-table-panel">

        <h2>Catalogue Overview</h2>
        <p>Current inventory of active products.</p>

        <div className="admin-table-wrapper">

          <table className="admin-table">

            <thead>
              <tr>
                <th>Product</th>
                <th>Category</th>
                <th>Total Stock</th>
                <th>Status</th>
              </tr>
            </thead>

            <tbody>

              {products.slice(0, 8).map(product => (

                <tr key={product.productId}>

                  <td>

                    <div className="admin-table-product">

                      <img
                        src={product.image}
                        alt={product.name}
                      />

                      <span>{product.name}</span>

                    </div>

                  </td>

                  <td>{product.category}</td>

                  <td>{product.totalStock}</td>

                  <td>

                    <span
                      className={`admin-status ${product.status}`}
                    >
                      {product.status.replaceAll("-", " ")}
                    </span>

                  </td>

                </tr>

              ))}

            </tbody>

          </table>

        </div>

        {products.length > 8 && (
          <p className="admin-table-note">
            Showing 8 of {products.length} active products.
          </p>
        )}

      </section>

    </div>
  );
}