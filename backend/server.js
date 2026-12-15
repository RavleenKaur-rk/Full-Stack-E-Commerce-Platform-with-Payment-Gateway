const cookieParser = require("cookie-parser");
require("dotenv").config();

const express = require("express");
const cors = require("cors");
const helmet = require("helmet");

const connectDB = require("./config/db");

const authRoutes = require("./routes/authRoutes");
const shopRoutes = require("./routes/shopRoutes");
const productRoutes = require("./routes/productRoutes");
const adminProductRoutes = require("./routes/adminProductRoutes");
const adminCouponRoutes = require("./routes/adminCouponRoutes");
const Coupon = require("./models/Coupon");

const Cart = require("./models/Cart");
const Wishlist = require("./models/Wishlist");
const Product = require("./models/Product");
const addressRoutes = require("./routes/addressRoutes");
const orderRoutes = require("./routes/orderRoutes");
const reviewRoutes = require("./routes/reviewRoutes");
const Review = require("./models/Review");
const RefreshSession = require("./models/RefreshSession");

const adminReviewRoutes = require("./routes/adminReviewRoutes");

const app = express();


const Order = require("./models/Order");
const PaymentEvent = require("./models/PaymentEvent");
const paymentRoutes = require("./routes/paymentRoutes");
app.use(helmet());

app.use(
  cors({
    origin:
      process.env.CLIENT_URL || "http://localhost:5173",
    credentials: true
  })
);

app.use(cookieParser());
app.use("/api/payments", paymentRoutes);
app.use(express.json({ limit: "1mb" }));
app.use(express.urlencoded({ extended: true }));
const {
  startReservationCleanup
} = require("./jobs/reservationCleanup");

const {
  startOrderEmailJob
} = require("./jobs/orderEmailJob");

const {
  startRefundCleanup
} = require("./jobs/refundCleanup");
// Root route
app.get("/", (req, res) => {
  res.json({
    success: true,
    message: "Welcome to VELORA API"
  });
});

// Health check
app.get("/api/health", (req, res) => {
  res.status(200).json({
    success: true,
    message: "VELORA Backend is running!",
    timestamp: new Date().toISOString()
  });
});

// Authentication routes
app.use("/api/auth", authRoutes);

// Shopping routes
app.use("/api/shop", shopRoutes);

// Product routes
app.use("/api/products", productRoutes);
app.use("/api/reviews", reviewRoutes);
app.use("/api/admin/reviews", adminReviewRoutes);

// Admin product and inventory routes
app.use("/api/admin/coupons", adminCouponRoutes);
app.use("/api/admin", adminProductRoutes);
app.use("/api/addresses", addressRoutes);
app.use("/api/orders", orderRoutes);

// Route not found
app.use((req, res) => {
  res.status(404).json({
    success: false,
    message: "API route not found"
  });
});

// Global error handler
app.use((error, req, res, next) => {
  console.error(error.message);

  res.status(error.status === 400 ? 400 : 500).json({
    success: false,
    message:
      error.status === 400
        ? "Invalid request"
        : "Internal server error"
  });
});

const PORT = process.env.PORT || 5001;

const startServer = async () => {
  try {
    if (!process.env.JWT_SECRET) {
      throw new Error("JWT_SECRET is missing");
    }

    if (process.env.NODE_ENV === "production") {
      if (!process.env.CLIENT_URL) {
        throw new Error(
          "CLIENT_URL is required in production"
        );
      }

      const clientUrl = new URL(process.env.CLIENT_URL);

      if (
        clientUrl.protocol !== "https:" ||
        clientUrl.origin !== process.env.CLIENT_URL
      ) {
        throw new Error(
          "CLIENT_URL must be a valid HTTPS origin"
        );
      }
    }

    await connectDB();

    // Ensure required database indexes
    await Promise.all([
      Cart.createIndexes(),
      Wishlist.createIndexes(),
      Product.createIndexes(),
      Order.createIndexes(),
      PaymentEvent.createIndexes(),
      Coupon.createIndexes(),
      Review.createIndexes(),
      RefreshSession.createIndexes()
    ]);

    startReservationCleanup();
    startOrderEmailJob();
    startRefundCleanup();
    app.listen(PORT, () => {
      console.log("--------------------------------");
      console.log("VELORA Backend Server Started");
      console.log(`Server: http://localhost:${PORT}`);
      console.log("--------------------------------");
    });

  } catch (error) {
    console.error("Server startup failed:", error.message);
    process.exit(1);
  }
};

startServer();