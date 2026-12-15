const express = require("express");
const rateLimit = require("express-rate-limit");
const {
    cancelOrder
  } = require("../controllers/refundController");
const protect = require("../middleware/authMiddleware");

const {
  getCheckoutSummary,
  placeOrder,
  getMyOrders,
  getOrderById
} = require("../controllers/orderController");

const {
  downloadInvoice
} = require("../controllers/invoiceController");

const router = express.Router();

const orderLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    message: "Too many order requests. Please try again later."
  }
});

const invoiceLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    message: "Too many receipt requests."
  }
});

router.use(protect);

router.get("/checkout", getCheckoutSummary);

router.get("/", getMyOrders);

router.post("/", orderLimiter, placeOrder);

router.get(
  "/:id/invoice",
  invoiceLimiter,
  downloadInvoice
);
router.post(
    "/:id/cancel",
    orderLimiter,
    cancelOrder
  );
router.get("/:id", getOrderById);

module.exports = router;