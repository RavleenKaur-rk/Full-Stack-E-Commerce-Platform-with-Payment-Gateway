const express = require("express");

const protect = require("../middleware/authMiddleware");

const {
  getCart,
  addToCart,
  updateCart,
  removeFromCart,
  getWishlist,
  toggleWishlist,
  removeFromWishlist
} = require("../controllers/shopController");

const router = express.Router();

// All shopping routes require authentication
router.use(protect);

// Cart routes
router.get("/cart", getCart);
router.post("/cart/add", addToCart);
router.patch("/cart/update", updateCart);
router.delete("/cart/remove", removeFromCart);

// Wishlist routes
router.get("/wishlist", getWishlist);
router.post("/wishlist/toggle", toggleWishlist);
router.delete("/wishlist/remove", removeFromWishlist);

module.exports = router;