import "./ProductRating.css";

function ProductRating({
  averageRating = 0,
  totalReviews = 0
}) {
  const rating = Math.max(
    0,
    Math.min(5, Number(averageRating) || 0)
  );

  return (
    <div className="velora-product-rating">

      <span
        className="velora-rating-stars"
        role="img"
        aria-label={`${rating} out of 5 stars`}
      >
        ★★★★★

        <span
          className="velora-rating-filled"
          style={{ width: `${rating * 20}%` }}
          aria-hidden="true"
        >
          ★★★★★
        </span>
      </span>

      {totalReviews > 0 ? (
        <>
          <span className="velora-rating-value">
            {rating.toFixed(1)}
          </span>

          <span className="velora-rating-count">
            ({totalReviews} {totalReviews === 1
              ? "review"
              : "reviews"})
          </span>
        </>
      ) : (
        <span className="velora-rating-count">
          No reviews yet
        </span>
      )}

    </div>
  );
}

export default ProductRating;
