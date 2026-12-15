const express = require("express");
const rateLimit = require("express-rate-limit");

const protect = require("../middleware/authMiddleware");

const {
  getProductReviews,
  checkReviewEligibility,
  createReview,
  updateReview,
  deleteReview
} = require("../controllers/reviewController");

const router = express.Router();

const reviewLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 30,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    message: "Too many review requests. Please try again later."
  }
});

// Public product reviews
router.get(
  "/product/:productId",
  getProductReviews
);

// Protected customer routes
router.get(
  "/product/:productId/eligibility",
  protect,
  checkReviewEligibility
);

router.post(
  "/product/:productId",
  protect,
  reviewLimiter,
  createReview
);

router.patch(
  "/:reviewId",
  protect,
  reviewLimiter,
  updateReview
);

router.delete(
  "/:reviewId",
  protect,
  reviewLimiter,
  deleteReview
);

module.exports = router;
