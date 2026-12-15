const razorpay = require("../config/razorpay");
const Order = require("../models/Order");
const {
    confirmCapturedPayment
  } = require("./paymentConfirmationService");
async function inspectExpiredPayment(orderId) {
  const order = await Order.findOne({
    _id: orderId,
    status: "created",
    paymentStatus: "pending",
    stockStatus: "reserved"
  }).lean();

  if (!order) {
    return {
      status: "not-applicable"
    };
  }

  if (!order.razorpayOrderId) {
    return {
      status: order.paymentCreationStartedAt
        ? "initialization-uncertain"
        : "not-initialized"
    };
  }

  const razorpayOrder = await razorpay.orders.fetch(
    order.razorpayOrderId
  );

  if (
    razorpayOrder.id !== order.razorpayOrderId ||
    razorpayOrder.amount !== order.amountBreakup.total * 100 ||
    razorpayOrder.currency !== "INR" ||
    razorpayOrder.receipt !== order.orderNumber ||
    razorpayOrder.notes?.orderId !== order._id.toString()
  ) {
    return {
      status: "provider-order-mismatch"
    };
  }

  const paymentResponse =
    await razorpay.orders.fetchPayments(
      order.razorpayOrderId
    );

  if (!Array.isArray(paymentResponse.items)) {
    throw new Error("Invalid Razorpay payment response");
  }

  const payments = paymentResponse.items;

  const capturedPayments = payments.filter(
    payment => payment.status === "captured"
  );

  if (capturedPayments.length > 1) {
    return {
      status: "requires-verification"
    };
  }

  const capturedPayment = capturedPayments[0];

  if (capturedPayment) {
    const valid =
      capturedPayment.order_id === order.razorpayOrderId &&
      capturedPayment.amount ===
        order.amountBreakup.total * 100 &&
      capturedPayment.currency === "INR" &&
      capturedPayment.captured === true &&
      capturedPayment.amount_refunded === 0;

    return {
      status: valid
        ? "captured"
        : "payment-mismatch",

      paymentId: capturedPayment.id
    };
  }

  const authorizedPayment = payments.find(
    payment => payment.status === "authorized"
  );

  if (authorizedPayment) {
    return {
      status: "authorized"
    };
  }

  if (razorpayOrder.status === "paid") {
    return {
      status: "requires-verification"
    };
  }

  return {
    status: "unpaid"
  };
}

async function reconcileExpiredPayment(orderId) {
    const result = await inspectExpiredPayment(orderId);
  
    if (result.status !== "captured") {
      return result;
    }
  
    const payment = await razorpay.payments.fetch(
      result.paymentId
    );
  
    await confirmCapturedPayment(
      payment,
      `reconciliation:${payment.id}`,
      "payment.reconciled"
    );
  
    return {
      status: "confirmed",
      paymentId: payment.id
    };
  }
  
  module.exports = {
    inspectExpiredPayment,
    reconcileExpiredPayment
  };