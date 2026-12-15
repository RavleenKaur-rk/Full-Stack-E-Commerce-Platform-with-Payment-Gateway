const Order = require("../models/Order");

const {
  reconcileRefund
} = require("../services/refundReconciliationService");

let running = false;
let timer = null;

async function cleanupPendingRefunds() {
  if (running) return;

  running = true;

  try {
    const orders = await Order.find({
      paymentStatus: "refund_pending",
      stockStatus: "committed",
      refundRequestedAt: {
        $lte: new Date(Date.now() - 60000)
      }
    })
      .select("_id")
      .sort({ updatedAt: 1 })
      .limit(100)
      .lean();

    let confirmed = 0;

    for (const order of orders) {
      try {
        const result = await reconcileRefund(order._id);

        if (result.status === "confirmed") {
          confirmed++;
        }

      } catch (error) {
        console.error(
          "Refund reconciliation failed:",
          order._id.toString(),
          error.name
        );
      }
    }

    if (confirmed > 0) {
      console.log(
        `VELORA Refund Cleanup: ${confirmed} refunds confirmed`
      );
    }

  } catch (error) {
    console.error("Refund cleanup error:", error.name);

  } finally {
    running = false;
  }
}

function startRefundCleanup() {
  if (timer) return;

  cleanupPendingRefunds();

  timer = setInterval(
    cleanupPendingRefunds,
    60 * 1000
  );

  console.log("VELORA Refund Cleanup Job Started");
}

module.exports = {
  cleanupPendingRefunds,
  startRefundCleanup
};