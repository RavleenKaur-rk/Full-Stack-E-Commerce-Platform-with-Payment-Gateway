require("dotenv").config();

const mongoose = require("mongoose");
const assert = require("node:assert/strict");
const crypto = require("crypto");

const User = require("../models/User");
const OtpVerification = require("../models/OtpVerification");
const OtpRateLimit = require("../models/OtpRateLimit");

// Capture test OTPs without sending real emails
const deliveredOTPs = [];

const emailService = require("../services/otpEmailService");

emailService.sendOTPEmail = async (email, otp, purpose) => {
  deliveredOTPs.push({
    email,
    otp,
    purpose
  });

  return {
    accepted: [email]
  };
};

const {
  createEmailOTP,
  resendEmailOTP,
  verifyEmailOTP
} = require("../services/otpService");

const {
  getRateLimitConfig
} = require("../services/otpRateLimitService");

const config = getRateLimitConfig();

let testUser;

const purpose = "signup";

const getLatestOTP = () => {
  return deliveredOTPs[deliveredOTPs.length - 1].otp;
};

const getWrongOTP = (otp) => {
  return otp === "000000"
    ? "111111"
    : "000000";
};

const getContext = () => ({
  userId: testUser._id,
  purpose
});

const clearRecords = async () => {
  await OtpVerification.deleteMany({
    userId: testUser._id
  });

  await OtpRateLimit.deleteMany({
    userId: testUser._id
  });

  deliveredOTPs.length = 0;
};

