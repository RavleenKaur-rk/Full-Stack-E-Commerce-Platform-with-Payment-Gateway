require("dotenv").config();

const mongoose = require("mongoose");
const crypto = require("crypto");
const assert = require("node:assert/strict");
const readline = require("node:readline/promises");

const User = require("../models/User");
const OtpVerification = require("../models/OtpVerification");
const OtpRateLimit = require("../models/OtpRateLimit");

const {
  createEmailOTP,
  resendEmailOTP,
  verifyEmailOTP
} = require("../services/otpService");

const {
  getRateLimitConfig
} = require("../services/otpRateLimitService");

const rl = readline.createInterface({
  input: process.stdin,
  output: process.stdout
});

const config = getRateLimitConfig();

let testUser;

const sleep = (ms) =>
  new Promise(resolve => setTimeout(resolve, ms));

const runTests = async () => {
  try {
    const email = (process.argv[2] || "")
      .trim()
      .toLowerCase();

    if (!email) {
      throw new Error("Please provide a test email address");
    }

    await mongoose.connect(process.env.MONGO_URI);

    console.log("MongoDB Connected Successfully!");

    await User.init();
    await OtpVerification.init();
    await OtpRateLimit.init();

    const existingUser = await User.findOne({ email });

    if (existingUser) {
      throw new Error(
        "Email already registered. Use another test email."
      );
    }

    testUser = await User.create({
      name: "Live OTP Test",
      email,
      password: crypto.randomBytes(24).toString("hex"),
      authProvider: "local",
      role: "customer",
      isEmailVerified: false,
      isActive: true
    });

    console.log("Temporary test user created!");

    // TEST 1: Send actual OTP
    const firstChallenge = await createEmailOTP({
      userId: testUser._id,
      purpose: "signup"
    });

    console.log("\nPASS 1: Initial OTP accepted by SMTP");

    const firstOTP = (
      await rl.question(
        "Enter the first OTP received in Gmail: "
      )
    ).trim();

    assert.match(firstOTP, /^\d{6}$/);

    // TEST 2: Wait for actual resend cooldown
    console.log(
      `\nWaiting ${config.resendSeconds} seconds for resend cooldown...`
    );

    await sleep(
      (config.resendSeconds + 1) * 1000
    );

    // TEST 3: Send actual resend email
    const secondChallenge = await resendEmailOTP({
      challengeId: firstChallenge.challengeId,
      purpose: "signup"
    });

    assert.notEqual(
      firstChallenge.challengeId,
      secondChallenge.challengeId
    );

    console.log("PASS 2: Resend OTP accepted by SMTP");

    // TEST 4: Reject old challenge
    await assert.rejects(
      () => verifyEmailOTP({
        challengeId: firstChallenge.challengeId,
        otp: firstOTP,
        purpose: "signup"
      }),
      /not active|expired/
    );

    console.log("PASS 3: Previous challenge rejected");

    const secondOTP = (
      await rl.question(
        "Enter the latest OTP received in Gmail: "
      )
    ).trim();

    assert.match(secondOTP, /^\d{6}$/);

    // TEST 5: Verify latest OTP
    const result = await verifyEmailOTP({
      challengeId: secondChallenge.challengeId,
      otp: secondOTP,
      purpose: "signup"
    });

    assert.equal(result.verified, true);

    console.log("PASS 4: Latest OTP verified successfully");

    // TEST 6: Prevent reuse
    await assert.rejects(
      () => verifyEmailOTP({
        challengeId: secondChallenge.challengeId,
        otp: secondOTP,
        purpose: "signup"
      }),
      /already been used/
    );

    console.log("PASS 5: OTP reuse prevented");

    console.log("\nAll 5 Live OTP Tests Passed!");

  } catch (error) {
    console.error("\nTest failed:", error.message);
    process.exitCode = 1;

  } finally {
    try {
      if (
        testUser &&
        mongoose.connection.readyState === 1
      ) {
        await OtpVerification.deleteMany({
          userId: testUser._id
        });

        await OtpRateLimit.deleteMany({
          userId: testUser._id
        });

        await User.deleteOne({
          _id: testUser._id
        });

        console.log(
          "Temporary test user and records removed!"
        );
      }

    } catch (error) {
      console.error("Cleanup failed:", error.message);
      process.exitCode = 1;

    } finally {
      rl.close();

      await mongoose.disconnect();

      console.log("MongoDB Disconnected!");
    }
  }
};

runTests();