const mongoose = require("mongoose");

const Order = require("../models/Order");
const Product = require("../models/Product");
const razorpay = require("../config/razorpay");

function refundError(message, status = 409) {
  const error = new Error(message);
  error.status = status;
  return error;
}

// Request full order cancellation

async function requestRefund(orderId, userId, reason) {
  const order = await Order.findOneAndUpdate(
    {
      _id: orderId,
      userId,
      status: { $in: ["paid", "packed"] },
      paymentStatus: "paid",
      stockStatus: "committed",
      razorpayPaymentId: { $type: "string" },
      refundRequestedAt: { $exists: false }
    },
    {
      $set: {
        paymentStatus: "refund_pending",
        refundStatus: "requested",
        refundRequestedAt: new Date(),
        refundReason: reason
      },

      $push: {
        timeline: {
          status: "refund_pending",
          message: "Cancellation and refund requested",
          timestamp: new Date()
        }
      },

      $inc: { __v: 1 }
    },
    { new: true }
  );

  if (!order) {
    throw refundError(
      "Order is not eligible for cancellation"
    );
  }

  let refund;

  try {
    refund = await razorpay.payments.refund(
      order.razorpayPaymentId,
      {
        amount: order.amountBreakup.total * 100,
        speed: "normal",
        notes: {
          orderNumber: order.orderNumber,
          reason
        }
      }
    );

    if (
      !refund?.id ||
      refund.payment_id !== order.razorpayPaymentId ||
      refund.amount !== order.amountBreakup.total * 100
    ) {
      throw new Error("REFUND_RESPONSE_MISMATCH");
    }

    await Order.updateOne(
      {
        _id: order._id,
        paymentStatus: "refund_pending"
      },
      {
        $set: {
          razorpayRefundId: refund.id,
          refundStatus:
            refund.status === "failed"
              ? "failed"
              : "processing"
        },
        $inc: { __v: 1 }
      }
    );

    if (refund.status === "processed") {
      await confirmRefund(refund);
    }

    return await Order.findById(order._id)
      .select("-idempotencyKey -__v")
      .lean();

  } catch (error) {
    await Order.updateOne(
      {
        _id: order._id,
        paymentStatus: "refund_pending"
      },
      {
        $set: {
          refundStatus: "verification_required"
        },
        $inc: { __v: 1 }
      }
    );

    console.error(
      "Refund requires verification:",
      error.statusCode || error.name
    );

    // Never blindly retry a refund request.
    throw refundError(
      "Refund request requires verification. Do not retry.",
      503
    );
  }
}

// Confirm processed refund and restore stock

async function confirmRefund(refund) {
  if (
    !refund ||
    typeof refund.id !== "string" ||
    typeof refund.payment_id !== "string" ||
    refund.status !== "processed" ||
    refund.currency !== "INR" ||
    !Number.isSafeInteger(refund.amount) ||
    refund.amount <= 0
  ) {
    throw new Error("INVALID_REFUND");
  }

  const session = await mongoose.startSession();

  try {
    await session.withTransaction(async () => {
      const order = await Order.findOne({
        razorpayPaymentId: refund.payment_id
      }).session(session);

      if (!order) {
        throw new Error("REFUND_ORDER_NOT_FOUND");
      }

      if (
        refund.amount !==
        order.amountBreakup.total * 100
      ) {
        throw new Error("REFUND_AMOUNT_MISMATCH");
      }

      // Prevent duplicate inventory restoration

      if (
        order.paymentStatus === "refunded" &&
        order.stockStatus === "released" &&
        order.razorpayRefundId === refund.id
      ) {
        return;
      }

      if (
        order.paymentStatus !== "refund_pending" ||
        order.stockStatus !== "committed" ||
        !["paid", "packed"].includes(order.status)
      ) {
        throw new Error("REFUND_STATE_MISMATCH");
      }

      if (
        order.razorpayRefundId &&
        order.razorpayRefundId !== refund.id
      ) {
        throw new Error("REFUND_ID_MISMATCH");
      }

      // Restore purchased inventory

      for (const item of order.items) {
        const result = await Product.updateOne(
          {
            productId: item.productId,
            "inventory.size": item.size
          },
          {
            $inc: {
              "inventory.$.stock": item.quantity,
              __v: 1
            }
          },
          { session }
        );

        if (result.modifiedCount !== 1) {
          throw new Error(
            "REFUND_INVENTORY_RESTORE_FAILED"
          );
        }
      }

      order.status = "refunded";
      order.paymentStatus = "refunded";
      order.refundStatus = "processed";
      order.stockStatus = "released";

      order.razorpayRefundId = refund.id;
      order.cancelledAt = new Date();
      order.refundedAt = new Date();

      order.timeline.push({
        status: "refunded",
        message:
          "Full refund processed and order cancelled",
        timestamp: new Date()
      });

      await order.save({ session });

    }, {
      readConcern: { level: "snapshot" },
      writeConcern: { w: "majority" },
      readPreference: "primary"
    });

    return true;

  } finally {
    await session.endSession();
  }
}

module.exports = {
  requestRefund,
  confirmRefund
};