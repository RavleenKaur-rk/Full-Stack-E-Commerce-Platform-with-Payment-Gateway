const Order = require("../models/Order");
const User = require("../models/User");

const orderStatuses = [
  "created",
  "paid",
  "packed",
  "shipped",
  "delivered",
  "cancelled",
  "refunded"
];

const paymentStatuses = [
  "pending",
  "paid",
  "failed",
  "refund_pending",
  "refunded"
];

const nextStatus = {
  paid: "packed",
  packed: "shipped",
  shipped: "delivered"
};

const getAdminOrders = async (req, res) => {
  try {
    const {
      status = "all",
      payment = "all",
      search = "",
      page = "1"
    } = req.query;

    if (
      typeof status !== "string" ||
      typeof payment !== "string" ||
      typeof search !== "string" ||
      typeof page !== "string" ||
      search.length > 100 ||
      !/^[1-9]\d{0,5}$/.test(page)
    ) {
      return res.status(400).json({
        success: false,
        message: "Invalid filters"
      });
    }

    const filter = {};

    if (status !== "all") {
      if (!orderStatuses.includes(status)) {
        return res.status(400).json({
          success: false,
          message: "Invalid order status"
        });
      }

      filter.status = status;
    }

    if (payment !== "all") {
      if (!paymentStatuses.includes(payment)) {
        return res.status(400).json({
          success: false,
          message: "Invalid payment status"
        });
      }

      filter.paymentStatus = payment;
    }

    if (search.trim()) {
      const escaped = search.trim().replace(
        /[.*+?^${}()|[\]\\]/g,
        "\\$&"
      );

      const regex = new RegExp(escaped, "i");

      const customers = await User.find({
        $or: [
          { name: regex },
          { email: regex }
        ]
      }).select("_id").lean();

      filter.$or = [
        { orderNumber: regex },
        { "address.fullName": regex },
        {
          userId: {
            $in: customers.map(user => user._id)
          }
        }
      ];
    }

    const limit = 20;
    const currentPage = Number(page);

    const [orders, total, groups] = await Promise.all([
      Order.find(filter)
        .select("-idempotencyKey -paymentCreationStartedAt -__v")
        .populate("userId", "name email")
        .sort({ createdAt: -1, _id: -1 })
        .skip((currentPage - 1) * limit)
        .limit(limit)
        .lean(),

      Order.countDocuments(filter),

      Order.aggregate([
        {
          $group: {
            _id: "$status",
            count: { $sum: 1 }
          }
        }
      ])
    ]);

    const summary = {
      totalOrders: 0,
      created: 0,
      paid: 0,
      packed: 0,
      shipped: 0,
      delivered: 0,
      cancelled: 0,
      refunded: 0
    };

    for (const group of groups) {
      summary[group._id] = group.count;
      summary.totalOrders += group.count;
    }

    res.json({
      success: true,
      orders,
      summary,
      pagination: {
        page: currentPage,
        total,
        pages: Math.max(1, Math.ceil(total / limit))
      }
    });

  } catch (error) {
    console.error("Admin orders error:", error.name);

    res.status(500).json({
      success: false,
      message: "Unable to fetch orders"
    });
  }
};

const getAdminOrder = async (req, res) => {
  try {
    if (!/^[a-fA-F0-9]{24}$/.test(req.params.id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid order ID"
      });
    }

    const order = await Order.findById(req.params.id)
      .select("-idempotencyKey -paymentCreationStartedAt -__v")
      .populate("userId", "name email")
      .lean();

    if (!order) {
      return res.status(404).json({
        success: false,
        message: "Order not found"
      });
    }

    res.json({
      success: true,
      order
    });

  } catch (error) {
    res.status(500).json({
      success: false,
      message: "Unable to fetch order"
    });
  }
};

const updateOrderStatus = async (req, res) => {
  try {
    const { status } = req.body || {};

    if (!/^[a-fA-F0-9]{24}$/.test(req.params.id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid order ID"
      });
    }

    if (!["packed", "shipped", "delivered"].includes(status)) {
      return res.status(400).json({
        success: false,
        message: "Invalid fulfilment status"
      });
    }

    const order = await Order.findById(req.params.id);

    if (!order) {
      return res.status(404).json({
        success: false,
        message: "Order not found"
      });
    }

    if (
      order.paymentStatus !== "paid" ||
      order.stockStatus !== "committed"
    ) {
      return res.status(409).json({
        success: false,
        message: "Only verified paid orders can be processed"
      });
    }

    if (nextStatus[order.status] !== status) {
      return res.status(409).json({
        success: false,
        message: `Cannot change ${order.status} to ${status}`
      });
    }

    const messages = {
      packed: "Your order has been packed",
      shipped: "Your order has been dispatched",
      delivered: "Your order has been delivered"
    };

    order.status = status;

    if (status === "delivered") {
      order.deliveredAt = new Date();
    }

    order.timeline.push({
      status,
      message: messages[status],
      timestamp: new Date()
    });

    await order.save();

    res.json({
      success: true,
      message: "Order status updated successfully",
      order: {
        id: order._id,
        status: order.status,
        timeline: order.timeline
      }
    });

  } catch (error) {
    if (error.name === "VersionError") {
      return res.status(409).json({
        success: false,
        message: "Order changed. Refresh and try again."
      });
    }

    console.error("Order status error:", error.name);

    res.status(500).json({
      success: false,
      message: "Unable to update order status"
    });
  }
};

module.exports = {
  getAdminOrders,
  getAdminOrder,
  updateOrderStatus
};