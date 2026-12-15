const Review = require("../models/Review");
const Order = require("../models/Order");
const Product = require("../models/Product");

function handleError(res, error) {
  if (error.code === 11000) {
    return res.status(409).json({
      success: false,
      message: "You have already reviewed this product"
    });
  }

  if (error.name === "ValidationError" ||
      error.name === "CastError") {
    return res.status(400).json({
      success: false,
      message: error.message
    });
  }

  if (error.name === "VersionError") {
    return res.status(409).json({
      success: false,
      message: "Please refresh and try again"
    });
  }

  console.error("Review error:", error.name);

  return res.status(500).json({
    success: false,
    message: "Unable to process review"
  });
}

// Get public product reviews
async function getProductReviews(req, res) {
  try {
    const { productId } = req.params;

    const reviews = await Review.find({
      productId,
      isVisible: true
    })
      .populate("userId", "name")
      .sort({ createdAt: -1 })
      .lean();

    const totalReviews = reviews.length;

    const averageRating = totalReviews
      ? Number(
          (
            reviews.reduce(
              (sum, review) => sum + review.rating,
              0
            ) / totalReviews
          ).toFixed(1)
        )
      : 0;

    const ratingDistribution = {
      1: 0,
      2: 0,
      3: 0,
      4: 0,
      5: 0
    };

    reviews.forEach(review => {
      ratingDistribution[review.rating]++;
    });

    const publicReviews = reviews.map(review => ({
      id: review._id,
      customerName: review.userId?.name || "Customer",
      rating: review.rating,
      title: review.title,
      comment: review.comment,
      isVerifiedPurchase: review.isVerifiedPurchase,
      createdAt: review.createdAt,
      updatedAt: review.updatedAt
    }));

    return res.json({
      success: true,
      averageRating,
      totalReviews,
      ratingDistribution,
      reviews: publicReviews
    });

  } catch (error) {
    return handleError(res, error);
  }
}

// Check whether customer can review a product
async function checkReviewEligibility(req, res) {
  try {
    const { productId } = req.params;

    const [order, existingReview] = await Promise.all([
      Order.findOne({
        userId: req.user._id,
        status: "delivered",
        paymentStatus: "paid",
        "items.productId": productId
      }).select("_id"),

      Review.findOne({
        userId: req.user._id,
        productId
      })
    ]);

    return res.json({
      success: true,
      verifiedPurchase: Boolean(order),
      canReview: Boolean(order) && !existingReview,
      existingReview: existingReview || null
    });

  } catch (error) {
    return handleError(res, error);
  }
}

// Create verified purchase review
async function createReview(req, res) {
  try {
    const { productId } = req.params;
    const { rating, title, comment } = req.body;

    if (
      !Number.isInteger(rating) ||
      rating < 1 ||
      rating > 5 ||
      typeof comment !== "string" ||
      (title !== undefined && typeof title !== "string")
    ) {
      return res.status(400).json({
        success: false,
        message: "Invalid review details"
      });
    }

    const product = await Product.findOne({
      productId,
      isActive: true
    }).select("_id");

    if (!product) {
      return res.status(404).json({
        success: false,
        message: "Product not found"
      });
    }

    const order = await Order.findOne({
      userId: req.user._id,
      status: "delivered",
      paymentStatus: "paid",
      "items.productId": productId
    }).sort({ deliveredAt: -1 });

    if (!order) {
      return res.status(403).json({
        success: false,
        message: "Only customers with a delivered purchase can review this product"
      });
    }

    const review = await Review.create({
      userId: req.user._id,
      productId,
      orderId: order._id,
      rating,
      title,
      comment,
      isVerifiedPurchase: true,
      isVisible: true
    });

    return res.status(201).json({
      success: true,
      message: "Review submitted successfully",
      review
    });

  } catch (error) {
    return handleError(res, error);
  }
}

// Update own review
async function updateReview(req, res) {
  try {
    const review = await Review.findOne({
      _id: req.params.reviewId,
      userId: req.user._id,
      isVisible: true
    });

    if (!review) {
      return res.status(404).json({
        success: false,
        message: "Review not found"
      });
    }

    const { rating, title, comment } = req.body;

    if (rating !== undefined) {
      if (!Number.isInteger(rating) ||
          rating < 1 || rating > 5) {
        return res.status(400).json({
          success: false,
          message: "Rating must be between 1 and 5"
        });
      }

      review.rating = rating;
    }

    if (title !== undefined) {
      if (typeof title !== "string") {
        return res.status(400).json({
          success: false,
          message: "Invalid title"
        });
      }

      review.title = title;
    }

    if (comment !== undefined) {
      if (typeof comment !== "string") {
        return res.status(400).json({
          success: false,
          message: "Invalid comment"
        });
      }

      review.comment = comment;
    }

    await review.save();

    return res.json({
      success: true,
      message: "Review updated successfully",
      review
    });

  } catch (error) {
    return handleError(res, error);
  }
}

// Delete own review
async function deleteReview(req, res) {
  try {
    const review = await Review.findOneAndDelete({
      _id: req.params.reviewId,
      userId: req.user._id,
      isVisible: true
    });

    if (!review) {
      return res.status(404).json({
        success: false,
        message: "Review not found"
      });
    }

    return res.json({
      success: true,
      message: "Review deleted successfully"
    });

  } catch (error) {
    return handleError(res, error);
  }
}

module.exports = {
  getProductReviews,
  checkReviewEligibility,
  createReview,
  updateReview,
  deleteReview
};
