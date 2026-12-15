const mongoose = require("mongoose");

const User = require("../models/User");
const OtpVerification = require("../models/OtpVerification");
const OtpRateLimit = require("../models/OtpRateLimit");

const {
  generateOTP,
  generateChallengeId,
  hashOTP,
  verifyOTP,
  getOTPExpiry
} = require("../utils/otpUtils");

const { sendOTPEmail } = require("./otpEmailService");

const {
  getRateLimitConfig,
  initializeRateLimit,
  assertVerificationAllowed,
  reserveOTPRequest,
  recordFailedAttempt
} = require("./otpRateLimitService");

const allowedPurposes = [
  "signup",
  "login",
  "reset-password",
  "admin-activation"
];

// Validate authentication purpose
const validatePurpose = (purpose) => {
  if (!allowedPurposes.includes(purpose)) {
    throw new Error("Invalid OTP purpose");
  }
};

// Validate challenge ID
const validateChallengeId = (challengeId) => {
  if (
    typeof challengeId !== "string" ||
    !/^[a-f0-9]{32}$/.test(challengeId)
  ) {
    throw new Error("Invalid challenge ID");
  }
};

// Execute MongoDB transaction
const runTransaction = async (operation) => {
  await OtpVerification.init();
  await OtpRateLimit.init();

  const session = await mongoose.startSession();

  try {
    return await session.withTransaction(
      () => operation(session),
      {
        readConcern: { level: "snapshot" },
        writeConcern: { w: "majority" },
        readPreference: "primary"
      }
    );
  } finally {
    await session.endSession();
  }
};

// Validate associated user
const getValidUser = async ({
  userId,
  purpose,
  session
}) => {
  const user = await User.findById(userId)
    .session(session);

  if (!user || !user.isActive) {
    throw new Error("User not found or inactive");
  }

  if (purpose === "admin-activation") {
    if (
      user.role !== "admin" ||
      user.authProvider !== "local" ||
      user.isEmailVerified
    ) {
      throw new Error("Invalid admin activation request");
    }

    return user;
  }

  if (
    purpose !== "signup" &&
    !user.isEmailVerified
  ) {
    throw new Error("Email verification required");
  }

  if (
    purpose === "signup" &&
    user.isEmailVerified
  ) {
    throw new Error("Email is already verified");
  }

  return user;
};

// Send email outside database transaction
const deliverEmailOTP = async ({
  verification,
  otp
}) => {
  try {
    const delivery = await sendOTPEmail(
      verification.destination,
      otp,
      verification.purpose
    );

    if (!delivery?.accepted?.length) {
      throw new Error("Email was not accepted");
    }

    const activated =
      await OtpVerification.findOneAndUpdate(
        {
          _id: verification._id,
          challengeId: verification.challengeId,
          status: "pending",
          expiresAt: { $gt: new Date() }
        },
        {
          $set: {
            status: "active",
            lastSentAt: new Date()
          }
        },
        {
          returnDocument: "after"
        }
      );

    if (!activated) {
      throw new Error(
        "OTP challenge could not be activated"
      );
    }

    return {
      challengeId: activated.challengeId,
      method: activated.method,
      purpose: activated.purpose,
      expiresAt: activated.expiresAt
    };

  } catch (error) {
    await OtpVerification.updateOne(
      {
        _id: verification._id,
        challengeId: verification.challengeId,
        status: "pending"
      },
      {
        $set: { status: "failed" }
      }
    );

    throw new Error(
      "Unable to complete OTP delivery"
    );
  }
};

// Generate OTP different from previous OTP
const generateFreshOTP = (
  previousChallenge = null
) => {
  if (!previousChallenge) {
    return generateOTP();
  }

  if (
    !/^[a-f0-9]{64}$/i.test(
      previousChallenge.otpHash || ""
    )
  ) {
    throw new Error("Invalid previous OTP hash");
  }

  const maxGenerationAttempts = 10;

  for (
    let attempt = 0;
    attempt < maxGenerationAttempts;
    attempt++
  ) {
    const otp = generateOTP();

    const isRepeated = verifyOTP(
      otp,
      previousChallenge.otpHash,
      previousChallenge.challengeId
    );

    if (!isRepeated) {
      return otp;
    }
  }

  throw new Error(
    "Unable to generate a different OTP. Please retry."
  );
};

