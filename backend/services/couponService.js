
const Coupon = require("../models/Coupon");

function couponError(message) {
  const error = new Error(message);
  error.status = 400;
  return error;
}

async function calculateCouponDiscount({
  couponCode,
  subtotal,
  session = null
}) {
  if (
    !Number.isSafeInteger(subtotal) ||
    subtotal < 1
  ) {
    throw couponError("Invalid cart amount");
  }

  if (
    couponCode === undefined ||
    couponCode === null ||
    couponCode === ""
  ) {
    return {
      couponCode: null,
      discount: 0
    };
  }

  if (typeof couponCode !== "string") {
    throw couponError("Invalid coupon code");
  }

  const code = couponCode.trim().toUpperCase();

  if (!/^[A-Z0-9_-]{3,30}$/.test(code)) {
    throw couponError("Invalid coupon code");
  }

  const now = new Date();

  const query = Coupon.findOne({
    code,
    isActive: true,
    startsAt: { $lte: now },
    expiresAt: { $gt: now }
  });

  if (session) {
    query.session(session);
  }

  const coupon = await query.lean();

  if (!coupon) {
    throw couponError(
      "Coupon is invalid or expired"
    );
  }

  if (subtotal < coupon.minimumOrderAmount) {
    throw couponError(
      `Minimum order amount is ₹${coupon.minimumOrderAmount}`
    );
  }

  let discount;

  if (coupon.discountType === "percentage") {
    discount = Math.floor(
      subtotal * (coupon.discountValue / 100)
    );
  } else {
    discount = coupon.discountValue;
  }

  if (coupon.maximumDiscount !== null &&
      coupon.maximumDiscount !== undefined) {
    discount = Math.min(
      discount,
      coupon.maximumDiscount
    );
  }

  // Keep payable merchandise amount above zero
  discount = Math.min(discount, subtotal - 1);

  if (!Number.isSafeInteger(discount) || discount < 1) {
    throw couponError(
      "Coupon cannot be applied to this order"
    );
  }

  return {
    couponCode: coupon.code,
    discount
  };
}

module.exports = {
  calculateCouponDiscount
};
