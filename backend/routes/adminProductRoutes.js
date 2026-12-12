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

module.exports = router;