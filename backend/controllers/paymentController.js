const crypto = require("crypto");

const {
  confirmCapturedPayment
} = require("../services/paymentConfirmationService");

const {
  confirmRefund
} = require("../services/refundService");

const Order = require("../models/Order");

function verifyWebhookSignature(body, signature) {
  const secret = process.env.RAZORPAY_WEBHOOK_SECRET;

  if (
    !secret ||
    !Buffer.isBuffer(body) ||
    typeof signature !== "string" ||
    !/^[a-fA-F0-9]{64}$/.test(signature)
  ) {
    return false;
  }

  const expected = crypto
    .createHmac("sha256", secret)
    .update(body)
    .digest();

  const received = Buffer.from(signature, "hex");

  return crypto.timingSafeEqual(expected, received);
}

const handleWebhook = async (req, res) => {
  const signature = req.headers["x-razorpay-signature"];
  const eventId = req.headers["x-razorpay-event-id"];

  if (!verifyWebhookSignature(req.body, signature)) {
    return res.status(401).json({
      success: false,
      message: "Invalid webhook signature"
    });
  }

  if (
    typeof eventId !== "string" ||
    !eventId ||
    eventId.length > 200
  ) {
    return res.status(400).json({
      success: false,
      message: "Invalid webhook event ID"
    });
  }

  let event;

  try {
    event = JSON.parse(req.body.toString("utf8"));

    if (!event || typeof event.event !== "string") {
      throw new Error("Invalid event");
    }

  } catch {
    return res.status(400).json({
      success: false,
      message: "Invalid webhook payload"
    });
  }

  try {

    // Successful payment

    if (event.event === "payment.captured") {
      const payment = event.payload?.payment?.entity;

      await confirmCapturedPayment(
        payment,
        eventId,
        event.event
      );
    }

    // Successful refund

    else if (event.event === "refund.processed") {
      const refund = event.payload?.refund?.entity;

      await confirmRefund(refund);
    }

    // Failed refund

    else if (event.event === "refund.failed") {
      const refund = event.payload?.refund?.entity;

      if (
        !refund ||
        typeof refund.id !== "string" ||
        typeof refund.payment_id !== "string" ||
        refund.status !== "failed"
      ) {
        throw new Error("INVALID_REFUND");
      }

      await Order.updateOne(
        {
          razorpayPaymentId: refund.payment_id,
          razorpayRefundId: refund.id,
          paymentStatus: "refund_pending",
          refundStatus: { $ne: "failed" },
          "amountBreakup.total": refund.amount / 100
        },
        {
          $set: {
            refundStatus: "failed"
          },

          $push: {
            timeline: {
              status: "refund_failed",
              message: "Refund requires administrator review",
              timestamp: new Date()
            }
          },

          $inc: { __v: 1 }
        }
      );
    }

    return res.status(200).json({
      success: true,
      message: "Webhook processed"
    });

  } catch (error) {

    if (
      ["INVALID_PAYMENT", "INVALID_REFUND"]
        .includes(error.message)
    ) {
      return res.status(400).json({
        success: false,
        message: "Invalid webhook entity"
      });
    }

    console.error(
      "Webhook processing failed:",
      error.message
    );

    return res.status(500).json({
      success: false,
      message: "Webhook processing requires retry"
    });
  }
};

module.exports = {
  handleWebhook
};