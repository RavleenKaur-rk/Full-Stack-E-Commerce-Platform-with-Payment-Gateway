const mongoose = require("mongoose");
const RefreshSession = require("../models/RefreshSession");
const User = require("../models/User");

const {
  generateRefreshToken,
  hashRefreshToken,
  generateTokenFamily,
  isValidRefreshToken,
  getRefreshExpiry
} = require("../utils/refreshTokenUtils");

// Create a new session after successful authentication
async function createRefreshSession(user, userAgent = "") {
  if (!user.isActive || !user.isEmailVerified) {
    throw new Error("Account unavailable");
  }

  const token = generateRefreshToken();
  const expiresAt = getRefreshExpiry();

  const record = await RefreshSession.create({
    userId: user._id,
    tokenHash: hashRefreshToken(token),
    tokenFamily: generateTokenFamily(),
    status: "active",
    expiresAt,
    authVersion: user.authVersion ?? 0,
    userAgent: String(userAgent).slice(0, 500)
  });

  return {
    token,
    expiresAt,
    tokenFamily: record.tokenFamily
  };
}

// Rotate refresh token using a database transaction
async function rotateRefreshSession(
  token,
  userAgent = "",
  expectedFamily
) {
  if (!isValidRefreshToken(token)) {
    return { success: false };
  }

  const session = await mongoose.startSession();

  try {
    return await session.withTransaction(async () => {
      const now = new Date();

      const current = await RefreshSession.findOne({
        tokenHash: hashRefreshToken(token)
      }).session(session);

      if (!current || current.expiresAt <= now) {
        return { success: false };
      }

      // Prevent another browser account from rotating this session
      if (current.tokenFamily !== expectedFamily) {
        return {
          success: false,
          sessionMismatch: true
        };
      }

      // Detect reuse of an already rotated token
      if (current.status === "rotated") {
        await RefreshSession.updateMany(
          {
            tokenFamily: current.tokenFamily,
            status: "active"
          },
          {
            $set: {
              status: "revoked",
              revokedAt: now,
              revokeReason: "token-reuse-detected"
            }
          },
          { session }
        );

        return {
          success: false,
          reuseDetected: true
        };
      }

      if (current.status !== "active") {
        return { success: false };
      }

      const user = await User.findById(
        current.userId
      ).session(session);

      if (
        !user ||
        !user.isActive ||
        !user.isEmailVerified ||
        (user.authVersion ?? 0) !== current.authVersion
      ) {
        await RefreshSession.updateMany(
          {
            tokenFamily: current.tokenFamily,
            status: "active"
          },
          {
            $set: {
              status: "revoked",
              revokedAt: now,
              revokeReason: "account-unavailable"
            }
          },
          { session }
        );

        return { success: false };
      }

      const nextToken = generateRefreshToken();

      // Keep the original absolute session expiry
      const expiresAt = current.expiresAt;

      const updated = await RefreshSession.updateOne(
        {
          _id: current._id,
          status: "active"
        },
        {
          $set: {
            status: "rotated",
            rotatedAt: now,
            lastUsedAt: now
          }
        },
        { session }
      );

      if (updated.modifiedCount !== 1) {
        throw new Error("Session rotation conflict");
      }

      await RefreshSession.create(
        [{
          userId: user._id,
          tokenHash: hashRefreshToken(nextToken),
          tokenFamily: current.tokenFamily,
          status: "active",
          expiresAt,
          authVersion: user.authVersion ?? 0,
          lastUsedAt: now,
          userAgent: String(userAgent).slice(0, 500)
        }],
        { session }
      );

      return {
        success: true,
        token: nextToken,
        expiresAt,
        tokenFamily: current.tokenFamily,
        user
      };

    }, {
      readConcern: { level: "snapshot" },
      writeConcern: { w: "majority" },
      readPreference: "primary"
    });

  } finally {
    await session.endSession();
  }
}

// Revoke the current login session
async function revokeRefreshSession(
  token,
  expectedFamily = null
) {
  if (!isValidRefreshToken(token)) {
    return { success: true };
  }

  const session = await mongoose.startSession();

  try {
    return await session.withTransaction(async () => {
      const record = await RefreshSession.findOne({
        tokenHash: hashRefreshToken(token)
      }).session(session);

      if (!record) {
        return { success: true };
      }

      if (
        expectedFamily &&
        record.tokenFamily !== expectedFamily
      ) {
        return {
          success: false,
          sessionMismatch: true
        };
      }

      await RefreshSession.updateMany(
        {
          tokenFamily: record.tokenFamily,
          status: "active"
        },
        {
          $set: {
            status: "revoked",
            revokedAt: new Date(),
            revokeReason: "logout"
          }
        },
        { session }
      );

      return { success: true };

    }, {
      readConcern: { level: "snapshot" },
      writeConcern: { w: "majority" },
      readPreference: "primary"
    });

  } finally {
    await session.endSession();
  }
}

// Revoke every session belonging to a user
async function revokeAllUserSessions(
  userId,
  reason = "security-update",
  session = null
) {
  return RefreshSession.updateMany(
    {
      userId,
      status: "active"
    },
    {
      $set: {
        status: "revoked",
        revokedAt: new Date(),
        revokeReason: String(reason).slice(0, 100)
      }
    },
    session ? { session } : {}
  );
}

module.exports = {
  createRefreshSession,
  rotateRefreshSession,
  revokeRefreshSession,
  revokeAllUserSessions
};
