const razorpay = require("../config/razorpay");
const Order = require("../models/Order");

const {
  confirmCapturedPayment
} = require("./paymentConfirmationService");

async function recoverPaymentInitialization(orderId) {
  const order = await Order.findOne({
    _id: orderId,
    status: "created",
    paymentStatus: "pending",
    stockStatus: "reserved",
    razorpayOrderId: { $exists: false },
    paymentCreationStartedAt: {
      $lte: new Date(Date.now() - 60 * 1000)
    }
  }).lean();

  if (!order) {
    return { status: "not-applicable" };
  }

  const response = await razorpay.orders.all({
    receipt: order.orderNumber,
    count: 100
  });

  if (!Array.isArray(response.items)) {
    throw new Error("Invalid Razorpay response");
  }

  const matches = response.items.filter(
    item => item.receipt === order.orderNumber
  );

  if (matches.length === 0) {
    return {
      status: "provider-order-not-found"
    };
  }

  if (matches.length !== 1) {
    return {
      status: "verification-required"
    };
  }

  const providerOrder = matches[0];

  if (
    typeof providerOrder.id !== "string" ||
    providerOrder.amount !==
      order.amountBreakup.total * 100 ||
    providerOrder.currency !== "INR" ||
    providerOrder.notes?.orderId !==
      order._id.toString()
  ) {
    return {
      status: "provider-order-mismatch"
    };
  }

  const updated = await Order.findOneAndUpdate(
    {
      _id: order._id,
      status: "created",
      paymentStatus: "pending",
      stockStatus: "reserved",
      razorpayOrderId: { $exists: false },
      paymentCreationStartedAt:
        order.paymentCreationStartedAt
    },
    {
      $set: {
        razorpayOrderId: providerOrder.id
      },
      $inc: { __v: 1 }
    },
    { returnDocument: "after" }
  );

  if (!updated) {
    return { status: "state-changed" };
  }

  const result = await razorpay.orders.fetchPayments(
    providerOrder.id
  );

  if (!Array.isArray(result.items)) {
    throw new Error("Invalid payment response");
  }

  const captured = result.items.filter(
    payment =>
      payment.status === "captured" &&
      payment.captured === true &&
      payment.order_id === providerOrder.id &&
      payment.amount ===
        order.amountBreakup.total * 100 &&
      payment.currency === "INR" &&
      payment.amount_refunded === 0
  );

  if (captured.length === 1) {
    await confirmCapturedPayment(
      captured[0],
      `reconciliation:${captured[0].id}`,
      "payment.reconciled"
    );

    return {
      status: "confirmed",
      paymentId: captured[0].id
    };
  }

  return {
    status: "provider-order-recovered",
    razorpayOrderId: providerOrder.id
  };
}

module.exports = {
  recoverPaymentInitialization
};
