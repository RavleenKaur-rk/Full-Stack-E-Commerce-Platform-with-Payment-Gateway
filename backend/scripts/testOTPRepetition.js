require("dotenv").config();

const mongoose = require("mongoose");
const assert = require("node:assert/strict");
const crypto = require("crypto");

const User = require("../models/User");
const OtpVerification = require("../models/OtpVerification");
const OtpRateLimit = require("../models/OtpRateLimit");

const otpUtils = require("../utils/otpUtils");
const otpEmailService = require("../services/otpEmailService");

let generatedCodes = [];
let sentEmails = [];
let generationCalls = 0;
let userId = null;

// Controlled OTP generator for testing
otpUtils.generateOTP = () => {
  generationCalls++;

  if (generatedCodes.length === 0) {
    throw new Error("Test OTP sequence exhausted");
  }

  return generatedCodes.shift();
};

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

// Import service after applying test mocks
const {
  createEmailOTP,
  resendEmailOTP,
  verifyEmailOTP
} = require("../services/otpService");

const purpose = "signup";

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
      name: "OTP Repetition Test",
      email:
        "otp-repetition-" +
        crypto.randomBytes(8).toString("hex") +
        "@example.com",
      password: crypto.randomBytes(24).toString("hex"),
      role: "customer",
      authProvider: "local",
      isEmailVerified: false
    });

    userId = user._id;

    console.log("Temporary test user created!\n");

    // TEST 1: Initial OTP
    generatedCodes = ["482913"];

    const first = await createEmailOTP({
      userId,
      purpose
    });

    assert.equal(sentEmails.length, 1);
    assert.equal(sentEmails[0].otp, "482913");

    console.log("PASS 1: Initial OTP generated");

    await completeCooldown();

    // TEST 2: Force identical OTP generation
    generatedCodes = [
      "482913",
      "482913",
      "735291"
    ];

    const callsBeforeResend = generationCalls;

    const second = await resendEmailOTP({
      challengeId: first.challengeId,
      purpose
    });

    assert.equal(
      generationCalls - callsBeforeResend,
      3
    );

    assert.equal(generatedCodes.length, 0);

    console.log(
      "PASS 2: Repeated OTP candidates rejected"
    );

    // TEST 3: Different OTP delivered
    assert.equal(sentEmails.length, 2);

    assert.equal(
      sentEmails[1].otp,
      "735291"
    );

    assert.notEqual(
      sentEmails[0].otp,
      sentEmails[1].otp
    );

    assert.notEqual(
      first.challengeId,
      second.challengeId
    );

    console.log(
      "PASS 3: Different OTP successfully generated"
    );

    // TEST 4: Previous OTP rejected
    await assert.rejects(
      () =>
        verifyEmailOTP({
          challengeId: second.challengeId,
          otp: "482913",
          purpose
        }),
      /Incorrect OTP/
    );

    console.log(
      "PASS 4: Previous OTP rejected for new challenge"
    );

    // TEST 5: New OTP accepted
    const verified = await verifyEmailOTP({
      challengeId: second.challengeId,
      otp: "735291",
      purpose
    });

    assert.equal(verified.verified, true);

    console.log(
      "PASS 5: New OTP successfully verified"
    );

    // Reset temporary records
    await clearRecords();

    sentEmails = [];
    generatedCodes = ["654321"];

    const third = await createEmailOTP({
      userId,
      purpose
    });

    await completeCooldown();

    const rateBefore = await OtpRateLimit.findOne({
      userId,
      purpose
    });

    // TEST 6: Force 10 identical OTPs
    generatedCodes = Array(10).fill("654321");

    const callsBeforeFailure = generationCalls;

    await assert.rejects(
      () =>
        resendEmailOTP({
          challengeId: third.challengeId,
          purpose
        }),
      /Unable to generate a different OTP/
    );

    assert.equal(
      generationCalls - callsBeforeFailure,
      10
    );

    assert.equal(generatedCodes.length, 0);

    console.log(
      "PASS 6: Maximum generation attempts enforced"
    );

    // TEST 7: Verify transaction rollback
    const previous =
      await OtpVerification.findOne({
        challengeId: third.challengeId
      });

    const rateAfter = await OtpRateLimit.findOne({
      userId,
      purpose
    });

    assert.equal(previous.status, "active");
    assert.equal(previous.isUsed, false);

    assert.equal(
      rateAfter.requestCount,
      rateBefore.requestCount
    );

    assert.equal(
      rateAfter.resendCount,
      rateBefore.resendCount
    );

    assert.equal(
      rateAfter.lastSentAt.getTime(),
      rateBefore.lastSentAt.getTime()
    );

    assert.equal(
      await OtpVerification.countDocuments({
        userId,
        purpose
      }),
      1
    );

    assert.equal(sentEmails.length, 1);

    const recovered = await verifyEmailOTP({
      challengeId: third.challengeId,
      otp: "654321",
      purpose
    });

    assert.equal(recovered.verified, true);

    console.log(
      "PASS 7: Transaction rollback preserved previous OTP"
    );

    console.log(
      "\nAll 7 OTP Repetition Tests Passed!"
    );

  } catch (error) {
    console.error("\nTEST FAILED:", error.message);
    process.exitCode = 1;

  } finally {
    try {
      if (userId) {
        await clearRecords();
        await User.deleteOne({ _id: userId });

        console.log(
          "Temporary test user and records removed!"
        );
      }
    } catch (error) {
      console.error("Cleanup failed:", error.message);
      process.exitCode = 1;

    } finally {
      await mongoose.disconnect();
      console.log("MongoDB Disconnected!");
    }
  }
};

runTests();