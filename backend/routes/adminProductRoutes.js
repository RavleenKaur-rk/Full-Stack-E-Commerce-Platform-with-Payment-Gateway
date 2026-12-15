const express = require("express");

const protect = require("../middleware/authMiddleware");
const adminOnly = require("../middleware/adminMiddleware");

const {
  getAdminProducts,
  getAdminProduct,
  createProduct,
  updateProduct,
  deleteProduct,
  restoreProduct,
  updateInventory,
  getInventory
} = require("../controllers/adminProductController");

const {
  getCustomers,
  updateCustomerStatus
} = require("../controllers/adminCustomerController");

const {
  getAdminOrders,
  getAdminOrder,
  updateOrderStatus
} = require("../controllers/adminOrderController");

const {
    getAnalytics
  } = require("../controllers/adminAnalyticsController");
const router = express.Router();

// Protect every admin route
router.use(protect);
router.use(adminOnly);

// Product management
router.get("/products", getAdminProducts);
router.get("/products/:id", getAdminProduct);
router.post("/products", createProduct);
router.patch("/products/:id", updateProduct);
router.delete("/products/:id", deleteProduct);

// Restore product
router.patch("/products/:id/restore", restoreProduct);

// Inventory management
router.patch("/products/:id/inventory", updateInventory);
router.get("/inventory", getInventory);

// Customer management
router.get("/customers", getCustomers);
router.patch("/customers/:id/status", updateCustomerStatus);

// Order management
router.get("/orders", getAdminOrders);
router.get("/orders/:id", getAdminOrder);
router.patch("/orders/:id/status", updateOrderStatus);

// Analytics
router.get("/analytics", getAnalytics);
module.exports = router;