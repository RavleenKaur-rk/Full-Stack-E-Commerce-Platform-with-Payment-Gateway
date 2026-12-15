const generateToken = require("../utils/generateToken");

const {
  rotateRefreshSession,
  revokeRefreshSession
} = require("../services/refreshSessionService");

const {
  setRefreshCookie,
  clearRefreshCookie,
  readRefreshCookie
} = require("../utils/refreshCookie");

function publicUser(user) {
  return {
    id: user._id,
    name: user.name,
    email: user.email,
    phone: user.phone,
    role: user.role,
    isEmailVerified: user.isEmailVerified
  };
}

// Renew access token and rotate refresh token
exports.refreshAccessToken = async (req, res) => {
  res.set("Cache-Control", "no-store");

  try {
    const token = readRefreshCookie(req);

    if (!token) {
      return res.status(401).json({
        success: false,
        code: "REFRESH_REQUIRED",
        message: "Please login again"
      });
    }

    const expectedFamily = req.body?.sessionFamily;

    if (
      typeof expectedFamily !== "string" ||
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
        expectedFamily
      )
    ) {
      return res.status(400).json({
        success: false,
        code: "INVALID_SESSION_FAMILY",
        message: "Invalid session information"
      });
    }

    const result = await rotateRefreshSession(
      token,
      req.get("User-Agent") || "",
      expectedFamily
    );

    if (result.sessionMismatch) {
      return res.status(401).json({
        success: false,
        code: "SESSION_MISMATCH",
        message: "Browser account changed. Please login again."
      });
    }

    if (!result.success) {
      clearRefreshCookie(res);

      return res.status(401).json({
        success: false,
        code: "SESSION_EXPIRED",
        message: "Session expired. Please login again."
      });
    }

    const accessToken = generateToken(
      result.user._id,
      result.user.authVersion ?? 0,
      result.tokenFamily
    );

    setRefreshCookie(
      res,
      result.token,
      result.expiresAt
    );

    return res.json({
      success: true,
      token: accessToken,
      user: publicUser(result.user)
    });

  } catch (error) {
    console.error("Session refresh error:", error.name);

    return res.status(503).json({
      success: false,
      message: "Unable to refresh session. Please retry."
    });
  }
};

// Revoke session and remove refresh cookie
exports.logoutUser = async (req, res) => {
  res.set("Cache-Control", "no-store");

  try {
    const token = readRefreshCookie(req);

    if (token) {
      const expectedFamily = req.body?.sessionFamily;

      if (
        typeof expectedFamily !== "string" ||
        !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
          expectedFamily
        )
      ) {
        return res.status(400).json({
          success: false,
          code: "INVALID_SESSION_FAMILY",
          message: "Invalid session information"
        });
      }

      const result = await revokeRefreshSession(
        token,
        expectedFamily
      );

      if (result.sessionMismatch) {
        return res.json({
          success: true,
          sessionMismatch: true,
          message: "Local account signed out"
        });
      }
    }

    clearRefreshCookie(res);

    return res.json({
      success: true,
      message: "Logged out successfully"
    });

  } catch (error) {
    console.error("Logout error:", error.name);

    return res.status(503).json({
      success: false,
      message: "Unable to complete logout. Please retry."
    });
  }
};
