
const Order = require("../models/Order");
const Product = require("../models/Product");
const User = require("../models/User");

const getAnalytics = async (req, res) => {
  try {
    const [
      revenue,
      orderDistribution,
      salesTrend,
      topProducts,
      refundStatistics,
      totalCustomers,
      totalProducts
    ] = await Promise.all([

      // 1. Revenue calculations
      Order.aggregate([
        {
          $group: {
            _id: null,

            totalOrders: { $sum: 1 },

            grossRevenue: {
              $sum: {
                $cond: [
                  {
                    $in: [
                      "$paymentStatus",
                      ["paid", "refund_pending", "refunded"]
                    ]
                  },
                  "$amountBreakup.total",
                  0
                ]
              }
            },

            totalRefunds: {
              $sum: {
                $cond: [
                  { $eq: ["$paymentStatus", "refunded"] },
                  "$amountBreakup.total",
                  0
                ]
              }
            },

            pendingRefunds: {
              $sum: {
                $cond: [
                  { $eq: ["$paymentStatus", "refund_pending"] },
                  "$amountBreakup.total",
                  0
                ]
              }
            },

            successfulOrders: {
              $sum: {
                $cond: [
                  { $eq: ["$paymentStatus", "paid"] },
                  1,
                  0
                ]
              }
            }
          }
        }
      ]),

      // 2. Order distribution
      Order.aggregate([
        {
          $group: {
            _id: "$status",
            count: { $sum: 1 }
          }
        },
        { $sort: { count: -1 } }
      ]),

      // 3. Last 30 days sales
      Order.aggregate([
        {
          $match: {
            paymentStatus: {
              $in: ["paid", "refund_pending", "refunded"]
            },
            paidAt: {
              $gte: new Date(
                Date.now() - 30 * 24 * 60 * 60 * 1000
              )
            }
          }
        },
        {
          $group: {
            _id: {
              $dateToString: {
                format: "%Y-%m-%d",
                date: "$paidAt",
                timezone: "Asia/Kolkata"
              }
            },
            revenue: { $sum: "$amountBreakup.total" },
            orders: { $sum: 1 }
          }
        },
        { $sort: { _id: 1 } }
      ]),

      // 4. Best-selling products
      Order.aggregate([
        {
          $match: {
            paymentStatus: "paid"
          }
        },
        { $unwind: "$items" },
        {
          $group: {
            _id: "$items.productId",
            name: { $last: "$items.name" },
            image: { $last: "$items.image" },
            quantity: { $sum: "$items.quantity" },
            revenue: { $sum: "$items.lineTotal" }
          }
        },
        { $sort: { quantity: -1, _id: 1 } }
      ]),

      // 5. Refund request statistics
      Order.aggregate([
        {
          $match: {
            refundStatus: { $exists: true }
          }
        },
        {
          $group: {
            _id: null,

            totalRequests: {
              $sum: 1
            },

            requested: {
              $sum: {
                $cond: [
                  { $eq: ["$refundStatus", "requested"] },
                  1,
                  0
                ]
              }
            },

            processing: {
              $sum: {
                $cond: [
                  { $eq: ["$refundStatus", "processing"] },
                  1,
                  0
                ]
              }
            },

            processed: {
              $sum: {
                $cond: [
                  { $eq: ["$refundStatus", "processed"] },
                  1,
                  0
                ]
              }
            },

            failed: {
              $sum: {
                $cond: [
                  { $eq: ["$refundStatus", "failed"] },
                  1,
                  0
                ]
              }
            },

            verificationRequired: {
              $sum: {
                $cond: [
                  {
                    $eq: [
                      "$refundStatus",
                      "verification_required"
                    ]
                  },
                  1,
                  0
                ]
              }
            }
          }
        }
      ]),

      // 6. Total registered customers
      User.countDocuments({
        role: "customer"
      }),

      // 7. Total active products
      Product.countDocuments({
        isActive: true
      })
    ]);

    // Extract analytics results
    const stats = revenue[0] || {};
    const refunds = refundStatistics[0] || {};

    const grossRevenue = stats.grossRevenue || 0;
    const totalRefunds = stats.totalRefunds || 0;

    // Calculate total products sold
    const productsSold = topProducts.reduce(
      (total, product) => total + product.quantity,
      0
    );

    // Send analytics response
    res.json({
      success: true,

      // Main dashboard statistics
      summary: {
        grossRevenue,
        totalRefunds,
        pendingRefunds: stats.pendingRefunds || 0,

        netRevenue: grossRevenue - totalRefunds,

        totalOrders: stats.totalOrders || 0,
        successfulOrders: stats.successfulOrders || 0,

        totalCustomers,
        totalProducts,
        productsSold
      },

      // Refund statistics
      refundStatistics: {
        totalRequests: refunds.totalRequests || 0,
        requested: refunds.requested || 0,
        processing: refunds.processing || 0,
        processed: refunds.processed || 0,
        failed: refunds.failed || 0,

        verificationRequired:
          refunds.verificationRequired || 0
      },

      // Other analytics
      orderDistribution,
      salesTrend,

      topProducts: topProducts.slice(0, 10),

      currency: "INR",
      testMode: true
    });

  } catch (error) {
    console.error("Analytics error:", error.name);

    res.status(500).json({
      success: false,
      message: "Unable to fetch analytics"
    });
  }
};

module.exports = {
  getAnalytics
};
