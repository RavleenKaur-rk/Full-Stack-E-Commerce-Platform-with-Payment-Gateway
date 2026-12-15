const Razorpay = require("razorpay");

const keyId = process.env.RAZORPAY_KEY_ID;
const keySecret = process.env.RAZORPAY_KEY_SECRET;

if (!keyId || !keySecret) {
  throw new Error("Razorpay credentials are missing");
}

if (!keyId.startsWith("rzp_test_")) {
  throw new Error("Only Razorpay Test Mode is allowed");
}

const razorpay = new Razorpay({
  key_id: keyId,
  key_secret: keySecret
});

razorpay.api.rq.defaults.proxy = false;
razorpay.api.rq.defaults.timeout = 15000;

module.exports = razorpay;
