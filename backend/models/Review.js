const mongoose = require("mongoose");

const reviewSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true
    },

    productId: {
      type: String,
      required: true,
      trim: true
    },

    orderId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Order",
      required: true
    },

    rating: {
      type: Number,
      required: true,
      min: 1,
      max: 5,
      validate: Number.isInteger
    },

    title: {
      type: String,
      trim: true,
      maxlength: 100,
      default: ""
    },

    comment: {
      type: String,
      required: true,
      trim: true,
      minlength: 5,
      maxlength: 1000
    },

    isVerifiedPurchase: {
      type: Boolean,
      default: false
    },

    isVisible: {
      type: Boolean,
      default: true
    }
  },
  {
    timestamps: true,
    optimisticConcurrency: true
  }
);

reviewSchema.index(
  { userId: 1, productId: 1 },
  { unique: true }
);

reviewSchema.index({
  productId: 1,
  isVisible: 1,
  createdAt: -1
});

module.exports = mongoose.model(
  "Review",
  reviewSchema
);
