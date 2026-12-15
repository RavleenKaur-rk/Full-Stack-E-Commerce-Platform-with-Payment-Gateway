const mongoose = require("mongoose");

const refreshSessionSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true
    },

    tokenHash: {
      type: String,
      required: true,
      unique: true,
      select: false,
      match: /^[a-f0-9]{64}$/
    },

    tokenFamily: {
      type: String,
      required: true,
      index: true
    },

    status: {
      type: String,
      enum: ["active", "rotated", "revoked"],
      default: "active",
      required: true
    },

    expiresAt: {
      type: Date,
      required: true
    },

    lastUsedAt: {
      type: Date,
      default: Date.now
    },

    rotatedAt: {
      type: Date,
      default: null
    },

    revokedAt: {
      type: Date,
      default: null
    },

    revokeReason: {
      type: String,
      default: "",
      maxlength: 100
    },

    userAgent: {
      type: String,
      default: "",
      maxlength: 500
    },

    authVersion: {
      type: Number,
      required: true,
      default: 0,
      min: 0,
      validate: Number.isInteger
    }
  },
  {
    timestamps: true
  }
);

refreshSessionSchema.index(
  { expiresAt: 1 },
  { expireAfterSeconds: 0 }
);

refreshSessionSchema.index({
  userId: 1,
  status: 1
});

refreshSessionSchema.index({
  tokenFamily: 1,
  status: 1
});

module.exports = mongoose.model(
  "RefreshSession",
  refreshSessionSchema
);