// Prepare new OTP challenge
const prepareChallenge = async ({
  user,
  purpose,
  session,
  previousChallenge = null
}) => {
  const config = getRateLimitConfig();

  const rateLimit = await initializeRateLimit({
    userId: user._id,
    purpose,
    session
  });

  // Prevent consecutive identical OTPs
  const otp = generateFreshOTP(previousChallenge);

  const challengeId = generateChallengeId();

  const otpHash = hashOTP(
    otp,
    challengeId
  );

  // Prevent challenge from outliving rate-limit window
  const expiresAt = new Date(
    Math.min(
      getOTPExpiry().getTime(),
      rateLimit.expiresAt.getTime()
    )
  );

  if (expiresAt <= new Date()) {
    throw new Error(
      "OTP request window expired. Please retry."
    );
  }

  const [verification] =
    await OtpVerification.create(
      [
        {
          challengeId,
          userId: user._id,
          destination: user.email,
          method: "email",
          purpose,
          otpHash,

          attempts: rateLimit.failedAttempts,
          maxAttempts: config.maxAttempts,

          isUsed: false,
          status: "pending",
          lastSentAt: new Date(),
          expiresAt
        }
      ],
      { session }
    );

  return {
    verification,
    otp
  };
};

// Create and send initial email OTP
const createEmailOTP = async ({
  userId,
  purpose
}) => {
  validatePurpose(purpose);

  const prepared = await runTransaction(
    async (session) => {
      const user = await getValidUser({
        userId,
        purpose,
        session
      });

      await OtpVerification.updateMany(
        {
          userId: user._id,
          purpose,
          status: {
            $in: ["pending", "active"]
          },
          expiresAt: {
            $lte: new Date()
          }
        },
        {
          $set: {
            status: "expired"
          }
        },
        { session }
      );

      const existingChallenge =
        await OtpVerification.findOne({
          userId: user._id,
          purpose,
          status: {
            $in: ["pending", "active"]
          }
        }).session(session);

      if (existingChallenge) {
        throw new Error(
          "An OTP challenge already exists"
        );
      }

      await reserveOTPRequest({
        userId: user._id,
        purpose,
        session
      });

      return prepareChallenge({
        user,
        purpose,
        session
      });
    }
  );

  return deliverEmailOTP(prepared);
};

// Resend email OTP
const resendEmailOTP = async ({
  challengeId,
  purpose
}) => {
  validatePurpose(purpose);
  validateChallengeId(challengeId);

  const prepared = await runTransaction(
    async (session) => {
      const previous =
        await OtpVerification.findOne({
          challengeId,
          purpose,
          method: "email"
        })
          .select("+otpHash")
          .session(session);

      if (!previous) {
        throw new Error(
          "OTP challenge not found or expired"
        );
      }

      if (
        previous.isUsed ||
        previous.status === "verified"
      ) {
        throw new Error(
          "OTP has already been verified"
        );
      }

      if (
        !["active", "failed"].includes(
          previous.status
        ) ||
        previous.expiresAt <= new Date()
      ) {
        throw new Error(
          "OTP challenge cannot be resent"
        );
      }

      const user = await getValidUser({
        userId: previous.userId,
        purpose,
        session
      });

      if (user.email !== previous.destination) {
        throw new Error(
          "Invalid verification destination"
        );
      }

      await reserveOTPRequest({
        userId: user._id,
        purpose,
        session
      });

      // Invalidate old challenge
      const invalidated =
        await OtpVerification.updateOne(
          {
            _id: previous._id,
            challengeId,
            isUsed: false,
            status: {
              $in: ["active", "failed"]
            }
          },
          {
            $set: {
              status: "invalidated"
            }
          },
          { session }
        );

      if (invalidated.modifiedCount !== 1) {
        throw new Error(
          "OTP challenge is no longer active"
        );
      }

      // Pass previous challenge to prevent OTP repetition
      return prepareChallenge({
        user,
        purpose,
        session,
        previousChallenge: previous
      });
    }
  );

  return deliverEmailOTP(prepared);
};

