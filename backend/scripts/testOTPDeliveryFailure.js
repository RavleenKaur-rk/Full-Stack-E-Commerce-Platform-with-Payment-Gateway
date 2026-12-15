require("dotenv").config();

const mongoose = require("mongoose");
const assert = require("node:assert/strict");
const crypto = require("crypto");

const User = require("../models/User");
const OtpVerification = require("../models/OtpVerification");
const OtpRateLimit = require("../models/OtpRateLimit");

const otpEmailService = require("../services/otpEmailService");

let deliveryMode = "failure";
let deliveryAttempts = [];
let userId = null;

const purpose = "signup";

// Mock SMTP delivery
otpEmailService.sendOTPEmail = async (
  email,
  otp,
  purpose
) => {
  deliveryAttempts.push({
    email,
    otp,
    purpose
  });

  if (deliveryMode === "failure") {
    throw new Error("Simulated SMTP connection failure");
  }

  if (deliveryMode === "rejected") {
    return {
      accepted: [],
      rejected: [email]
    };
  }

  return {
    accepted: [email],
    rejected: []
  };
};

// Import OTP service after applying mock
const {
  createEmailOTP,
  resendEmailOTP,
  verifyEmailOTP
} = require("../services/otpService");

// Simulate completion of resend cooldown
const completeCooldown = async () => {
  const seconds = Number(
    process.env.OTP_RESEND_SECONDS || 30
  );

  await OtpRateLimit.updateOne(
    { userId, purpose },
    {
      $set: {
        lastSentAt: new Date(
          Date.now() - (seconds + 1) * 1000
        )
      }
    }
  );
};

// Remove only temporary test records
const clearRecords = async () => {
  await OtpVerification.deleteMany({ userId });
  await OtpRateLimit.deleteMany({ userId });
};

