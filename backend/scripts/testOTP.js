require("dotenv").config();

const mongoose = require("mongoose");
const crypto = require("crypto");

const User = require("../models/User");
const OtpVerification = require("../models/OtpVerification");

const { createEmailOTP } = require("../services/otpService");

const testOTP = async () => {
  let testUser;

  try {
    const email = process.argv[2];

    if (!email) {
      throw new Error("Please provide a test email address");
    }

    await mongoose.connect(process.env.MONGO_URI);

    console.log("MongoDB Connected Successfully!");

    await User.init();
    await OtpVerification.init();

    console.log("Database indexes verified!");

    const existingUser = await User.findOne({
      email: email.trim().toLowerCase()
    });

    if (existingUser) {
      throw new Error(
        "Email already registered. Use a separate test email."
      );
    }

    // Create temporary test customer
    testUser = await User.create({
      name: "VELORA OTP Test",
      email: email.trim().toLowerCase(),
      password: crypto.randomBytes(24).toString("hex"),
      role: "customer",
      authProvider: "local",
      isEmailVerified: false
    });

    console.log("Temporary test user created!");

    // Generate, store and send OTP
    const result = await createEmailOTP({
      userId: testUser._id,
      purpose: "signup"
    });

    console.log("OTP generated and email sent!");

    // Retrieve OTP record from MongoDB
    const record = await OtpVerification.findOne({
      challengeId: result.challengeId
    }).select("+otpHash");

    if (!record) {
      throw new Error("OTP record not found");
    }

    const checks = {
      recordStored: true,
      challengeIdLength: record.challengeId.length,
      hashLength: record.otpHash?.length,
      status: record.status,
      purpose: record.purpose,
      method: record.method,
      attempts: record.attempts,
      maxAttempts: record.maxAttempts,
      isUsed: record.isUsed,
      expiryValid: record.expiresAt > new Date()
    };

    console.log("\nOTP Database Test Results:");
    console.log(checks);

    if (
      checks.challengeIdLength !== 32 ||
      checks.hashLength !== 64 ||
      checks.status !== "active" ||
      checks.purpose !== "signup" ||
      checks.method !== "email" ||
      checks.attempts !== 0 ||
      checks.maxAttempts !== 5 ||
      checks.isUsed !== false ||
      !checks.expiryValid
    ) {
      throw new Error("OTP database validation failed");
    }

    console.log("\nOTP Database Integration Test Passed!");

  } catch (error) {
    console.error("Test failed:", error.message);
    process.exitCode = 1;

  } finally {
    try {
      if (testUser) {
        await OtpVerification.deleteMany({
          userId: testUser._id
        });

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

testOTP();