import { useEffect, useState } from "react";
import { Link } from "react-router-dom";

import {
  getAdminReviews,
  updateReviewVisibility
} from "../../utils/adminReviewApi";

import "./AdminReviews.css";

function AdminReviews() {
  const [reviews, setReviews] = useState([]);
  const [statistics, setStatistics] = useState(null);
  const [status, setStatus] = useState("all");
  const [search, setSearch] = useState("");
  const [rating, setRating] = useState("all");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(null);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [reload, setReload] = useState(0);

  useEffect(() => {
    const controller = new AbortController();

    async function loadReviews() {
      setLoading(true);
      setError("");

      try {
        const data = await getAdminReviews(
          status,
          controller.signal
        );

        if (controller.signal.aborted) return;

        setReviews(data.reviews || []);
        setStatistics(data.statistics);

      } catch (err) {
        if (!controller.signal.aborted) {
          setError(err.message);
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    }

    loadReviews();

    return () => controller.abort();

  }, [status, reload]);

  async function handleVisibility(review) {
    if (busy) return;

    const nextVisibility = !review.isVisible;

    const confirmed = window.confirm(
      nextVisibility
        ? "Restore this review?"
        : "Hide this review from customers?"
    );

    if (!confirmed) return;

    setBusy(review.id);
    setError("");
    setMessage("");

    try {
      const data = await updateReviewVisibility(
        review.id,
        nextVisibility
      );

      setMessage(data.message);
      setReload(value => value + 1);

    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(null);
    }
  }

  const query = search.toLowerCase().trim();

  const filteredReviews = reviews.filter(review => {
    const matchesSearch = [
      review.productName,
      review.productId,
      review.customerName,
      review.customerEmail,
      review.title,
      review.comment
    ].some(value =>
      String(value || "")
        .toLowerCase()
        .includes(query)
    );

    const matchesRating =
      rating === "all" ||
      review.rating === Number(rating);

    return matchesSearch && matchesRating;
  });

  return (
    <section className="admin-reviews-page">

      <header className="ar-heading">
        <div>
          <span>VELORA ADMINISTRATION</span>
          <h1>Review Management</h1>
          <p>
            Monitor customer feedback and moderate
            product reviews.
          </p>
        </div>

        <button
          className="ar-button"
          disabled={loading || Boolean(busy)}
          onClick={() => setReload(value => value + 1)}
        >
          REFRESH
        </button>
      </header>

      <div className="ar-statistics">

        <article className="ar-stat-card">
          <span>Total Reviews</span>
          <strong>{statistics?.totalReviews ?? "—"}</strong>
          <p>All customer feedback</p>
        </article>

        <article className="ar-stat-card">
          <span>Visible Reviews</span>
          <strong>{statistics?.visibleReviews ?? "—"}</strong>
          <p>Published on the website</p>
        </article>

        <article className="ar-stat-card">
          <span>Hidden Reviews</span>
          <strong>{statistics?.hiddenReviews ?? "—"}</strong>
          <p>Removed from public display</p>
        </article>

      </div>

      {error && (
        <div className="ar-error" role="alert">
          {error}
        </div>
      )}

      {message && (
        <div className="ar-success" role="status">
          {message}
        </div>
      )}

      <div className="ar-panel">

        <div className="ar-toolbar">

          <input
            type="search"
            placeholder="Search products, customers or reviews..."
            value={search}
            onChange={e => setSearch(e.target.value)}
          />

          <select
            value={status}
            onChange={e => setStatus(e.target.value)}
            aria-label="Filter review status"
          >
            <option value="all">All Status</option>
            <option value="visible">Visible</option>
            <option value="hidden">Hidden</option>
          </select>

          <select
            value={rating}
            onChange={e => setRating(e.target.value)}
            aria-label="Filter rating"
          >
            <option value="all">All Ratings</option>

            {[5, 4, 3, 2, 1].map(value => (
              <option key={value} value={value}>
                {value} Star{value !== 1 ? "s" : ""}
              </option>
            ))}
          </select>

        </div>

        <div className="ar-results">
          {loading
            ? "Loading reviews..."
            : `${filteredReviews.length} reviews found`}
        </div>

        {!loading && !error && filteredReviews.length === 0 && (
          <div className="ar-empty">
            <span>☆</span>
            <h3>No reviews found</h3>
            <p>
              Customer reviews matching your filters
              will appear here.
            </p>
          </div>
        )}

        {!loading && filteredReviews.length > 0 && (
          <div className="ar-table-wrapper">
            <table className="ar-table">

              <thead>
                <tr>
                  <th>Product</th>
                  <th>Customer</th>
                  <th>Review</th>
                  <th>Status</th>
                  <th>Action</th>
                </tr>
              </thead>

              <tbody>
                {filteredReviews.map(review => (
                  <tr key={review.id}>

                    <td>
                      <div className="ar-product">
                        {review.productImage && (
                          <img
                            src={review.productImage}
                            alt={review.productName}
                            loading="lazy"
                          />
                        )}

                        <div>
                          <Link
                            to={`/products/${encodeURIComponent(review.productId)}`}
                            target="_blank"
                            rel="noopener noreferrer"
                          >
                            {review.productName}
                          </Link>

                          <small>{review.productId}</small>
                        </div>
                      </div>
                    </td>

                    <td>
                      <strong>{review.customerName}</strong>
                      <small>{review.customerEmail}</small>

                      {review.isVerifiedPurchase && (
                        <span className="ar-verified">
                          ✓ Verified Purchase
                        </span>
                      )}
                    </td>

                    <td className="ar-review-content">

                      <div className="ar-stars">
                        {"★".repeat(review.rating)}
                        {"☆".repeat(5 - review.rating)}
                        <span> {review.rating}/5</span>
                      </div>

                      {review.title && (
                        <strong>{review.title}</strong>
                      )}

                      <p>{review.comment}</p>

                      <small>
                        {new Date(
                          review.createdAt
                        ).toLocaleDateString("en-IN")}
                      </small>
                    </td>

                    <td>
                      <span className={
                        `ar-status ${
                          review.isVisible
                            ? "visible"
                            : "hidden"
                        }`
                      }>
                        {review.isVisible
                          ? "Visible"
                          : "Hidden"}
                      </span>
                    </td>

                    <td>
                      <button
                        className={`ar-action ${
                          review.isVisible
                            ? "hide"
                            : "restore"
                        }`}
                        disabled={Boolean(busy)}
                        onClick={() =>
                          handleVisibility(review)
                        }
                      >
                        {busy === review.id
                          ? "Updating..."
                          : review.isVisible
                            ? "Hide"
                            : "Restore"}
                      </button>
                    </td>

                  </tr>
                ))}
              </tbody>

            </table>
          </div>
        )}

      </div>

    </section>
  );
}

export default AdminReviews;