const runTests = async () => {
  try {
    await mongoose.connect(process.env.MONGO_URI);

    console.log("MongoDB Connected Successfully!");

    await User.init();
    await OtpVerification.init();
    await OtpRateLimit.init();

    const user = await User.create({
      name: "OTP Delivery Failure Test",

      email:
        "otp-delivery-" +
        crypto.randomBytes(8).toString("hex") +
        "@example.com",

      password: crypto.randomBytes(24).toString("hex"),

      role: "customer",
      authProvider: "local",
      isEmailVerified: false
    });

    userId = user._id;

    console.log("Temporary test user created!\n");

    // TEST 1: SMTP connection failure
    deliveryMode = "failure";

    await assert.rejects(
      () =>
        createEmailOTP({
          userId,
          purpose
        }),
      /Unable to complete OTP delivery/
    );

    const failedChallenge =
      await OtpVerification.findOne({
        userId,
        purpose
      });

    assert.ok(failedChallenge);
    assert.equal(failedChallenge.status, "failed");
    assert.equal(failedChallenge.isUsed, false);

    console.log(
      "PASS 1: SMTP failure handled correctly"
    );

    // TEST 2: Failed OTP cannot be verified
    await assert.rejects(
      () =>
        verifyEmailOTP({
          challengeId: failedChallenge.challengeId,
          otp: deliveryAttempts[0].otp,
          purpose
        }),
      /OTP challenge is not active/
    );

    console.log(
      "PASS 2: Undelivered OTP verification rejected"
    );

    // TEST 3: Failed delivery counts as request
    const initialRateLimit =
      await OtpRateLimit.findOne({
        userId,
        purpose
      });

    assert.equal(initialRateLimit.requestCount, 1);

    console.log(
      "PASS 3: Failed delivery counted in request limit"
    );

    // TEST 4: Immediate resend rejected
    await assert.rejects(
      () =>
        resendEmailOTP({
          challengeId: failedChallenge.challengeId,
          purpose
        }),
      /OTP request limit reached or resend cooldown active/
    );

    assert.equal(deliveryAttempts.length, 1);

    console.log(
      "PASS 4: Immediate resend after failure rejected"
    );

    await completeCooldown();

    // TEST 5: SMTP recipient rejection
    deliveryMode = "rejected";

    await assert.rejects(
      () =>
        resendEmailOTP({
          challengeId: failedChallenge.challengeId,
          purpose
        }),
      /Unable to complete OTP delivery/
    );

    const previousChallenge =
      await OtpVerification.findOne({
        challengeId: failedChallenge.challengeId
      });

    assert.equal(
      previousChallenge.status,
      "invalidated"
    );

    const rejectedChallenge =
      await OtpVerification.findOne({
        userId,
        purpose,
        status: "failed"
      });

    assert.ok(rejectedChallenge);

    console.log(
      "PASS 5: SMTP recipient rejection handled"
    );

    // TEST 6: Failed resend counted
    const rateAfterRejection =
      await OtpRateLimit.findOne({
        userId,
        purpose
      });

    assert.equal(rateAfterRejection.requestCount, 2);
    assert.equal(rateAfterRejection.resendCount, 1);

    console.log(
      "PASS 6: Failed resend counted correctly"
    );

    await completeCooldown();

    // TEST 7: SMTP service recovers
    deliveryMode = "success";

    const recoveredChallenge =
      await resendEmailOTP({
        challengeId: rejectedChallenge.challengeId,
        purpose
      });

    const recoveredRecord =
      await OtpVerification.findOne({
        challengeId: recoveredChallenge.challengeId
      });

    assert.equal(recoveredRecord.status, "active");

    assert.notEqual(
      recoveredChallenge.challengeId,
      rejectedChallenge.challengeId
    );

    console.log(
      "PASS 7: OTP delivery recovered successfully"
    );

    // TEST 8: Previous failed challenge invalidated
    const oldRecord =
      await OtpVerification.findOne({
        challengeId: rejectedChallenge.challengeId
      });

    assert.equal(oldRecord.status, "invalidated");

    console.log(
      "PASS 8: Previous failed challenge invalidated"
    );

    // TEST 9: Recovered OTP successfully verified
    const latestDelivery =
      deliveryAttempts[deliveryAttempts.length - 1];

    const verified = await verifyEmailOTP({
      challengeId: recoveredChallenge.challengeId,
      otp: latestDelivery.otp,
      purpose
    });

    assert.equal(verified.verified, true);

    console.log(
      "PASS 9: Recovered OTP successfully verified"
    );

    // Reset temporary records
    await clearRecords();

    deliveryAttempts = [];
    deliveryMode = "failure";

    // TEST 10: Failed deliveries cannot bypass limit
    const maxRequests =
      Number(process.env.OTP_MAX_RESENDS || 3) + 1;

    await assert.rejects(
      () =>
        createEmailOTP({
          userId,
          purpose
        }),
      /Unable to complete OTP delivery/
    );

    let latestFailed =
      await OtpVerification.findOne({
        userId,
        purpose,
        status: "failed"
      });

    for (let i = 1; i < maxRequests; i++) {
      await completeCooldown();

      await assert.rejects(
        () =>
          resendEmailOTP({
            challengeId: latestFailed.challengeId,
            purpose
          }),
        /Unable to complete OTP delivery/
      );

      latestFailed =
        await OtpVerification.findOne({
          userId,
          purpose,
          status: "failed"
        });

      assert.ok(latestFailed);
    }

    await completeCooldown();

    deliveryMode = "success";

    await assert.rejects(
      () =>
        resendEmailOTP({
          challengeId: latestFailed.challengeId,
          purpose
        }),
      /OTP request limit reached or resend cooldown active/
    );

    const finalRateLimit =
      await OtpRateLimit.findOne({
        userId,
        purpose
      });

    assert.equal(
      finalRateLimit.requestCount,
      maxRequests
    );

    assert.equal(
      deliveryAttempts.length,
      maxRequests
    );

    console.log(
      "PASS 10: Failed deliveries cannot bypass request limit"
    );

    console.log(
      "\nAll 10 OTP Delivery Failure Tests Passed!"
    );

  } catch (error) {
    console.error("\nTEST FAILED:", error.message);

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