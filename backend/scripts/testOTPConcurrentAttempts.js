require("dotenv").config();

const mongoose = require("mongoose");
const assert = require("node:assert/strict");
const crypto = require("crypto");

const User = require("../models/User");
const OtpVerification = require("../models/OtpVerification");
const OtpRateLimit = require("../models/OtpRateLimit");

const otpEmailService = require("../services/otpEmailService");

let sentEmails = [];
let userId = null;

const purpose = "signup";

// Mock email delivery
otpEmailService.sendOTPEmail = async (
  email,
  otp,
  purpose
) => {
  sentEmails.push({
    email,
    otp,
    purpose
  });

  return {
    accepted: [email]
  };
};

// Import service after applying mock
const {
  createEmailOTP,
  resendEmailOTP,
  verifyEmailOTP
} = require("../services/otpService");

const {
  getRateLimitConfig
} = require("../services/otpRateLimitService");

// Simulate completion of resend cooldown
const completeCooldown = async () => {
  const config = getRateLimitConfig();

  await OtpRateLimit.updateOne(
    { userId, purpose },
    {
      $set: {
        lastSentAt: new Date(
          Date.now() -
          (config.resendSeconds + 1) * 1000
        )
      }
    }
  );
};

// Remove only temporary test records
const clearRecords = async () => {
  await OtpVerification.deleteMany({ userId });
  await OtpRateLimit.deleteMany({ userId });

  sentEmails = [];
};

// Create fresh OTP challenge
const createTestChallenge = async () => {
  const challenge = await createEmailOTP({
    userId,
    purpose
  });

  const correctOTP =
    sentEmails[sentEmails.length - 1].otp;

  // Ensure incorrect OTP differs from actual OTP
  const wrongOTP =
    correctOTP === "111111"
      ? "222222"
      : "111111";

  return {
    challenge,
    correctOTP,
    wrongOTP
  };
};

