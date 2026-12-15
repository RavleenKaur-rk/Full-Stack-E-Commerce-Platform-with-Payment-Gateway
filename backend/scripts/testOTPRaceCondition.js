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

  sentEmails = [];
};

// Create fresh OTP for each scenario
const createTestChallenge = async () => {
  const challenge = await createEmailOTP({
    userId,
    purpose
  });

  const otp = sentEmails[sentEmails.length - 1].otp;

  await completeCooldown();

  return {
    challenge,
    otp
  };
};

const runTests = async () => {
  try {
    await mongoose.connect(process.env.MONGO_URI);

    console.log("MongoDB Connected Successfully!");

    await User.init();
    await OtpVerification.init();
    await OtpRateLimit.init();

    const user = await User.create({
      name: "OTP Race Condition Test",

      email:
        "otp-race-" +
        crypto.randomBytes(8).toString("hex") +
        "@example.com",

      password: crypto.randomBytes(24).toString("hex"),

      role: "customer",
      authProvider: "local",
      isEmailVerified: false
    });

    userId = user._id;

    console.log("Temporary test user created!\n");

    // TEST 1: Verification wins before resend

    const first = await createTestChallenge();

    const firstVerified = await verifyEmailOTP({
      challengeId: first.challenge.challengeId,
      otp: first.otp,
      purpose
    });

    assert.equal(firstVerified.verified, true);

    await assert.rejects(
      () =>
        resendEmailOTP({
          challengeId: first.challenge.challengeId,
          purpose
        }),
      /OTP has already been verified/
    );

    assert.equal(sentEmails.length, 1);

    console.log(
      "PASS 1: Resend rejected after successful verification"
    );

    await clearRecords();

    // TEST 2: Resend wins before verification

    const second = await createTestChallenge();

    const replacement = await resendEmailOTP({
      challengeId: second.challenge.challengeId,
      purpose
    });

    await assert.rejects(
      () =>
        verifyEmailOTP({
          challengeId: second.challenge.challengeId,
          otp: second.otp,
          purpose
        }),
      /OTP challenge is not active/
    );

    assert.notEqual(
      replacement.challengeId,
      second.challenge.challengeId
    );

    console.log(
      "PASS 2: Old OTP rejected after successful resend"
    );

    // TEST 3: Replacement OTP remains valid

    const replacementOTP =
      sentEmails[sentEmails.length - 1].otp;

    const replacementVerified = await verifyEmailOTP({
      challengeId: replacement.challengeId,
      otp: replacementOTP,
      purpose
    });

    assert.equal(
      replacementVerified.verified,
      true
    );

    console.log(
      "PASS 3: Replacement OTP successfully verified"
    );

    await clearRecords();

    // TEST 4: Simultaneous resend and verification

    const third = await createTestChallenge();

    const results = await Promise.allSettled([
      verifyEmailOTP({
        challengeId: third.challenge.challengeId,
        otp: third.otp,
        purpose
      }),

      resendEmailOTP({
        challengeId: third.challenge.challengeId,
        purpose
      })
    ]);

    const successful = results.filter(
      result => result.status === "fulfilled"
    );

    const rejected = results.filter(
      result => result.status === "rejected"
    );

    assert.equal(successful.length, 1);
    assert.equal(rejected.length, 1);

    console.log(
      "PASS 4: Only one simultaneous request succeeded"
    );

    // TEST 5: Database consistency

    const originalRecord =
      await OtpVerification.findOne({
        challengeId: third.challenge.challengeId
      });

    const activeCount =
      await OtpVerification.countDocuments({
        userId,
        purpose,
        status: "active"
      });

    const verifiedCount =
      await OtpVerification.countDocuments({
        userId,
        purpose,
        status: "verified"
      });

    const pendingCount =
      await OtpVerification.countDocuments({
        userId,
        purpose,
        status: "pending"
      });

    assert.equal(pendingCount, 0);

    const rateLimit = await OtpRateLimit.findOne({
      userId,
      purpose
    });

    if (results[0].status === "fulfilled") {
      // Verification won

      assert.equal(
        results[0].value.verified,
        true
      );

      assert.equal(originalRecord.status, "verified");
      assert.equal(originalRecord.isUsed, true);

      assert.equal(activeCount, 0);
      assert.equal(verifiedCount, 1);
      assert.equal(sentEmails.length, 1);

      assert.equal(rateLimit.requestCount, 1);
      assert.equal(rateLimit.resendCount, 0);

      console.log(
        "Race winner: Verification"
      );

    } else {
      // Resend won

      assert.equal(originalRecord.status, "invalidated");
      assert.equal(originalRecord.isUsed, false);

      assert.equal(activeCount, 1);
      assert.equal(verifiedCount, 0);
      assert.equal(sentEmails.length, 2);

      assert.equal(rateLimit.requestCount, 2);
      assert.equal(rateLimit.resendCount, 1);

      const newChallenge = results[1].value;

      const newRecord =
        await OtpVerification.findOne({
          challengeId: newChallenge.challengeId
        });

      assert.equal(newRecord.status, "active");

      console.log(
        "Race winner: Resend"
      );
    }

    console.log(
      "PASS 5: Database remained consistent"
    );

    await clearRecords();

    // TEST 6: Repeated race condition testing

    const totalRounds = 10;

    let verificationWins = 0;
    let resendWins = 0;

    for (let round = 1; round <= totalRounds; round++) {
      const current = await createTestChallenge();

      const verifyRequest = () =>
        verifyEmailOTP({
          challengeId: current.challenge.challengeId,
          otp: current.otp,
          purpose
        });

      const resendRequest = () =>
        resendEmailOTP({
          challengeId: current.challenge.challengeId,
          purpose
        });

      // Alternate request order
      const verificationFirst = round % 2 === 1;

      const raceResults = await Promise.allSettled(
        verificationFirst
          ? [verifyRequest(), resendRequest()]
          : [resendRequest(), verifyRequest()]
      );

      const fulfilled = raceResults.filter(
        result => result.status === "fulfilled"
      );

      const failed = raceResults.filter(
        result => result.status === "rejected"
      );

      assert.equal(fulfilled.length, 1);
      assert.equal(failed.length, 1);

      const verificationResult =
        raceResults[verificationFirst ? 0 : 1];

      const record =
        await OtpVerification.findOne({
          challengeId: current.challenge.challengeId
        });

      const active =
        await OtpVerification.countDocuments({
          userId,
          purpose,
          status: "active"
        });

      const verified =
        await OtpVerification.countDocuments({
          userId,
          purpose,
          status: "verified"
        });

      const pending =
        await OtpVerification.countDocuments({
          userId,
          purpose,
          status: "pending"
        });

      assert.equal(pending, 0);

      if (verificationResult.status === "fulfilled") {
        verificationWins++;

        assert.equal(record.status, "verified");
        assert.equal(record.isUsed, true);
        assert.equal(active, 0);
        assert.equal(verified, 1);
        assert.equal(sentEmails.length, 1);

      } else {
        resendWins++;

        assert.equal(record.status, "invalidated");
        assert.equal(record.isUsed, false);
        assert.equal(active, 1);
        assert.equal(verified, 0);
        assert.equal(sentEmails.length, 2);
      }

      console.log(
        `Race round ${round}/${totalRounds}: Passed`
      );

      await clearRecords();
    }

    assert.equal(
      verificationWins + resendWins,
      totalRounds
    );

    console.log(
      "PASS 6: All repeated race condition rounds passed"
    );

    console.log("\nRace condition summary:");

    console.log(
      "Verification wins:",
      verificationWins
    );

    console.log(
      "Resend wins:",
      resendWins
    );

    console.log(
      "\nAll 6 OTP Race Condition Tests Passed!"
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