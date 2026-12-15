const express = require("express");

const protect = require("../middleware/authMiddleware");
const adminOnly = require("../middleware/adminMiddleware");

const {
  getCoupons,
  createCoupon,
  updateCoupon,
  deactivateCoupon,
  restoreCoupon
} = require("../controllers/adminCouponController");

const router = express.Router();

router.use(protect);
router.use(adminOnly);

router.get("/", getCoupons);

router.post("/", createCoupon);

router.patch("/:id", updateCoupon);

router.delete("/:id", deactivateCoupon);

router.patch("/:id/restore", restoreCoupon);

module.exports = router;
