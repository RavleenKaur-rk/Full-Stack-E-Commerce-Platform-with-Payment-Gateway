const OtpRateLimit = require("../models/OtpRateLimit");

const getRateLimitConfig = () => {
  const config = {
    maxAttempts: Number(
      process.env.OTP_MAX_ATTEMPTS || 5
    ),
    resendSeconds: Number(
      process.env.OTP_RESEND_SECONDS || 30
    ),
    maxResends: Number(
      process.env.OTP_MAX_RESENDS || 3
    ),
    lockoutMinutes: Number(
      process.env.OTP_LOCKOUT_MINUTES || 15
    )
  };

  for (const value of Object.values(config)) {
    if (!Number.isSafeInteger(value) || value < 1) {
      throw new Error("Invalid OTP rate limit configuration");
    }
  }

  if (config.maxAttempts > 5) {
    throw new Error("Maximum OTP attempts cannot exceed 5");
  }

  return config;
};

// Initialize persistent rate-limit record
const initializeRateLimit = async ({
  userId,
  purpose,
  session = null
}) => {
  const config = getRateLimitConfig();
  const now = new Date();

  const expiresAt = new Date(
    now.getTime() +
    config.lockoutMinutes * 60 * 1000
  );

  const deleteAt = new Date(
    expiresAt.getTime() +
    config.resendSeconds * 1000 +
    60000
  );

  await OtpRateLimit.init();

  try {
    await OtpRateLimit.updateOne(
      { userId, purpose },
      {
        $setOnInsert: {
          userId,
          purpose,
          requestCount: 0,
          resendCount: 0,
          failedAttempts: 0,
          lastSentAt: null,
          lockedUntil: null,
          windowStartedAt: now,
          expiresAt,
          deleteAt
        }
      },
      { upsert: true, session }
    );
  } catch (error) {
    if (error.code !== 11000 || session) {
      throw error;
    }
  }

  await OtpRateLimit.updateOne(
    {
      userId,
      purpose,
      expiresAt: { $lte: now },
      $or: [
        { lockedUntil: null },
        { lockedUntil: { $lte: now } }
      ]
    },
    {
      $set: {
        requestCount: 0,
        resendCount: 0,
        failedAttempts: 0,
        lockedUntil: null,
        windowStartedAt: now,
        expiresAt,
        deleteAt
      }
    },
    { session }
  );

  const record = await OtpRateLimit.findOne({
    userId,
    purpose
  }).session(session);

  if (!record) {
    throw new Error(
      "Rate limit record unavailable. Please retry."
    );
  }

  return record;
};

// Check verification permission
const assertVerificationAllowed = async ({
  userId,
  purpose,
  session = null
}) => {
  const config = getRateLimitConfig();

  const record = await initializeRateLimit({
    userId,
    purpose,
    session
  });

  if (
    record.lockedUntil &&
    record.lockedUntil > new Date()
  ) {
    throw new Error(
      "Too many OTP attempts. Please try again later."
    );
  }

  if (record.failedAttempts >= config.maxAttempts) {
    throw new Error("Maximum OTP attempts exceeded");
  }

  return record;
};

// Reserve initial OTP or resend request
const reserveOTPRequest = async ({
  userId,
  purpose,
  session = null
}) => {
  const config = getRateLimitConfig();

  await initializeRateLimit({
    userId,
    purpose,
    session
  });

  const now = new Date();

  const cooldownTime = new Date(
    now.getTime() -
    config.resendSeconds * 1000
  );

  const maxRequests = config.maxResends + 1;

  const record = await OtpRateLimit.findOneAndUpdate(
    {
      userId,
      purpose,
      expiresAt: { $gt: now },
      requestCount: { $lt: maxRequests },
      failedAttempts: { $lt: config.maxAttempts },

      $and: [
        {
          $or: [
            { lockedUntil: null },
            { lockedUntil: { $lte: now } }
          ]
        },
        {
          $or: [
            { lastSentAt: null },
            { lastSentAt: { $lte: cooldownTime } }
          ]
        }
      ]
    },
    [
      {
        $set: {
          requestCount: {
            $add: ["$requestCount", 1]
          },
          resendCount: {
            $cond: [
              { $gt: ["$requestCount", 0] },
              { $add: ["$resendCount", 1] },
              "$resendCount"
            ]
          },
          lastSentAt: now,
          deleteAt: {
            $max: [
              "$deleteAt",
              new Date(
                now.getTime() +
                config.resendSeconds * 1000 +
                60000
              )
            ]
          }
        }
      }
    ],
    {
      returnDocument: "after",
      updatePipeline: true,
      session
    }
  );

  if (!record) {
    throw new Error(
      "OTP request limit reached or resend cooldown active"
    );
  }

  return {
    requestCount: record.requestCount,
    resendCount: record.resendCount,
    remainingRequests:
      maxRequests - record.requestCount
  };
};

// Record incorrect OTP attempt
const recordFailedAttempt = async ({
  userId,
  purpose,
  session = null
}) => {
  const config = getRateLimitConfig();

  await initializeRateLimit({
    userId,
    purpose,
    session
  });

  const now = new Date();

  const lockoutUntil = new Date(
    now.getTime() +
    config.lockoutMinutes * 60 * 1000
  );

  const record = await OtpRateLimit.findOneAndUpdate(
    {
      userId,
      purpose,
      expiresAt: { $gt: now },
      failedAttempts: { $lt: config.maxAttempts },

      $or: [
        { lockedUntil: null },
        { lockedUntil: { $lte: now } }
      ]
    },
    [
      {
        $set: {
          failedAttempts: {
            $add: ["$failedAttempts", 1]
          }
        }
      },
      {
        $set: {
          lockedUntil: {
            $cond: [
              {
                $gte: [
                  "$failedAttempts",
                  config.maxAttempts
                ]
              },
              lockoutUntil,
              "$lockedUntil"
            ]
          },

          expiresAt: {
            $cond: [
              {
                $gte: [
                  "$failedAttempts",
                  config.maxAttempts
                ]
              },
              {
                $max: [
                  "$expiresAt",
                  lockoutUntil
                ]
              },
              "$expiresAt"
            ]
          },
          deleteAt: {
            $cond: [
              {
                $gte: [
                  "$failedAttempts",
                  config.maxAttempts
                ]
              },
              {
                $max: [
                  "$deleteAt",
                  new Date(
                    lockoutUntil.getTime() +
                    config.resendSeconds * 1000 +
                    60000
                  )
                ]
              },
              "$deleteAt"
            ]
          }
        }
      }
    ],
    {
      returnDocument: "after",
      updatePipeline: true,
      session
    }
  );

  if (!record) {
    throw new Error(
      "Maximum OTP attempts exceeded or window expired"
    );
  }

  return {
    failedAttempts: record.failedAttempts,

    remainingAttempts: Math.max(
      0,
      config.maxAttempts - record.failedAttempts
    ),

    isLocked: Boolean(
      record.lockedUntil &&
      record.lockedUntil > now
    ),

    lockedUntil: record.lockedUntil
  };
};

module.exports = {
  getRateLimitConfig,
  initializeRateLimit,
  assertVerificationAllowed,
  reserveOTPRequest,
  recordFailedAttempt
};