
const mongoose = require("mongoose");

const couponSchema = new mongoose.Schema(
  {
    code: {
      type: String,
      required: true,
      unique: true,
      uppercase: true,
      trim: true,
      match: /^[A-Z0-9_-]{3,30}$/
    },

    description: {
      type: String,
      trim: true,
      maxlength: 200,
      default: ""
    },

    discountType: {
      type: String,
      enum: ["percentage", "fixed"],
      required: true
    },

    discountValue: {
      type: Number,
      required: true,
      min: 1,
      validate: {
        validator: function (value) {
          return (
            Number.isSafeInteger(value) &&
            (
              this.discountType !== "percentage" ||
              value <= 100
            )
          );
        },
        message: "Invalid discount value"
      }
    },

    minimumOrderAmount: {
      type: Number,
      default: 0,
      min: 0,
      validate: Number.isSafeInteger
    },

    maximumDiscount: {
      type: Number,
      default: null,
      min: 1,
      validate: {
        validator: value =>
          value === null || Number.isSafeInteger(value)
      }
    },

    startsAt: {
      type: Date,
      default: Date.now
    },

    expiresAt: {
      type: Date,
      required: true,
      validate: {
        validator: function (value) {
          return value > this.startsAt;
        },
        message: "Expiry must be after start date"
      }
    },

    isActive: {
      type: Boolean,
      default: true
    }
  },
  {
    timestamps: true,
    optimisticConcurrency: true
  }
);

module.exports = mongoose.model("Coupon", couponSchema);
