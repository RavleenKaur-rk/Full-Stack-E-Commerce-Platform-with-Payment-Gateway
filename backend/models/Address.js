const mongoose = require("mongoose");

const addressSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true
    },

    fullName: {
      type: String,
      required: true,
      trim: true,
      maxlength: 100
    },

    phone: {
      type: String,
      required: true,
      match: /^[6-9]\d{9}$/
    },

    addressLine1: {
      type: String,
      required: true,
      trim: true,
      maxlength: 200
    },

    addressLine2: {
      type: String,
      trim: true,
      maxlength: 200,
      default: ""
    },

    landmark: {
      type: String,
      trim: true,
      maxlength: 100,
      default: ""
    },

    city: {
      type: String,
      required: true,
      trim: true,
      maxlength: 100
    },

    state: {
      type: String,
      required: true,
      trim: true,
      maxlength: 100
    },

    pincode: {
      type: String,
      required: true,
      match: /^[1-9]\d{5}$/
    },

    country: {
      type: String,
      enum: ["India"],
      default: "India"
    },

    addressType: {
      type: String,
      enum: ["Home", "Work", "Other"],
      default: "Home"
    }
  },
  {
    timestamps: true
  }
);

module.exports = mongoose.model("Address", addressSchema);