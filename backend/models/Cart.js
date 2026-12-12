const mongoose = require("mongoose");

const cartItemSchema = new mongoose.Schema(
  {
    productId: {
      type: String,
      required: true,
      trim: true,
      maxlength: 100
    },

    size: {
      type: String,
      required: true,
      trim: true,
      maxlength: 30
    },

    quantity: {
      type: Number,
      required: true,
      default: 1,
      min: 1,
      max: 99,
      validate: Number.isInteger
    }
  },
  { _id: false }
);

const cartSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      unique: true
    },

    items: {
      type: [cartItemSchema],
      default: []
    }
  },
  {
    timestamps: true,
    optimisticConcurrency: true
  }
);

module.exports = mongoose.model("Cart", cartSchema);