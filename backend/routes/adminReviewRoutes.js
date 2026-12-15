const express = require("express");

const protect = require("../middleware/authMiddleware");
const adminOnly = require("../middleware/adminMiddleware");

const {
  getAdminReviews,
  updateReviewVisibility
} = require("../controllers/adminReviewController");

const router = express.Router();

router.use(protect, adminOnly);

router.get("/", getAdminReviews);

router.patch(
  "/:reviewId/visibility",
  updateReviewVisibility
);

module.exports = router;
