const mongoose = require("mongoose");

const Product = require("../models/Product");
const Order = require("../models/Order");

async function releaseReservedStock(
  orderId,
  userId = null
) {
  const session = await mongoose.startSession();

  let released = false;

  try {
    await session.withTransaction(async () => {
      released = false;

      const order = await Order.findOne({
        _id: orderId,
        ...(userId ? { userId } : {}),
        status: "created",
        paymentStatus: "pending",
        stockStatus: "reserved",

        reservationExpiresAt: {
          $lte: new Date()
        },

        razorpayOrderId: {
          $exists: false
        },

        paymentCreationStartedAt: {
          $exists: false
        }

      }).session(session);

      if (!order) return;

      // Restore every reserved product quantity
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
            "Unable to restore reserved inventory"
          );
        }
      }

      // Mark order as cancelled
      order.status = "cancelled";
      order.stockStatus = "released";
      order.paymentStatus = "failed";
      order.cancelledAt = new Date();

      order.timeline.push({
        status: "cancelled",
        message: "Unpaid reservation expired and stock restored",
        timestamp: new Date()
      });

      await order.save({ session });

      released = true;

    }, {
      readConcern: { level: "snapshot" },
      writeConcern: { w: "majority" },
      readPreference: "primary"
    });

    return released;

  } finally {
    await session.endSession();
  }
}

module.exports = {
  releaseReservedStock
};