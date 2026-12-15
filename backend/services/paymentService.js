const razorpay = require("../config/razorpay");
const Order = require("../models/Order");

const {
  orderError
} = require("./orderService");

async function createPaymentOrder(order) {
  if (
    order.status !== "created" ||
    order.paymentStatus !== "pending" ||
    order.stockStatus !== "reserved"
  ) {
    throw orderError("Order is not payable", 409);
  }

  if (
    new Date(order.reservationExpiresAt).getTime() <= Date.now()
  ) {
    throw orderError("Order reservation expired", 409);
  }

  if (order.razorpayOrderId) {
    return order;
  }

  // Claim payment creation before calling Razorpay
  const claimed = await Order.findOneAndUpdate(
    {
      _id: order._id,
      status: "created",
      paymentStatus: "pending",
      stockStatus: "reserved",
      reservationExpiresAt: { $gt: new Date() },
      razorpayOrderId: { $exists: false },
      paymentCreationStartedAt: { $exists: false }
    },
    {
      $set: {
        paymentCreationStartedAt: new Date()
      },
      $inc: { __v: 1 }
    },
    { new: true }
  );

  if (!claimed) {
    const latest = await Order.findById(order._id);

    if (
      latest?.razorpayOrderId &&
      latest.status === "created" &&
      latest.paymentStatus === "pending" &&
      latest.stockStatus === "reserved" &&
      latest.reservationExpiresAt > new Date()
    ) {
      return latest;
    }

    throw orderError(
      "Payment initialization pending. Please retry later.",
      409
    );
  }

  try {
    const paymentOrder = await razorpay.orders.create({
      amount: claimed.amountBreakup.total * 100,
      currency: "INR",
      receipt: claimed.orderNumber,
      notes: {
        orderId: claimed._id.toString()
      }
    });

    // Validate payment gateway response
    if (
      typeof paymentOrder.id !== "string" ||
      !paymentOrder.id.startsWith("order_") ||
      paymentOrder.amount !==
        claimed.amountBreakup.total * 100 ||
      paymentOrder.currency !== "INR" ||
      paymentOrder.receipt !== claimed.orderNumber ||
      paymentOrder.notes?.orderId !==
        claimed._id.toString()
    ) {
      throw new Error("Invalid payment gateway response");
    }

    const updated = await Order.findOneAndUpdate(
      {
        _id: claimed._id,
        status: "created",
        paymentStatus: "pending",
        stockStatus: "reserved",
        paymentCreationStartedAt:
          claimed.paymentCreationStartedAt,
        razorpayOrderId: { $exists: false }
      },
      {
        $set: {
          razorpayOrderId: paymentOrder.id
        },
        $inc: { __v: 1 }
      },
      { new: true }
    );

    const resolvedOrder = updated ||
      await Order.findById(claimed._id);

    if (
      !resolvedOrder ||
      resolvedOrder.razorpayOrderId !== paymentOrder.id ||
      resolvedOrder.status !== "created" ||
      resolvedOrder.paymentStatus !== "pending" ||
      resolvedOrder.stockStatus !== "reserved" ||
      resolvedOrder.reservationExpiresAt <= new Date()
    ) {
      throw orderError(
        "Order requires payment reconciliation",
        409
      );
    }

    return resolvedOrder;

  } catch (error) {
    console.error(
      "Payment initialization:",
      error.statusCode || error.name
    );

    // Do not blindly retry: Razorpay may already
    // have created the order before a network failure.
    throw orderError(
      "Payment initialization requires verification",
      503
    );
  }
}

module.exports = {
  createPaymentOrder
};