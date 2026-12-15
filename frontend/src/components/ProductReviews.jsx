import { useEffect, useState } from "react";
import { Link } from "react-router-dom";

import { getToken } from "../utils/auth";

import {
  getProductReviews,
  getReviewEligibility,
  createReview,
  updateReview,
  deleteReview
} from "../utils/reviewApi";

import ProductRating from "./ProductRating";
import "./ProductReviews.css";

function ProductReviews({ productId, onRatingChange }) {
  const [data, setData] = useState(null);
  const [eligibility, setEligibility] = useState(null);
  const [token, setToken] = useState(getToken());
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [reload, setReload] = useState(0);

  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [rating, setRating] = useState(5);
  const [title, setTitle] = useState("");
  const [comment, setComment] = useState("");

  useEffect(() => {
    function refreshAuth() {
      setToken(getToken());
    }

    window.addEventListener("authUpdated", refreshAuth);

    return () => {
      window.removeEventListener(
        "authUpdated",
        refreshAuth
      );
    };
  }, []);

  useEffect(() => {
    const controller = new AbortController();

    setLoading(true);
    setError("");
    setEligibility(null);
    setShowForm(false);

    async function loadReviews() {
      try {
        const reviews = await getProductReviews(
          productId,
          controller.signal
        );

        if (controller.signal.aborted) return;

        setData(reviews);

        onRatingChange?.({
          averageRating: reviews.averageRating,
          totalReviews: reviews.totalReviews
        });

        if (token) {
          const result = await getReviewEligibility(
            productId,
            controller.signal
          );

          if (!controller.signal.aborted) {
            setEligibility(result);
          }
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
    }

    loadReviews();

    return () => controller.abort();

  }, [productId, token, reload, onRatingChange]);

  function openForm(review = null) {
    setEditingId(review?._id || null);
    setRating(review?.rating || 5);
    setTitle(review?.title || "");
    setComment(review?.comment || "");
    setError("");
    setMessage("");
    setShowForm(true);
  }

  async function handleSubmit(event) {
    event.preventDefault();

    if (busy) return;

    if (comment.trim().length < 5) {
      setError("Please write at least 5 characters.");
      return;
    }

    setBusy(true);
    setError("");
    setMessage("");

    try {
      const payload = {
        rating,
        title: title.trim(),
        comment: comment.trim()
      };

      if (editingId) {
        await updateReview(editingId, payload);
      } else {
        await createReview(productId, payload);
      }

      setMessage(
        editingId
          ? "Your review has been updated."
          : "Thank you for sharing your experience."
      );

      setShowForm(false);
      setReload(value => value + 1);

    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function handleDelete() {
    if (busy || !eligibility?.existingReview) return;

    if (!window.confirm("Delete your review?")) return;

    setBusy(true);
    setError("");
    setMessage("");

    try {
      await deleteReview(
        eligibility.existingReview._id
      );

      setShowForm(false);
      setMessage("Your review has been deleted.");
      setReload(value => value + 1);

    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  const existingReview = eligibility?.existingReview;
  const totalReviews = data?.totalReviews || 0;

  return (
    <section className="velora-reviews" id="reviews">

      <div className="reviews-heading">
        <span>THE VELORA EXPERIENCE</span>
        <h2>Customer Reviews</h2>
        <p>Real experiences from verified customers.</p>
      </div>

      {loading && <p>Loading reviews...</p>}

      {error && (
        <p className="review-error" role="alert">
          {error}
        </p>
      )}

      {message && (
        <p className="review-success" role="status">
          {message}
        </p>
      )}

      {!loading && data && (
        <>
          <div className="reviews-summary">

            <div className="reviews-average">
              <h3>
                {totalReviews
                  ? data.averageRating.toFixed(1)
                  : "—"}
                <small> / 5</small>
              </h3>

              <ProductRating
                averageRating={data.averageRating}
                totalReviews={totalReviews}
              />
            </div>

            <div className="reviews-distribution">
              {[5, 4, 3, 2, 1].map(star => {
                const count =
                  data.ratingDistribution?.[star] || 0;

                const percentage = totalReviews
                  ? count / totalReviews * 100
                  : 0;

                return (
                  <div
                    className="review-distribution-row"
                    key={star}
                  >
                    <span>{star} ★</span>

                    <div className="review-progress">
                      <div
                        style={{
                          width: `${percentage}%`
                        }}
                      />
                    </div>

                    <span>{count}</span>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="review-actions">

            {!token ? (
              <p>
                <Link to="/login">Login</Link>
                {" "}to review your purchases.
              </p>
            ) : existingReview ? (
              existingReview.isVisible ? (
                <>
                  <p>You have reviewed this product.</p>

                  <button
                    disabled={busy}
                    onClick={() => openForm(existingReview)}
                  >
                    EDIT REVIEW
                  </button>

                  <button
                    className="review-outline"
                    disabled={busy}
                    onClick={handleDelete}
                  >
                    DELETE REVIEW
                  </button>
                </>
              ) : (
                <p>Your review is currently hidden.</p>
              )
            ) : eligibility?.canReview ? (
              <>
                <p>Share your experience with this product.</p>

                <button
                  disabled={busy}
                  onClick={() => openForm()}
                >
                  WRITE A REVIEW
                </button>
              </>
            ) : (
              <p>
                Only customers with a delivered purchase
                can review this product.
              </p>
            )}

          </div>

          {showForm && (
            <form
              className="review-form"
              onSubmit={handleSubmit}
            >
              <h3>
                {editingId
                  ? "Edit your review"
                  : "Write a review"}
              </h3>

              <label>Your rating</label>

              <div className="review-star-picker">
                {[1, 2, 3, 4, 5].map(star => (
                  <button
                    type="button"
                    key={star}
                    disabled={busy}
                    aria-label={`${star} stars`}
                    aria-pressed={rating === star}
                    className={
                      star <= rating ? "selected" : ""
                    }
                    onClick={() => setRating(star)}
                  >
                    ★
                  </button>
                ))}
              </div>

              <label htmlFor="review-title">
                Review title (optional)
              </label>

              <input
                id="review-title"
                value={title}
                maxLength={100}
                disabled={busy}
                onChange={e => setTitle(e.target.value)}
                placeholder="Summarise your experience"
              />

              <label htmlFor="review-comment">
                Your review
              </label>

              <textarea
                id="review-comment"
                value={comment}
                minLength={5}
                maxLength={1000}
                rows={5}
                required
                disabled={busy}
                onChange={e => setComment(e.target.value)}
                placeholder="Tell us about the quality, fit and comfort..."
              />

              <small>{comment.length}/1000</small>

              <div className="review-form-buttons">
                <button type="submit" disabled={busy}>
                  {busy ? "SAVING..." : "SUBMIT REVIEW"}
                </button>

                <button
                  type="button"
                  className="review-outline"
                  disabled={busy}
                  onClick={() => setShowForm(false)}
                >
                  CANCEL
                </button>
              </div>
            </form>
          )}

          <div className="reviews-list">

            {totalReviews === 0 && (
              <div className="reviews-empty">
                <h3>No reviews yet</h3>
                <p>
                  Be the first verified customer
                  to share your experience.
                </p>
              </div>
            )}

            {(data.reviews || []).map(review => (
              <article
                className="customer-review"
                key={review.id}
              >
                <div className="customer-review-header">

                  <strong>{review.customerName}</strong>

                  {review.isVerifiedPurchase && (
                    <span className="verified-purchase">
                      ✓ Verified Purchase
                    </span>
                  )}

                  <time dateTime={review.createdAt}>
                    {new Date(
                      review.createdAt
                    ).toLocaleDateString("en-IN", {
                      day: "numeric",
                      month: "short",
                      year: "numeric"
                    })}
                  </time>

                </div>

                <div
                  className="customer-review-stars"
                  aria-label={`${review.rating} out of 5 stars`}
                >
                  {"★".repeat(review.rating)}
                  {"☆".repeat(5 - review.rating)}
                </div>

                {review.title && <h4>{review.title}</h4>}

                <p>{review.comment}</p>

              </article>
            ))}

          </div>
        </>
      )}

    </section>
  );
}

export default ProductReviews;