// Verify email OTP
const verifyEmailOTP = async ({
  challengeId,
  otp,
  purpose
}) => {
  validatePurpose(purpose);
  validateChallengeId(challengeId);

  if (
    typeof otp !== "string" ||
    !/^\d{6}$/.test(otp)
  ) {
    throw new Error(
      "OTP must contain 6 digits"
    );
  }

  const result = await runTransaction(
    async (session) => {
      const record =
        await OtpVerification.findOne({
          challengeId,
          purpose,
          method: "email"
        })
          .select("+otpHash")
          .session(session);

      if (!record) {
        throw new Error(
          "OTP is invalid or expired"
        );
      }

      if (
        record.isUsed ||
        record.status === "verified"
      ) {
        throw new Error(
          "OTP has already been used"
        );
      }

      if (record.expiresAt <= new Date()) {
        await OtpVerification.updateOne(
          {
            _id: record._id,
            status: "active"
          },
          {
            $set: {
              status: "expired"
            }
          },
          { session }
        );

        return {
          error: "OTP has expired"
        };
      }

      if (
        record.status === "blocked" ||
        record.attempts >= record.maxAttempts
      ) {
        throw new Error(
          "Maximum OTP attempts exceeded"
        );
      }

      if (record.status !== "active") {
        throw new Error(
          "OTP challenge is not active"
        );
      }

      const user = await getValidUser({
        userId: record.userId,
        purpose,
        session
      });

      if (user.email !== record.destination) {
        throw new Error(
          "Invalid verification request"
        );
      }

      const rateLimit =
        await assertVerificationAllowed({
          userId: user._id,
          purpose,
          session
        });

      // Reject challenges from an earlier window
      if (
        record.createdAt <
        rateLimit.windowStartedAt
      ) {
        throw new Error(
          "OTP is invalid or expired"
        );
      }

      const isCorrect = verifyOTP(
        otp,
        record.otpHash,
        record.challengeId
      );

      const challengeFilter = {
        _id: record._id,
        challengeId,
        otpHash: record.otpHash,
        status: "active",
        isUsed: false,
        expiresAt: {
          $gt: new Date()
        }
      };

      // Handle incorrect OTP
      if (!isCorrect) {
        const failed =
          await recordFailedAttempt({
            userId: user._id,
            purpose,
            session
          });

        const updated =
          await OtpVerification.updateOne(
            challengeFilter,
            {
              $set: {
                attempts: failed.failedAttempts,

                status: failed.isLocked
                  ? "blocked"
                  : "active"
              }
            },
            { session }
          );

        if (updated.modifiedCount !== 1) {
          throw new Error(
            "OTP challenge is no longer active"
          );
        }

        // Return error instead of throwing inside
        // transaction so failed attempts are committed
        return {
          error: failed.isLocked
            ? "Maximum OTP attempts exceeded"
            : `Incorrect OTP. ${failed.remainingAttempts} attempts remaining`
        };
      }

      // Consume correct OTP atomically
      const verified =
        await OtpVerification.findOneAndUpdate(
          challengeFilter,
          {
            $set: {
              status: "verified",
              isUsed: true,
              verifiedAt: new Date()
            }
          },
          {
            returnDocument: "after",
            session
          }
        );

      if (!verified) {
        throw new Error(
          "OTP challenge is no longer active"
        );
      }

      // Activate administrator within the OTP transaction
      if (purpose === "admin-activation") {
        const activated = await User.updateOne(
          {
            _id: user._id,
            email: record.destination,
            role: "admin",
            authProvider: "local",
            isActive: true,
            isEmailVerified: { $ne: true }
          },
          {
            $set: {
              isEmailVerified: true,
              lastLogin: new Date()
            }
          },
          { session }
        );

        if (activated.modifiedCount !== 1) {
          throw new Error("Admin account activation failed");
        }
      }

      return {
        verified: true,
        userId: verified.userId.toString(),
        purpose: verified.purpose,
        method: verified.method,
        destination: verified.destination
      };
    }
  );

  // Throw only after transaction commits
  if (result.error) {
    throw new Error(result.error);
  }

  return result;
};

module.exports = {
  createEmailOTP,
  resendEmailOTP,
  verifyEmailOTP
};