const jwt = require("jsonwebtoken");
const User = require("../models/User");
const RefreshSession = require("../models/RefreshSession");

const protect = async (req, res, next) => {
  try {
    const authorization = req.headers.authorization;

    if (
      !authorization ||
      !authorization.startsWith("Bearer ")
    ) {
      return res.status(401).json({
        success: false,
        code: "AUTH_REQUIRED",
        message: "Authentication required"
      });
    }

    const token = authorization.split(" ")[1];

    const decoded = jwt.verify(
      token,
      process.env.JWT_SECRET,
      { algorithms: ["HS256"] }
    );

    if (
      !decoded.id ||
      decoded.type !== "access" ||
      !Number.isInteger(decoded.authVersion) ||
      typeof decoded.sid !== "string"
    ) {
      return res.status(401).json({
        success: false,
        code: "INVALID_TOKEN",
        message: "Invalid authentication token"
      });
    }

    const user = await User.findById(decoded.id);

    if (
      !user ||
      !user.isActive ||
      !user.isEmailVerified ||
      (user.authVersion ?? 0) !== decoded.authVersion
    ) {
      return res.status(401).json({
        success: false,
        code: "SESSION_REVOKED",
        message: "User session is no longer valid"
      });
    }

    const activeSession = await RefreshSession.exists({
      userId: user._id,
      tokenFamily: decoded.sid,
      authVersion: decoded.authVersion,
      status: "active",
      expiresAt: { $gt: new Date() }
    });

    if (!activeSession) {
      return res.status(401).json({
        success: false,
        code: "SESSION_REVOKED",
        message: "Session expired or revoked"
      });
    }

    req.user = user;
    req.authSession = decoded.sid;

    return next();

  } catch (error) {
    if (error.name === "TokenExpiredError") {
      return res.status(401).json({
        success: false,
        code: "TOKEN_EXPIRED",
        message: "Access token expired"
      });
    }

    if (
      error.name === "JsonWebTokenError" ||
      error.name === "NotBeforeError" ||
      error.name === "CastError"
    ) {
      return res.status(401).json({
        success: false,
        code: "INVALID_TOKEN",
        message: "Invalid authentication token"
      });
    }

    console.error("Authentication error:", error.name);

    return res.status(500).json({
      success: false,
      message: "Unable to verify authentication"
    });
  }
};

module.exports = protect;
