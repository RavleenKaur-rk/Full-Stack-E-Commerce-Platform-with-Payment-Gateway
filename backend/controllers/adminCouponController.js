const Coupon = require("../models/Coupon");

const allowedFields = [
  "code",
  "description",
  "discountType",
  "discountValue",
  "minimumOrderAmount",
  "maximumDiscount",
  "startsAt",
  "expiresAt",
  "isActive"
];

function handleError(res, error) {
  if (error.code === 11000) {
    return res.status(409).json({
      success: false,
      message: "Coupon code already exists"
    });
  }

  if (
    error.name === "ValidationError" ||
    error.name === "CastError"
  ) {
    return res.status(400).json({
      success: false,
      message: error.message
    });
  }

  if (error.name === "VersionError") {
    return res.status(409).json({
      success: false,
      message: "Coupon changed. Please retry."
    });
  }

  console.error("Coupon error:", error.name);

  return res.status(500).json({
    success: false,
    message: "Unable to manage coupon"
  });
}

function getCouponFields(body) {
  const fields = {};

  for (const field of allowedFields) {
    if (
      Object.prototype.hasOwnProperty.call(
        body || {},
        field
      )
    ) {
      fields[field] = body[field];
    }
  }

  return fields;
}

// Get all coupons
const getCoupons = async (req, res) => {
  try {
    const coupons = await Coupon.find()
      .sort({ createdAt: -1 })
      .lean();

    res.json({
      success: true,
      count: coupons.length,
      coupons
    });

  } catch (error) {
    handleError(res, error);
  }
};

// Create coupon
const createCoupon = async (req, res) => {
  try {
    const coupon = await Coupon.create(
      getCouponFields(req.body)
    );

    res.status(201).json({
      success: true,
      message: "Coupon created successfully",
      coupon
    });

  } catch (error) {
    handleError(res, error);
  }
};

// Update coupon
const updateCoupon = async (req, res) => {
  try {
    const coupon = await Coupon.findById(
      req.params.id
    );

    if (!coupon) {
      return res.status(404).json({
        success: false,
        message: "Coupon not found"
      });
    }

    coupon.set(getCouponFields(req.body));

    await coupon.save();

    res.json({
      success: true,
      message: "Coupon updated successfully",
      coupon
    });

  } catch (error) {
    handleError(res, error);
  }
};

// Deactivate coupon
const deactivateCoupon = async (req, res) => {
  try {
    const coupon = await Coupon.findById(
      req.params.id
    );

    if (!coupon) {
      return res.status(404).json({
        success: false,
        message: "Coupon not found"
      });
    }

    coupon.isActive = false;

    await coupon.save();

    res.json({
      success: true,
      message: "Coupon deactivated",
      coupon
    });

  } catch (error) {
    handleError(res, error);
  }
};

// Restore coupon
const restoreCoupon = async (req, res) => {
  try {
    const coupon = await Coupon.findById(
      req.params.id
    );

    if (!coupon) {
      return res.status(404).json({
        success: false,
        message: "Coupon not found"
      });
    }

    if (coupon.expiresAt <= new Date()) {
      return res.status(400).json({
        success: false,
        message: "Update the expiry date before restoring"
      });
    }

    coupon.isActive = true;

    await coupon.save();

    res.json({
      success: true,
      message: "Coupon restored",
      coupon
    });

  } catch (error) {
    handleError(res, error);
  }
};

module.exports = {
  getCoupons,
  createCoupon,
  updateCoupon,
  deactivateCoupon,
  restoreCoupon
};
