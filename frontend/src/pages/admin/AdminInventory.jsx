import { useEffect, useState } from "react";

import {
  getAdminInventory,
  updateAdminInventory
} from "../../utils/adminApi";

import "./AdminManagement.css";

export default function AdminInventory() {
  const [products, setProducts] = useState([]);
  const [summary, setSummary] = useState(null);
  const [threshold, setThreshold] = useState(5);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("all");
  const [editing, setEditing] = useState(null);
  const [stock, setStock] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [reload, setReload] = useState(0);

  useEffect(() => {
    const controller = new AbortController();

    setLoading(true);
    setError("");

    getAdminInventory(controller.signal)
      .then(data => {
        if (!controller.signal.aborted) {
          setProducts(data.inventory);
          setSummary(data.summary);
          setThreshold(data.lowStockThreshold);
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
  }, [reload]);

  const filteredProducts = products.filter(product => {
    const query = search.trim().toLowerCase();

    const matchesSearch = [
      product.name,
      product.productId,
      product.category
    ].some(value =>
      value.toLowerCase().includes(query)
    );

    return matchesSearch && (
      filter === "all" ||
      product.status === filter
    );
  });

  function startEditing(product) {
    setEditing(product);
    setStock(
      product.inventory.map(item => ({
        size: item.size,
        stock: String(item.stock)
      }))
    );
    setError("");
    setMessage("");
  }

  function changeStock(index, value) {
    setStock(previous =>
      previous.map((item, i) =>
        i === index
          ? { ...item, stock: value }
          : item
      )
    );
  }

  async function saveStock(event) {
    event.preventDefault();

    if (!editing || saving) return;

    setError("");

    const invalid = stock.some(item =>
      item.stock.trim() === "" ||
      !Number.isSafeInteger(Number(item.stock)) ||
      Number(item.stock) < 0 ||
      Number(item.stock) > 1000000
    );

    if (invalid) {
      setError(
        "Stock must be a whole number between 0 and 1,000,000."
      );
      return;
    }

    const changes = stock
      .map(item => ({
        size: item.size,
        stock: Number(item.stock)
      }))
      .filter(item =>
        editing.inventory.find(
          original => original.size === item.size
        ).stock !== item.stock
      );

    if (changes.length === 0) {
      setEditing(null);
      return;
    }

    setSaving(true);

    try {
      const data = await updateAdminInventory(
        editing.productId,
        changes
      );

      setMessage(data.message);
      setEditing(null);
      setReload(value => value + 1);

    } catch (error) {
      setError(error.message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="admin-management">

      <div className="admin-page-heading">

        <div>
          <span>STOCK MANAGEMENT</span>
          <h1>Inventory</h1>
          <p>Monitor and update size-wise product stock.</p>
        </div>

        <button
          className="admin-primary"
          disabled={saving || Boolean(editing) || loading}
          onClick={() => setReload(value => value + 1)}
        >
          ↻ Refresh Inventory
        </button>

      </div>

      {summary && (
        <div className="admin-management-summary">

          <div>
            <span>Total Units</span>
            <h2>{summary.totalUnits.toLocaleString("en-IN")}</h2>
          </div>

          <div>
            <span>Low Stock Products</span>
            <h2>{summary.lowStock}</h2>
          </div>

          <div>
            <span>Out of Stock Products</span>
            <h2>{summary.outOfStock}</h2>
          </div>

        </div>
      )}

      {message && (
        <div className="admin-success-message" role="status">
          {message}
        </div>
      )}

      {error && !editing && (
        <div className="admin-error-message" role="alert">
          {error}
        </div>
      )}

      <section className="admin-panel">

        <div className="admin-filter-bar">

          <input
            type="search"
            placeholder="Search inventory..."
            value={search}
            onChange={e => setSearch(e.target.value)}
          />

          <select
            value={filter}
            onChange={e => setFilter(e.target.value)}
          >
            <option value="all">All Stock Statuses</option>
            <option value="in-stock">In Stock</option>
            <option value="low-stock">Low Stock</option>
            <option value="out-of-stock">Out of Stock</option>
          </select>

        </div>

        <p>
          Low-stock threshold: {threshold} units per size.
        </p>

        {loading ? (
          <div className="admin-state">
            Loading inventory...
          </div>
        ) : (
          <div className="admin-table-wrapper">

            <table className="admin-table">

              <thead>
                <tr>
                  <th>Product</th>
                  <th>Size-wise Stock</th>
                  <th>Total Units</th>
                  <th>Status</th>
                  <th>Action</th>
                </tr>
              </thead>

              <tbody>

                {filteredProducts.map(product => (

                  <tr key={product.productId}>

                    <td>
                      <div className="admin-table-product">

                        <img
                          src={product.image}
                          alt={product.name}
                        />

                        <div>
                          <strong>{product.name}</strong>
                          <p className="admin-product-id">
                            {product.category}
                          </p>
                        </div>

                      </div>
                    </td>

                    <td>
                      <div className="admin-size-stock">

                        {product.inventory.map(item => (

                          <span
                            key={item.size}
                            className={
                              item.stock === 0
                                ? "stock-empty"
                                : item.stock <= threshold
                                  ? "stock-low"
                                  : ""
                            }
                          >
                            {item.size}: {item.stock}
                          </span>

                        ))}

                      </div>
                    </td>

                    <td>{product.totalStock}</td>

                    <td>
                      <span className={`admin-status ${product.status}`}>
                        {product.status.replaceAll("-", " ")}
                      </span>
                    </td>

                    <td>
                      <button
                        className="admin-secondary"
                        onClick={() => startEditing(product)}
                      >
                        Edit Stock
                      </button>
                    </td>

                  </tr>

                ))}

              </tbody>

            </table>

            {filteredProducts.length === 0 && (
              <div className="admin-state">
                No matching inventory found.
              </div>
            )}

          </div>
        )}

      </section>

      {editing && (
        <div className="admin-modal-overlay">

          <form
            className="admin-modal"
            onSubmit={saveStock}
            role="dialog"
            aria-modal="true"
            aria-labelledby="stock-modal-title"
          >

            <h2 id="stock-modal-title">Update Inventory</h2>

            <p>{editing.name}</p>

            {error && (
              <div className="admin-error-message" role="alert">
                {error}
              </div>
            )}

            <div className="admin-form-grid">

              {stock.map((item, index) => (

                <label key={item.size}>

                  Size: {item.size}

                  <input
                    type="number"
                    required
                    min="0"
                    max="1000000"
                    step="1"
                    disabled={saving}
                    value={item.stock}
                    onChange={e =>
                      changeStock(index, e.target.value)
                    }
                  />

                </label>

              ))}

            </div>

            <div className="admin-stock-total">
              Total Units:
              <strong>
                {stock.reduce(
                  (total, item) =>
                    total + (Number(item.stock) || 0),
                  0
                )}
              </strong>
            </div>

            <div className="admin-form-actions">

              <button
                type="button"
                className="admin-secondary"
                disabled={saving}
                onClick={() => {
                  setEditing(null);
                  setError("");
                }}
              >
                Cancel
              </button>

              <button
                type="submit"
                className="admin-primary"
                disabled={saving}
              >
                {saving ? "Saving..." : "Save Inventory"}
              </button>

            </div>

          </form>

        </div>
      )}

    </div>
  );
}