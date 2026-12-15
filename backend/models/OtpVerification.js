const mongoose = require("mongoose");

const otpVerificationSchema = new mongoose.Schema(
  {
    challengeId: {
      type: String,
      required: true,
      unique: true,
      match: /^[a-f0-9]{32}$/
    },

    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true
    },

    destination: {
      type: String,
      required: true,
      trim: true
    },

    method: {
      type: String,
      enum: ["email", "sms"],
      required: true
    },

    purpose: {
      type: String,
      enum: ["signup", "login", "reset-password", "admin-activation"],
      required: true
    },

    otpHash: {
      type: String,
      select: false,
      required: function () {
        return this.method === "email";
      },
      match: /^[a-f0-9]{64}$/
    },

    providerReference: {
      type: String,
      select: false
    },

    attempts: {
      type: Number,
      default: 0,
      min: 0,
      max: 5
    },

    maxAttempts: {
      type: Number,
      default: 5,
      min: 1,
      max: 5
    },

    isUsed: {
      type: Boolean,
      default: false
    },

    status: {
      type: String,
      enum: [
        "pending",
        "active",
        "verified",
        "expired",
        "blocked",
        "invalidated",
        "failed"
      ],
      default: "pending"
    },

    lastSentAt: {
      type: Date,
      default: Date.now
    },

    verifiedAt: {
      type: Date,
      default: null
    },

    expiresAt: {
      type: Date,
      required: true
    }
  },
  {
    timestamps: true
  }
);

// Automatically remove expired OTP records
otpVerificationSchema.index(
  { expiresAt: 1 },
  { expireAfterSeconds: 0 }
);

// Find verification records efficiently
otpVerificationSchema.index({
  userId: 1,
  purpose: 1,
  isUsed: 1
});

// Prevent multiple active or pending OTP challenges
// for the same user and authentication purpose
otpVerificationSchema.index(
  {
    userId: 1,
    purpose: 1
  },
  {
    unique: true,
    partialFilterExpression: {
      status: {
        $in: ["pending", "active"]
      }
    }
  }
);

module.exports = mongoose.model(
  "OtpVerification",
  otpVerificationSchema
);