const completeCooldown = async () => {
  await OtpRateLimit.updateOne(
    getContext(),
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

const runTests = async () => {
  try {
    await mongoose.connect(process.env.MONGO_URI);

    console.log("MongoDB Connected Successfully!");

    await User.init();
    await OtpVerification.init();
    await OtpRateLimit.init();

    testUser = await User.create({
      name: "OTP Integration Test",
      email:
        `otp-integration-${crypto.randomBytes(8).toString("hex")}@example.com`,
      password: crypto.randomBytes(24).toString("hex"),
      authProvider: "local",
      role: "customer",
      isEmailVerified: false,
      isActive: true
    });

    console.log("Temporary test user created!\n");

    // TEST 1: Initial OTP creation
    let challenge = await createEmailOTP(
      getContext()
    );

    let otp = getLatestOTP();

    assert.equal(challenge.challengeId.length, 32);
    assert.equal(otp.length, 6);
    assert.equal(deliveredOTPs.length, 1);

    console.log("PASS 1: Initial OTP created");

    // TEST 2: Database storage and hashing
    let record = await OtpVerification.findOne({
      challengeId: challenge.challengeId
    }).select("+otpHash");

    assert.equal(record.status, "active");
    assert.equal(record.otpHash.length, 64);
    assert.notEqual(record.otpHash, otp);
    assert.equal(record.attempts, 0);

    console.log("PASS 2: OTP securely stored and activated");

    // TEST 3: Duplicate initial request
    await assert.rejects(
      () => createEmailOTP(getContext()),
      /challenge already exists/
    );

    console.log("PASS 3: Duplicate challenge rejected");

    // TEST 4: Immediate resend rejected
    await assert.rejects(
      () => resendEmailOTP({
        challengeId: challenge.challengeId,
        purpose
      }),
      /request limit reached|cooldown active/
    );

    assert.equal(deliveredOTPs.length, 1);

    console.log("PASS 4: Immediate resend rejected");

    // TEST 5: Persistent incorrect attempts
    for (let i = 0; i < 2; i++) {
      await assert.rejects(
        () => verifyEmailOTP({
          challengeId: challenge.challengeId,
          otp: getWrongOTP(otp),
          purpose
        }),
        /Incorrect OTP/
      );
    }

    let rateLimit = await OtpRateLimit.findOne(
      getContext()
    );

    assert.equal(rateLimit.failedAttempts, 2);

    console.log("PASS 5: Failed attempts committed");

    // TEST 6: Resend after cooldown
    await completeCooldown();

    const oldChallenge = challenge;
    const oldOTP = otp;

    challenge = await resendEmailOTP({
      challengeId: oldChallenge.challengeId,
      purpose
    });

    otp = getLatestOTP();

    assert.notEqual(
      challenge.challengeId,
      oldChallenge.challengeId
    );

    assert.equal(deliveredOTPs.length, 2);

    console.log("PASS 6: Resend generated new challenge");

    // TEST 7: Old challenge invalidated
    record = await OtpVerification.findOne({
      challengeId: oldChallenge.challengeId
    });

    assert.equal(record.status, "invalidated");

    await assert.rejects(
      () => verifyEmailOTP({
        challengeId: oldChallenge.challengeId,
        otp: oldOTP,
        purpose
      }),
      /not active/
    );

    console.log("PASS 7: Previous challenge invalidated");

    // TEST 8: Attempts preserved after resend
    record = await OtpVerification.findOne({
      challengeId: challenge.challengeId
    });

    rateLimit = await OtpRateLimit.findOne(
      getContext()
    );

    assert.equal(record.attempts, 2);
    assert.equal(rateLimit.failedAttempts, 2);

    console.log("PASS 8: Failed attempts preserved after resend");

    // TEST 9: Maximum failed attempts
    for (let i = 2; i < config.maxAttempts; i++) {
      await assert.rejects(
        () => verifyEmailOTP({
          challengeId: challenge.challengeId,
          otp: getWrongOTP(otp),
          purpose
        }),
        /Incorrect OTP|Maximum OTP attempts/
      );
    }

    rateLimit = await OtpRateLimit.findOne(
      getContext()
    );

    record = await OtpVerification.findOne({
      challengeId: challenge.challengeId
    });

    assert.equal(
      rateLimit.failedAttempts,
      config.maxAttempts
    );

    assert.ok(rateLimit.lockedUntil > new Date());
    assert.equal(record.status, "blocked");

    console.log("PASS 9: Persistent lockout triggered");

    // TEST 10: Correct OTP rejected after lockout
    await assert.rejects(
      () => verifyEmailOTP({
        challengeId: challenge.challengeId,
        otp,
        purpose
      }),
      /Maximum OTP attempts|Too many OTP attempts/
    );

    console.log("PASS 10: Correct OTP rejected during lockout");

    // TEST 11: OTP deletion cannot bypass lockout
    await OtpVerification.deleteMany({
      userId: testUser._id
    });

    await completeCooldown();

    await assert.rejects(
      () => createEmailOTP(getContext()),
      /request limit reached|cooldown active/
    );

    console.log("PASS 11: Lockout survives OTP record deletion");

    await clearRecords();

    // TEST 12: Successful verification
    challenge = await createEmailOTP(
      getContext()
    );

    otp = getLatestOTP();

    const verified = await verifyEmailOTP({
      challengeId: challenge.challengeId,
      otp,
      purpose
    });

    assert.equal(verified.verified, true);
    assert.equal(
      verified.userId,
      testUser._id.toString()
    );

    console.log("PASS 12: Correct OTP verified");

    // TEST 13: OTP reuse prevention
    await assert.rejects(
      () => verifyEmailOTP({
        challengeId: challenge.challengeId,
        otp,
        purpose
      }),
      /already been used/
    );

    console.log("PASS 13: OTP reuse prevented");

    await clearRecords();

    // TEST 14: Maximum resend limit
    challenge = await createEmailOTP(
      getContext()
    );

    for (let i = 0; i < config.maxResends; i++) {
      await completeCooldown();

      challenge = await resendEmailOTP({
        challengeId: challenge.challengeId,
        purpose
      });
    }

    await completeCooldown();

    await assert.rejects(
      () => resendEmailOTP({
        challengeId: challenge.challengeId,
        purpose
      }),
      /request limit reached|cooldown active/
    );

    assert.equal(
      deliveredOTPs.length,
      config.maxResends + 1
    );

    console.log("PASS 14: Maximum resend limit enforced");

    await clearRecords();

    // TEST 15: Concurrent resend requests
    challenge = await createEmailOTP(
      getContext()
    );

    await completeCooldown();

    const resendResults = await Promise.allSettled([
      resendEmailOTP({
        challengeId: challenge.challengeId,
        purpose
      }),
      resendEmailOTP({
        challengeId: challenge.challengeId,
        purpose
      }),
      resendEmailOTP({
        challengeId: challenge.challengeId,
        purpose
      })
    ]);

    const successfulResends = resendResults.filter(
      result => result.status === "fulfilled"
    );

    assert.equal(successfulResends.length, 1);
    assert.equal(deliveredOTPs.length, 2);

    console.log("PASS 15: Concurrent resend requests controlled");

    // TEST 16: Concurrent verification requests
    challenge = successfulResends[0].value;
    otp = getLatestOTP();

    const verificationResults =
      await Promise.allSettled([
        verifyEmailOTP({
          challengeId: challenge.challengeId,
          otp,
          purpose
        }),
        verifyEmailOTP({
          challengeId: challenge.challengeId,
          otp,
          purpose
        }),
        verifyEmailOTP({
          challengeId: challenge.challengeId,
          otp,
          purpose
        })
      ]);

    const successfulVerifications =
      verificationResults.filter(
        result => result.status === "fulfilled"
      );

    assert.equal(
      successfulVerifications.length,
      1
    );

    console.log("PASS 16: Concurrent verification controlled");

    await clearRecords();

    // TEST 17: Expired OTP rejected
    challenge = await createEmailOTP(
      getContext()
    );

    otp = getLatestOTP();

    await OtpVerification.updateOne(
      {
        challengeId: challenge.challengeId
      },
      {
        $set: {
          expiresAt: new Date(Date.now() - 1000)
        }
      }
    );

    await assert.rejects(
      () => verifyEmailOTP({
        challengeId: challenge.challengeId,
        otp,
        purpose
      }),
      /expired/
    );

    console.log("PASS 17: Expired OTP rejected");

    console.log(
      "\nAll 17 OTP Integration Tests Passed!"
    );

  } catch (error) {
    console.error("\nTest failed:", error);
    process.exitCode = 1;

  } finally {
    try {
      if (
        testUser &&
        mongoose.connection.readyState === 1
      ) {
        await clearRecords();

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
      await mongoose.disconnect();

      console.log("MongoDB Disconnected!");
    }
  }
};

runTests();