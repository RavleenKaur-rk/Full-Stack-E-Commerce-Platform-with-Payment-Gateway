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

const Cart = require("./models/Cart");
const Wishlist = require("./models/Wishlist");
const Product = require("./models/Product");

const app = express();

app.use(helmet());

app.use(
  cors({
    origin:
      process.env.CLIENT_URL || "http://localhost:5173",
    credentials: true
  })
);

app.use(cookieParser());

app.use(express.json({ limit: "1mb" }));
app.use(express.urlencoded({ extended: true }));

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

// Admin product and inventory routes
app.use("/api/admin", adminProductRoutes);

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

    await connectDB();

    // Ensure required database indexes
    await Promise.all([
      Cart.createIndexes(),
      Wishlist.createIndexes(),
      Product.createIndexes()
    ]);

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