const runTests = async () => {
  try {
    await mongoose.connect(process.env.MONGO_URI);

    console.log("MongoDB Connected Successfully!");

    await User.init();
    await OtpVerification.init();
    await OtpRateLimit.init();

    const config = getRateLimitConfig();

    const user = await User.create({
      name: "OTP Concurrent Attempts Test",

      email:
        "otp-concurrent-" +
        crypto.randomBytes(8).toString("hex") +
        "@example.com",

      password: crypto.randomBytes(24).toString("hex"),

      role: "customer",
      authProvider: "local",
      isEmailVerified: false
    });

    userId = user._id;

    console.log("Temporary test user created!\n");

    const {
      challenge,
      correctOTP,
      wrongOTP
    } = await createTestChallenge();

    const totalRequests = 20;

    console.log(
      `Sending ${totalRequests} concurrent incorrect OTP requests...\n`
    );

    const startedAt = Date.now();

    // TEST 1: Concurrent incorrect OTP requests
    const results = await Promise.allSettled(
      Array.from(
        { length: totalRequests },
        () =>
          verifyEmailOTP({
            challengeId: challenge.challengeId,
            otp: wrongOTP,
            purpose
          })
      )
    );

    const fulfilled = results.filter(
      result => result.status === "fulfilled"
    );

    const rejected = results.filter(
      result => result.status === "rejected"
    );

    assert.equal(fulfilled.length, 0);
    assert.equal(rejected.length, totalRequests);

    // Reject unexpected infrastructure errors
    for (const result of rejected) {
      assert.match(
        result.reason.message,
        /Incorrect OTP|Maximum OTP attempts exceeded|Too many OTP attempts/
      );
    }

    console.log(
      "PASS 1: All concurrent incorrect OTP requests rejected"
    );

    // TEST 2: Maximum failed attempts enforced
    const record =
      await OtpVerification.findOne({
        challengeId: challenge.challengeId
      });

    assert.ok(record);

    assert.equal(
      record.attempts,
      config.maxAttempts
    );

    console.log(
      "PASS 2: Maximum failed attempts enforced"
    );

    // TEST 3: OTP challenge blocked
    assert.equal(record.status, "blocked");
    assert.equal(record.isUsed, false);

    console.log(
      "PASS 3: OTP challenge correctly blocked"
    );

    // TEST 4: Persistent rate-limit consistency
    const rateLimit =
      await OtpRateLimit.findOne({
        userId,
        purpose
      });

    assert.ok(rateLimit);

    assert.equal(
      rateLimit.failedAttempts,
      config.maxAttempts
    );

    assert.equal(
      rateLimit.failedAttempts,
      record.attempts
    );

    console.log(
      "PASS 4: Persistent failed attempt counter consistent"
    );

    // TEST 5: Lockout duration
    assert.ok(rateLimit.lockedUntil);

    assert.ok(
      rateLimit.lockedUntil.getTime() > Date.now()
    );

    assert.ok(
      rateLimit.lockedUntil.getTime() >=
      startedAt +
      config.lockoutMinutes * 60 * 1000
    );

    assert.ok(
      rateLimit.expiresAt.getTime() >=
      rateLimit.lockedUntil.getTime()
    );

    console.log(
      "PASS 5: Persistent lockout duration enforced"
    );

    // TEST 6: Correct OTP rejected during lockout
    await assert.rejects(
      () =>
        verifyEmailOTP({
          challengeId: challenge.challengeId,
          otp: correctOTP,
          purpose
        }),
      /Maximum OTP attempts exceeded|Too many OTP attempts/
    );

    console.log(
      "PASS 6: Correct OTP rejected during lockout"
    );

    // TEST 7: Resend rejected during lockout
    await completeCooldown();

    await assert.rejects(
      () =>
        resendEmailOTP({
          challengeId: challenge.challengeId,
          purpose
        }),
      /OTP challenge cannot be resent|OTP request limit reached/
    );

    assert.equal(sentEmails.length, 1);

    console.log(
      "PASS 7: Resend rejected during lockout"
    );

    // TEST 8: Fresh challenge cannot bypass lockout
    await assert.rejects(
      () =>
        createEmailOTP({
          userId,
          purpose
        }),
      /OTP request limit reached or resend cooldown active/
    );

    assert.equal(sentEmails.length, 1);

    console.log(
      "PASS 8: New OTP request rejected during lockout"
    );

    // TEST 9: Additional requests cannot increase counter
    const extraResults = await Promise.allSettled(
      Array.from(
        { length: 10 },
        () =>
          verifyEmailOTP({
            challengeId: challenge.challengeId,
            otp: wrongOTP,
            purpose
          })
      )
    );

    assert.ok(
      extraResults.every(
        result => result.status === "rejected"
      )
    );

    const finalRecord =
      await OtpVerification.findOne({
        challengeId: challenge.challengeId
      });

    const finalRateLimit =
      await OtpRateLimit.findOne({
        userId,
        purpose
      });

    assert.equal(
      finalRecord.attempts,
      config.maxAttempts
    );

    assert.equal(
      finalRateLimit.failedAttempts,
      config.maxAttempts
    );

    assert.equal(
      finalRateLimit.lockedUntil.getTime(),
      rateLimit.lockedUntil.getTime()
    );

    assert.equal(finalRecord.status, "blocked");

    console.log(
      "PASS 9: Additional requests cannot exceed attempt limit"
    );

    // TEST 10: Lockout survives OTP deletion
    await OtpVerification.deleteOne({
      challengeId: challenge.challengeId,
      userId
    });

    await assert.rejects(
      () =>
        createEmailOTP({
          userId,
          purpose
        }),
      /OTP request limit reached or resend cooldown active/
    );

    const persistentRecord =
      await OtpRateLimit.findOne({
        userId,
        purpose
      });

    assert.equal(
      persistentRecord.failedAttempts,
      config.maxAttempts
    );

    assert.ok(
      persistentRecord.lockedUntil > new Date()
    );

    assert.equal(sentEmails.length, 1);

    console.log(
      "PASS 10: Lockout survives OTP record deletion"
    );

    console.log("\nConcurrency Test Summary:");

    console.log(
      "Initial concurrent requests:",
      totalRequests
    );

    console.log(
      "Successful incorrect verifications:",
      fulfilled.length
    );

    console.log(
      "Rejected requests:",
      rejected.length
    );

    console.log(
      "Maximum allowed failed attempts:",
      config.maxAttempts
    );

    console.log(
      "Actual recorded failed attempts:",
      finalRateLimit.failedAttempts
    );

    console.log(
      "Lockout duration:",
      config.lockoutMinutes,
      "minutes"
    );

    console.log(
      "\nAll 10 OTP Concurrent Attempts Tests Passed!"
    );

  } catch (error) {
    console.error(
      "\nTEST FAILED:",
      error.message
    );

    process.exitCode = 1;

  } finally {
    try {
      if (userId) {
        await clearRecords();

        await User.deleteOne({
          _id: userId
        });

        console.log(
          "Temporary test user and records removed!"
        );
      }

    } catch (error) {
      console.error(
        "Cleanup failed:",
        error.message
      );

      process.exitCode = 1;

    } finally {
      await mongoose.disconnect();

      console.log("MongoDB Disconnected!");
    }
  }
};

runTests();