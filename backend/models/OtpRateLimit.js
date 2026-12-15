const mongoose = require("mongoose");

const otpRateLimitSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true
    },

    purpose: {
      type: String,
      enum: ["signup", "login", "reset-password", "admin-activation"],
      required: true
    },

    requestCount: {
      type: Number,
      default: 0,
      min: 0
    },

    resendCount: {
      type: Number,
      default: 0,
      min: 0
    },

    failedAttempts: {
      type: Number,
      default: 0,
      min: 0
    },

    lastSentAt: {
      type: Date,
      default: null
    },

    windowStartedAt: {
      type: Date,
      default: Date.now
    },

    lockedUntil: {
      type: Date,
      default: null
    },

    // Logical rate-limit expiry
    expiresAt: {
      type: Date,
      required: true
    },

    // Physical database cleanup time
    deleteAt: {
      type: Date,
      required: true
    }
  },
  {
    timestamps: true
  }
);

// One rate-limit record per user and purpose
otpRateLimitSchema.index(
  {
    userId: 1,
    purpose: 1
  },
  {
    unique: true
  }
);

// Automatically clean up expired records
otpRateLimitSchema.index(
  {
    deleteAt: 1
  },
  {
    expireAfterSeconds: 0
  }
);

module.exports = mongoose.model(
  "OtpRateLimit",
  otpRateLimitSchema
);
