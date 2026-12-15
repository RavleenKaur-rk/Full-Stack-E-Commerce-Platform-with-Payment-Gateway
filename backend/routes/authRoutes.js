const express = require("express");
const rateLimit = require("express-rate-limit");

const {
  registerUser,
  loginUser,
  verifyAuthOTP,
  resendAuthOTP,
  forgotPassword,
  resetPassword,
  getProfile
} = require("../controllers/authController");

const protect = require("../middleware/authMiddleware");
const adminOnly = require("../middleware/adminMiddleware");

const {
  refreshAccessToken,
  logoutUser
} = require("../controllers/sessionController");

const router = express.Router();

const refreshLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 60,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    message: "Too many session requests. Please retry later."
  }
});

function verifySessionOrigin(req, res, next) {
  const allowedOrigin =
    process.env.CLIENT_URL || "http://localhost:5173";

  const origin = req.get("Origin");

  if (origin !== allowedOrigin) {
    return res.status(403).json({
      success: false,
      message: "Request origin not allowed"
    });
  }

  return next();
}

router.post(
  "/refresh",
  verifySessionOrigin,
  refreshLimiter,
  refreshAccessToken
);

router.post(
  "/logout",
  verifySessionOrigin,
  refreshLimiter,
  logoutUser
);

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    message: "Too many attempts. Please try again later."
  }
});

router.post(
  "/register",
  verifySessionOrigin,
  authLimiter,
  registerUser
);
router.post(
  "/login",
  verifySessionOrigin,
  authLimiter,
  loginUser
);
router.post(
  "/verify-otp",
  verifySessionOrigin,
  authLimiter,
  verifyAuthOTP
);
router.post(
  "/resend-otp",
  verifySessionOrigin,
  authLimiter,
  resendAuthOTP
);
router.post(
  "/forgot-password",
  verifySessionOrigin,
  authLimiter,
  forgotPassword
);
router.post(
  "/reset-password",
  verifySessionOrigin,
  authLimiter,
  resetPassword
);

router.get("/profile", protect, getProfile);

router.get("/admin-check", protect, adminOnly, (req, res) => {
  res.json({
    success: true,
    message: "Admin access granted"
  });
});

module.exports = router;