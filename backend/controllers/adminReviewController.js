const Review = require("../models/Review");
const Product = require("../models/Product");
const mongoose = require("mongoose");

function handleError(res, error) {
  console.error("Admin review error:", error.name);

  return res.status(500).json({
    success: false,
    message: "Unable to process review request"
  });
}

// Get all customer reviews
exports.getAdminReviews = async (req, res) => {
  try {
    const { status = "all", productId } = req.query;

    if (!["all", "visible", "hidden"].includes(status)) {
      return res.status(400).json({
        success: false,
        message: "Invalid review status"
      });
    }

    const filter = {};

    if (status === "visible") {
      filter.isVisible = true;
    }

    if (status === "hidden") {
      filter.isVisible = false;
    }

    if (productId !== undefined) {
      if (
        typeof productId !== "string" ||
        productId.length > 100
      ) {
        return res.status(400).json({
          success: false,
          message: "Invalid product ID"
        });
      }

      filter.productId = productId;
    }

    const reviews = await Review.find(filter)
      .populate("userId", "name email")
      .sort({ createdAt: -1 })
      .lean();

    const productIds = [
      ...new Set(reviews.map(review => review.productId))
    ];

    const products = await Product.find({
      productId: { $in: productIds }
    })
      .select("productId name image")
      .lean();

    const productMap = new Map(
      products.map(product => [
        product.productId,
        product
      ])
    );

    const formattedReviews = reviews.map(review => ({
      id: review._id,
      productId: review.productId,
      productName:
        productMap.get(review.productId)?.name ||
        "Unavailable product",
      productImage:
        productMap.get(review.productId)?.image || "",
      customerName: review.userId?.name || "Customer",
      customerEmail: review.userId?.email || "",
      rating: review.rating,
      title: review.title,
      comment: review.comment,
      isVerifiedPurchase: review.isVerifiedPurchase,
      isVisible: review.isVisible,
      createdAt: review.createdAt,
      updatedAt: review.updatedAt
    }));

    const [totalReviews, visibleReviews, hiddenReviews] =
      await Promise.all([
        Review.countDocuments(),
        Review.countDocuments({ isVisible: true }),
        Review.countDocuments({ isVisible: false })
      ]);

    return res.json({
      success: true,
      statistics: {
        totalReviews,
        visibleReviews,
        hiddenReviews
      },
      reviews: formattedReviews
    });

  } catch (error) {
    return handleError(res, error);
  }
};

// Hide or restore a review
exports.updateReviewVisibility = async (req, res) => {
  try {
    const { reviewId } = req.params;
    const { isVisible } = req.body;

    if (
      !mongoose.isValidObjectId(reviewId) ||
      typeof isVisible !== "boolean"
    ) {
      return res.status(400).json({
        success: false,
        message: "Invalid review details"
      });
    }

    const review = await Review.findOneAndUpdate(
      { _id: reviewId },
      {
        $set: { isVisible },
        $inc: { __v: 1 }
      },
      {
        returnDocument: "after",
        runValidators: true
      }
    );

    if (!review) {
      return res.status(404).json({
        success: false,
        message: "Review not found"
      });
    }

    return res.json({
      success: true,
      message: isVisible
        ? "Review restored successfully"
        : "Review hidden successfully",
      review
    });

  } catch (error) {
    return handleError(res, error);
  }
};
