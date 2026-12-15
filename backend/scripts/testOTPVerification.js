require("dotenv").config();

const mongoose = require("mongoose");
const crypto = require("crypto");
const assert = require("node:assert/strict");

const User = require("../models/User");
const OtpVerification = require("../models/OtpVerification");

const {
  generateOTP,
  generateChallengeId,
  hashOTP,
  getOTPExpiry
} = require("../utils/otpUtils");

const {
  verifyEmailOTP
} = require("../services/otpService");

let testUser;

// Create controlled OTP record for testing
const createTestChallenge = async (expired = false) => {

  const otp = generateOTP();
  const challengeId = generateChallengeId();

  const record = await OtpVerification.create({
    challengeId,
    userId: testUser._id,
    destination: testUser.email,
    method: "email",
    purpose: "signup",
    otpHash: hashOTP(otp, challengeId),
    attempts: 0,
    maxAttempts: 5,
    isUsed: false,
    status: "active",
    lastSentAt: new Date(),
    expiresAt: expired
      ? new Date(Date.now() - 60000)
      : getOTPExpiry()
  });

  return { otp, challengeId, record };
};

// Verify OTP using signup purpose
const verify = (challengeId, otp) => {
  return verifyEmailOTP({
    challengeId,
    otp,
    purpose: "signup"
  });
};

// Remove only this test user's OTP records
const clearChallenges = async () => {
  await OtpVerification.deleteMany({
    userId: testUser._id
  });
};

const runTests = async () => {

  try {
    await mongoose.connect(process.env.MONGO_URI);

    console.log("MongoDB Connected Successfully!");

    await User.init();
    await OtpVerification.init();

    testUser = await User.create({
      name: "VELORA Verification Test",
      email: `otp-test-${crypto.randomBytes(8).toString("hex")}@example.com`,
      password: crypto.randomBytes(24).toString("hex"),
      role: "customer",
      authProvider: "local",
      isEmailVerified: false
    });

    console.log("Temporary test user created!\n");

    // TEST 1: Correct OTP
    let challenge = await createTestChallenge();

    const result = await verify(
      challenge.challengeId,
      challenge.otp
    );

    assert.equal(result.verified, true);
    assert.equal(result.userId, testUser._id.toString());

    let record = await OtpVerification.findById(
      challenge.record._id
    );

    assert.equal(record.status, "verified");
    assert.equal(record.isUsed, true);
    assert.ok(record.verifiedAt);

    console.log("PASS 1: Correct OTP accepted");

    // TEST 2: Already-used OTP
    await assert.rejects(
      () => verify(
        challenge.challengeId,
        challenge.otp
      ),
      /already been used/
    );

    console.log("PASS 2: Already-used OTP rejected");

    await clearChallenges();

    // TEST 3: Incorrect OTP
    challenge = await createTestChallenge();

    const wrongOTP =
      challenge.otp === "000000"
        ? "111111"
        : "000000";

    await assert.rejects(
      () => verify(challenge.challengeId, wrongOTP),
      /Incorrect OTP/
    );

    record = await OtpVerification.findById(
      challenge.record._id
    );

    assert.equal(record.attempts, 1);
    assert.equal(record.status, "active");

    console.log("PASS 3: Incorrect OTP rejected");

    // TEST 4: Maximum attempts
    for (let i = 2; i <= 5; i++) {
      await assert.rejects(
        () => verify(challenge.challengeId, wrongOTP),
        i === 5
          ? /Maximum OTP attempts exceeded/
          : /Incorrect OTP/
      );
    }

    record = await OtpVerification.findById(
      challenge.record._id
    );

    assert.equal(record.attempts, 5);
    assert.equal(record.status, "blocked");

    console.log("PASS 4: Challenge blocked after 5 attempts");

    // TEST 5: Correct OTP after blocking
    await assert.rejects(
      () => verify(
        challenge.challengeId,
        challenge.otp
      ),
      /Maximum OTP attempts exceeded/
    );

    console.log("PASS 5: Blocked OTP cannot be reused");

    await clearChallenges();

    // TEST 6: Expired OTP
    challenge = await createTestChallenge(true);

    await assert.rejects(
      () => verify(
        challenge.challengeId,
        challenge.otp
      ),
      /OTP has expired|OTP is invalid or expired/
    );

    console.log("PASS 6: Expired OTP rejected");

    await clearChallenges();

    // TEST 7: Invalid challenge ID
    await assert.rejects(
      () => verify("invalid-id", "123456"),
      /Invalid challenge ID/
    );

    console.log("PASS 7: Invalid challenge ID rejected");

    // TEST 8: Incorrect authentication purpose
    challenge = await createTestChallenge();

    await assert.rejects(
      () => verifyEmailOTP({
        challengeId: challenge.challengeId,
        otp: challenge.otp,
        purpose: "login"
      }),
      /OTP is invalid or expired/
    );

    console.log("PASS 8: Incorrect purpose rejected");

    await clearChallenges();

    // TEST 9: Concurrent verification requests
    challenge = await createTestChallenge();

    const concurrentResults = await Promise.allSettled([
      verify(challenge.challengeId, challenge.otp),
      verify(challenge.challengeId, challenge.otp)
    ]);

    const successful = concurrentResults.filter(
      result => result.status === "fulfilled"
    );

    const rejected = concurrentResults.filter(
      result => result.status === "rejected"
    );

    assert.equal(successful.length, 1);
    assert.equal(rejected.length, 1);

    console.log("PASS 9: Concurrent OTP reuse prevented");

    console.log("\nAll 9 OTP Verification Tests Passed!");

  } catch (error) {

    console.error("\nTest failed:", error.message);
    process.exitCode = 1;

  } finally {

    try {
      if (testUser) {
        await clearChallenges();

        await User.deleteOne({
          _id: testUser._id
        });

        console.log("Temporary test records removed!");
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