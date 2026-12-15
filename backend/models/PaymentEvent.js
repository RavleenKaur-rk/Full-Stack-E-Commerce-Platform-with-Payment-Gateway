const mongoose = require("mongoose");

const paymentEventSchema = new mongoose.Schema(
  {
    eventId: {
      type: String,
      required: true,
      unique: true
    },

    eventType: {
      type: String,
      required: true
    },

    razorpayOrderId: String,

    razorpayPaymentId: String,

    processedAt: {
      type: Date,
      default: Date.now
    }
  },
  {
    timestamps: true
  }
);

module.exports = mongoose.model(
  "PaymentEvent",
  paymentEventSchema
);