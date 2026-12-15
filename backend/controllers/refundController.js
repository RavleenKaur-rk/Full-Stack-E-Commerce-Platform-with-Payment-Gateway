const Order = require("../models/Order");

const {
  releaseReservedStock
} = require("../services/inventoryService");

const {
    requestRefund
  } = require("../services/refundService");
  
  const cancelOrder = async (req, res) => {
    try {
      const { id } = req.params;
      const { reason } = req.body || {};
  
      if (!/^[a-fA-F0-9]{24}$/.test(id)) {
        return res.status(400).json({
          success: false,
          message: "Invalid order ID"
        });
      }
  
      if (
        typeof reason !== "string" ||
        reason.trim().length < 3 ||
        reason.trim().length > 300
      ) {
        return res.status(400).json({
          success: false,
          message: "Please provide a valid cancellation reason"
        });
      }
  
      const existing = await Order.findOne({
        _id: id,
        userId: req.user._id
      }).lean();

      if (!existing) {
        return res.status(404).json({
          success: false,
          message: "Order not found"
        });
      }

      if (
        existing.status === "created" &&
        existing.paymentStatus === "pending"
      ) {
        const released = await releaseReservedStock(
          id,
          req.user._id
        );

        if (!released) {
          return res.status(409).json({
            success: false,
            message:
              "Payment or reservation requires verification before cancellation."
          });
        }

        const cancelled = await Order.findOne({
          _id: id,
          userId: req.user._id
        })
          .select("-idempotencyKey -__v")
          .lean();

        return res.json({
          success: true,
          message: "Expired unpaid order cancelled",
          order: cancelled
        });
      }

      const order = await requestRefund(
        id,
        req.user._id,
        reason.trim()
      );
  
      res.json({
        success: true,
        message:
          order.paymentStatus === "refunded"
            ? "Order cancelled and refund processed"
            : "Refund request submitted for processing",
        order
      });
  
    } catch (error) {
      const status = [400, 404, 409, 503].includes(
        error.status
      )
        ? error.status
        : 500;
  
      console.error("Cancellation error:", error.name);
  
      res.status(status).json({
        success: false,
        message:
          status === 500
            ? "Unable to cancel order"
            : error.message
      });
    }
  };
  
  module.exports = {
    cancelOrder
  };