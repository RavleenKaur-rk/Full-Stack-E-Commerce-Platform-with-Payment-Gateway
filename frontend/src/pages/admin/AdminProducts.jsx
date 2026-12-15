import { useEffect, useState } from "react";
import { Link } from "react-router-dom";

import {
  getAdminProducts,
  deactivateAdminProduct,
  restoreAdminProduct
} from "../../utils/adminApi";

import "./AdminManagement.css";

export default function AdminProducts() {
  const [products, setProducts] = useState([]);
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("All");
  const [status, setStatus] = useState("all");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [reload, setReload] = useState(0);

  useEffect(() => {
    const controller = new AbortController();

    setLoading(true);
    setError("");

    getAdminProducts("all", controller.signal)
      .then(data => {
        if (!controller.signal.aborted) {
          setProducts(data.products);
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

  const categories = [
    ...new Set(products.map(product => product.category))
  ].sort();

  const filteredProducts = products.filter(product => {
    const query = search.trim().toLowerCase();

    const matchesSearch = [
      product.name,
      product.productId,
      product.category
    ].some(value =>
      value.toLowerCase().includes(query)
    );

    const matchesCategory =
      category === "All" ||
      product.category === category;

    const matchesStatus =
      status === "all" ||
      (status === "active" && product.isActive) ||
      (status === "inactive" && !product.isActive);

    return (
      matchesSearch &&
      matchesCategory &&
      matchesStatus
    );
  });

  async function handleStatus(product) {
    const action = product.isActive
      ? "deactivate"
      : "restore";

    if (!window.confirm(
      `Are you sure you want to ${action} ${product.name}?`
    )) {
      return;
    }

    setBusy(true);
    setError("");
    setMessage("");

    try {
      const data = product.isActive
        ? await deactivateAdminProduct(product.productId)
        : await restoreAdminProduct(product.productId);

      setMessage(data.message);
      setReload(value => value + 1);

    } catch (error) {
      setError(error.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="admin-management">

      <div className="admin-page-heading">

        <div>
          <span>CATALOGUE MANAGEMENT</span>
          <h1>Products</h1>
          <p>Manage your VELORA product catalogue.</p>
        </div>

        <Link
          to="/admin/products/new"
          className="admin-primary admin-link"
        >
          + Add Product
        </Link>

      </div>

      <div className="admin-management-summary">

        <div>
          <span>Total Products</span>
          <h2>{products.length}</h2>
        </div>

        <div>
          <span>Active Products</span>
          <h2>
            {products.filter(p => p.isActive).length}
          </h2>
        </div>

        <div>
          <span>Inactive Products</span>
          <h2>
            {products.filter(p => !p.isActive).length}
          </h2>
        </div>

      </div>

      {message && (
        <div className="admin-success-message" role="status">
          {message}
        </div>
      )}

      {error && (
        <div className="admin-error-message" role="alert">
          {error}
        </div>
      )}

      <section className="admin-panel">

        <div className="admin-filter-bar">

          <input
            type="search"
            placeholder="Search products..."
            value={search}
            onChange={e => setSearch(e.target.value)}
          />

          <select
            value={category}
            onChange={e => setCategory(e.target.value)}
          >
            <option value="All">All Categories</option>

            {categories.map(item => (
              <option key={item} value={item}>
                {item}
              </option>
            ))}
          </select>

          <select
            value={status}
            onChange={e => setStatus(e.target.value)}
          >
            <option value="all">All Statuses</option>
            <option value="active">Active</option>
            <option value="inactive">Inactive</option>
          </select>

          <button
            className="admin-secondary"
            disabled={busy || loading}
            onClick={() => setReload(value => value + 1)}
          >
            Refresh
          </button>

        </div>

        {loading ? (
          <div className="admin-state">
            Loading products...
          </div>
        ) : (
          <>

            <p>
              Showing {filteredProducts.length} products
            </p>

            <div className="admin-table-wrapper">

              <table className="admin-table">

                <thead>
                  <tr>
                    <th>Product</th>
                    <th>Category</th>
                    <th>Price</th>
                    <th>Stock</th>
                    <th>Status</th>
                    <th>Actions</th>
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
                              {product.productId}
                            </p>
                          </div>

                        </div>
                      </td>

                      <td>{product.category}</td>

                      <td>
                        ₹{product.price.toLocaleString("en-IN")}
                      </td>

                      <td>{product.totalStock}</td>

                      <td>
                        <span className={
                          `admin-status ${
                            product.isActive
                              ? "in-stock"
                              : "out-of-stock"
                          }`
                        }>
                          {product.isActive
                            ? "Active"
                            : "Inactive"}
                        </span>
                      </td>

                      <td>
                        <div className="admin-actions">

                          <Link
                            className="admin-secondary admin-link"
                            to={`/admin/products/${product.productId}/edit`}
                          >
                            Edit
                          </Link>

                          <button
                            disabled={busy}
                            className={
                              product.isActive
                                ? "admin-danger"
                                : "admin-restore"
                            }
                            onClick={() => handleStatus(product)}
                          >
                            {product.isActive
                              ? "Deactivate"
                              : "Restore"}
                          </button>

                        </div>
                      </td>

                    </tr>

                  ))}

                </tbody>

              </table>

            </div>

            {filteredProducts.length === 0 && (
              <div className="admin-state">
                No matching products found.
              </div>
            )}

          </>
        )}

      </section>

    </div>
  );
}