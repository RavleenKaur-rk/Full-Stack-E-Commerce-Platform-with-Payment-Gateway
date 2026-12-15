require("dotenv").config();

const mongoose = require("mongoose");
const connectDB = require("../config/db");
const Coupon = require("../models/Coupon");

async function seedCoupons() {
  try {
    await connectDB();
    await Coupon.createIndexes();

    const startsAt = new Date();

    const expiresAt = new Date(
      Date.now() + 90 * 24 * 60 * 60 * 1000
    );

    const coupons = [
      {
        code: "VELORA10",
        description: "Enjoy 10% off your VELORA purchase",
        discountType: "percentage",
        discountValue: 10,
        minimumOrderAmount: 1999,
        maximumDiscount: 500
      },
      {
        code: "WELCOME300",
        description: "Enjoy a flat ₹300 discount",
        discountType: "fixed",
        discountValue: 300,
        minimumOrderAmount: 2499,
        maximumDiscount: null
      },
      {
        code: "LUXURY20",
        description: "Enjoy 20% off your luxury shopping",
        discountType: "percentage",
        discountValue: 20,
        minimumOrderAmount: 4999,
        maximumDiscount: 1000
      }
    ];

    for (const data of coupons) {
      const existing = await Coupon.findOne({
        code: data.code
      });

      if (existing) {
        console.log(`SKIPPED: ${data.code}`);
        continue;
      }

      await Coupon.create({
        ...data,
        startsAt,
        expiresAt,
        isActive: true
      });

      console.log(`CREATED: ${data.code}`);
    }

    console.log("------------------------------");
    console.log("Coupon seeding completed.");
    console.log(
      "Total coupons:",
      await Coupon.countDocuments()
    );
    console.log("------------------------------");

  } catch (error) {
    console.error("Coupon seeding failed:", error.message);
    process.exitCode = 1;
  } finally {
    await mongoose.disconnect();
  }
}

seedCoupons();
