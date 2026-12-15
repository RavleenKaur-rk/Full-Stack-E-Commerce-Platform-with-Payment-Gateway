const mongoose = require("mongoose");

const Order = require("../models/Order");
const Cart = require("../models/Cart");
const PaymentEvent = require("../models/PaymentEvent");

async function confirmCapturedPayment(
  payment,
  eventId,
  eventType = "payment.captured"
) {
  if (
    !payment ||
    typeof payment.id !== "string" ||
    typeof payment.order_id !== "string" ||
    payment.status !== "captured" ||
    payment.currency !== "INR" ||
    !Number.isSafeInteger(payment.amount) ||
    payment.amount <= 0
  ) {
    throw new Error("INVALID_PAYMENT");
  }

  const session = await mongoose.startSession();

  try {
    await session.withTransaction(async () => {

      const existingEvent = await PaymentEvent.findOne({
        eventId
      }).session(session);

      if (existingEvent) return;

      const order = await Order.findOne({
        razorpayOrderId: payment.order_id
      }).session(session);

      if (!order) {
        throw new Error("ORDER_NOT_FOUND");
      }

      if (
        payment.amount !== order.amountBreakup.total * 100
      ) {
        throw new Error("PAYMENT_AMOUNT_MISMATCH");
      }

      // Already confirmed: do not repeat changes
      if (order.razorpayPaymentId === payment.id) {
        await PaymentEvent.create(
          [{
            eventId,
            eventType,
            razorpayOrderId: payment.order_id,
            razorpayPaymentId: payment.id
          }],
          { session }
        );

        return;
      }

      if (
        order.status !== "created" ||
        order.paymentStatus !== "pending" ||
        order.stockStatus !== "reserved"
      ) {
        throw new Error(
          "PAYMENT_REQUIRES_RECONCILIATION"
        );
      }

      // Reject payments that cannot safely fulfil a new order
      if (
        payment.captured !== true ||
        payment.amount_refunded !== 0
      ) {
        throw new Error(
          "PAYMENT_REQUIRES_RECONCILIATION"
        );
      }

      // Confirm verified captured payment
      order.razorpayPaymentId = payment.id;
      order.paymentStatus = "paid";
      order.status = "paid";
      order.stockStatus = "committed";
      order.paidAt = new Date();

      order.timeline.push({
        status: "paid",
        message: "Payment verified successfully",
        timestamp: new Date()
      });

      await order.save({ session });

      // Update customer shopping bag
      const cart = await Cart.findOne({
        userId: order.userId
      }).session(session);

      if (cart) {
        for (const purchased of order.items) {
          const item = cart.items.find(
            current =>
              current.productId === purchased.productId &&
              current.size === purchased.size
          );

          if (item) {
            item.quantity = Math.max(
              0,
              item.quantity - purchased.quantity
            );
          }
        }

        cart.items = cart.items.filter(
          item => item.quantity > 0
        );

        await cart.save({ session });
      }

      // Record processed payment event
      await PaymentEvent.create(
        [{
          eventId,
          eventType,
          razorpayOrderId: payment.order_id,
          razorpayPaymentId: payment.id
        }],
        { session }
      );

    }, {
      readConcern: { level: "snapshot" },
      writeConcern: { w: "majority" },
      readPreference: "primary"
    });

    return true;

  } catch (error) {
    if (error.code === 11000) {
      const processed = await PaymentEvent.exists({
        eventId
      });

      if (processed) return true;
    }

    throw error;

  } finally {
    await session.endSession();
  }
}

module.exports = {
  confirmCapturedPayment
};