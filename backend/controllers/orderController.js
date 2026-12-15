const Cart = require("../models/Cart");
const Product = require("../models/Product");
const Order = require("../models/Order");
const {
  calculateCouponDiscount
} = require("../services/couponService");

const {
  createOrder
} = require("../services/orderService");

const {
  createPaymentOrder
} = require("../services/paymentService");
const getCheckoutSummary = async (req, res) => {
  try {
    const cart = await Cart.findOne({
      userId: req.user._id
    }).lean();

    if (!cart || cart.items.length === 0) {
      return res.status(400).json({
        success: false,
        message: "Your shopping bag is empty"
      });
    }

    const productIds = cart.items.map(
      item => item.productId
    );

    const products = await Product.find({
      productId: { $in: productIds },
      isActive: true
    }).lean();

    const items = [];

    let subtotal = 0;
    let totalQuantity = 0;

    for (const item of cart.items) {
      const product = products.find(
        p => p.productId === item.productId
      );

      if (!product) {
        return res.status(409).json({
          success: false,
          message: "Your bag contains an unavailable product"
        });
      }

      const inventory = product.inventory.find(
        stock => stock.size === item.size
      );

      if (
        !Number.isInteger(item.quantity) ||
        item.quantity < 1 ||
        item.quantity > 99 ||
        !inventory ||
        inventory.stock < item.quantity
      ) {
        return res.status(409).json({
          success: false,
          message: `Insufficient stock for ${product.name} (${item.size})`
        });
      }

      const lineTotal = product.price * item.quantity;

      subtotal += lineTotal;
      totalQuantity += item.quantity;

      items.push({
        productId: product.productId,
        name: product.name,
        image: product.image,
        size: item.size,
        quantity: item.quantity,
        price: product.price,
        lineTotal
      });
    }

    // Shipping policy
    const shipping = subtotal >= 1999 ? 0 : 99;

    // Catalogue prices are treated as tax-inclusive
    const coupon = await calculateCouponDiscount({
      couponCode: req.query.couponCode,
      subtotal
    });

    const discount = coupon.discount;
    const total = subtotal - discount + shipping;

    if (!Number.isSafeInteger(total)) {
      return res.status(400).json({
        success: false,
        message: "Invalid order amount"
      });
    }

    res.json({
      success: true,
      items,
      summary: {
        subtotal,
        couponCode: coupon.couponCode,
        discount,
        shipping,
        total,
        totalQuantity,
        currency: "INR"
      }
    });

  } catch (error) {
    console.error("Checkout error:", error.name);

    const status = error.status === 400 ? 400 : 500;

    res.status(status).json({
      success: false,
      message: status === 400
        ? error.message
        : "Unable to prepare checkout"
    });
  }
};

const placeOrder = async (req, res) => {
    try {
      const {
        addressId,
        idempotencyKey,
        couponCode,
        expectedTotal
      } = req.body || {};
  
      const order = await createOrder({
        userId: req.user._id,
        addressId,
        idempotencyKey,
        couponCode,
        expectedTotal
      });
  
      const paymentOrder = await createPaymentOrder(order);
  
      res.status(200).json({
        success: true,
  
        order: {
          id: paymentOrder._id,
          orderNumber: paymentOrder.orderNumber,
          status: paymentOrder.status,
          paymentStatus: paymentOrder.paymentStatus,
          couponCode: paymentOrder.couponCode,
          amountBreakup: paymentOrder.amountBreakup,
          reservationExpiresAt:
            paymentOrder.reservationExpiresAt
        },
  
        payment: {
          keyId: process.env.RAZORPAY_KEY_ID,
          orderId: paymentOrder.razorpayOrderId,
          amount: paymentOrder.amountBreakup.total * 100,
          currency: "INR"
        }
      });
  
    } catch (error) {
      console.error("Place order error:", error.name);
  
      const status = [400, 404, 409, 503].includes(error.status)
        ? error.status
        : 500;
  
      res.status(status).json({
        success: false,
        message: status === 500
          ? "Unable to place order"
          : error.message
      });
    }
  };
  
  const getMyOrders = async (req, res) => {
    try {
      const orders = await Order.find({
        userId: req.user._id
      })
        .select("-idempotencyKey -paymentCreationStartedAt -__v")
        .sort({ createdAt: -1 })
        .lean();
  
      res.json({
        success: true,
        count: orders.length,
        orders
      });
  
    } catch (error) {
      res.status(500).json({
        success: false,
        message: "Unable to fetch orders"
      });
    }
  };
  
  const getOrderById = async (req, res) => {
    try {
      if (!/^[a-fA-F0-9]{24}$/.test(req.params.id)) {
        return res.status(400).json({
          success: false,
          message: "Invalid order ID"
        });
      }
  
      const order = await Order.findOne({
        _id: req.params.id,
        userId: req.user._id
      })
        .select("-idempotencyKey -paymentCreationStartedAt -__v")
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
  
  module.exports = {
    getCheckoutSummary,
    placeOrder,
    getMyOrders,
    getOrderById
  };