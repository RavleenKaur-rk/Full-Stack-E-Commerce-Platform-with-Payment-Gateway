const Order = require("../models/Order");
const razorpay = require("../config/razorpay");

const {
  confirmRefund
} = require("./refundService");

async function reconcileRefund(orderId) {
  const order = await Order.findOne({
    _id: orderId,
    paymentStatus: "refund_pending",
    stockStatus: "committed"
  }).lean();

  if (!order) {
    return { status: "skipped" };
  }

  let refund;

  if (order.razorpayRefundId) {
    refund = await razorpay.refunds.fetch(
      order.razorpayRefundId
    );
  } else {
    const response = await razorpay.payments.fetchMultipleRefund(
      order.razorpayPaymentId,
      { count: 100 }
    );

    if (!Array.isArray(response.items)) {
      throw new Error("INVALID_REFUND_RESPONSE");
    }

    const matches = response.items.filter(item =>
      item.payment_id === order.razorpayPaymentId &&
      item.amount === order.amountBreakup.total * 100 &&
      item.notes?.orderNumber === order.orderNumber
    );

    if (matches.length !== 1) {
      return { status: "verification_required" };
    }

    refund = matches[0];
  }

  if (
    !refund?.id ||
    refund.payment_id !== order.razorpayPaymentId ||
    refund.amount !== order.amountBreakup.total * 100 ||
    refund.currency !== "INR"
  ) {
    throw new Error("REFUND_DETAILS_MISMATCH");
  }

  if (refund.status === "processed") {
    await confirmRefund(refund);

    return { status: "confirmed" };
  }

  if (!["pending", "failed"].includes(refund.status)) {
    return { status: "verification_required" };
  }

  await Order.updateOne(
    {
      _id: order._id,
      __v: order.__v,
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

  return { status: refund.status };
}

module.exports = {
  reconcileRefund
};