const Order = require("../models/Order");

const {
  releaseReservedStock
} = require("../services/inventoryService");

const {
  reconcileExpiredPayment
} = require("../services/paymentReconciliationService");

const {
  recoverPaymentInitialization
} = require("../services/paymentRecoveryService");

let running = false;
let timer = null;

function dueForPaymentCheck() {
  return [
    { nextPaymentCheckAt: { $exists: false } },
    { nextPaymentCheckAt: { $lte: new Date() } }
  ];
}

async function claimPaymentCheck(orderId) {
  const result = await Order.updateOne(
    {
      _id: orderId,
      status: "created",
      paymentStatus: "pending",
      stockStatus: "reserved",
      $or: dueForPaymentCheck()
    },
    {
      $set: {
        nextPaymentCheckAt: new Date(
          Date.now() + 60 * 1000
        )
      },
      $inc: { __v: 1 }
    }
  );

  return result.modifiedCount === 1;
}

async function cleanupExpiredReservations() {
  if (running) return;

  running = true;

  try {
    const orders = await Order.find({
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
    })
      .select("_id")
      .limit(100)
      .lean();

    let released = 0;
    let confirmed = 0;

    // Release reservations without payment initialization
    for (const order of orders) {
      try {
        const success = await releaseReservedStock(
          order._id
        );

        if (success) released++;

      } catch (error) {
        console.error(
          "Stock recovery failed:",
          order._id.toString(),
          error.name
        );
      }
    }

    // Recover uncertain payment initialization
    const uncertainOrders = await Order.find({
      $or: dueForPaymentCheck(),
      status: "created",
      paymentStatus: "pending",
      stockStatus: "reserved",
      razorpayOrderId: { $exists: false },
      paymentCreationStartedAt: {
        $lte: new Date(Date.now() - 60 * 1000)
      }
    })
      .select("_id")
      .sort({ nextPaymentCheckAt: 1, _id: 1 })
      .limit(10)
      .lean();

    for (const order of uncertainOrders) {
      try {
        if (!await claimPaymentCheck(order._id)) {
          continue;
        }

        const result =
          await recoverPaymentInitialization(order._id);

        if (result.status === "confirmed") {
          confirmed++;
        }

        if (
          result.status === "provider-order-recovered"
        ) {
          console.log(
            "Razorpay order recovered:",
            order._id.toString()
          );
        }

      } catch (error) {
        console.error(
          "Payment recovery failed:",
          order._id.toString(),
          error.statusCode || error.name
        );
      }
    }

    // Reconcile pending Razorpay payments
    const paymentOrders = await Order.find({
      $or: dueForPaymentCheck(),
      status: "created",
      paymentStatus: "pending",
      stockStatus: "reserved",

      razorpayOrderId: {
        $type: "string",
        $ne: ""
      }
    })
      .select("_id")
      .sort({ nextPaymentCheckAt: 1, _id: 1 })
      .limit(100)
      .lean();

    for (const order of paymentOrders) {
      try {
        if (!await claimPaymentCheck(order._id)) {
          continue;
        }

        const result = await reconcileExpiredPayment(
          order._id
        );

        if (result.status === "confirmed") {
          confirmed++;
        }

      } catch (error) {
        console.error(
          "Payment reconciliation failed:",
          order._id.toString(),
          error.name
        );
      }
    }

    if (released > 0 || confirmed > 0) {
      console.log(
        `VELORA Cleanup: ${released} reservations released, ${confirmed} payments confirmed`
      );
    }

  } catch (error) {
    console.error(
      "Reservation cleanup error:",
      error.name
    );

  } finally {
    running = false;
  }
}

function startReservationCleanup() {
  if (timer) return;

  cleanupExpiredReservations();

  timer = setInterval(
    cleanupExpiredReservations,
    15 * 1000
  );

  console.log(
    "VELORA Reservation Cleanup Job Started"
  );
}

module.exports = {
  cleanupExpiredReservations,
  startReservationCleanup
};