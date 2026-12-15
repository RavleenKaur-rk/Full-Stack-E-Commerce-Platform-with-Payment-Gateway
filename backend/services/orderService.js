const mongoose = require("mongoose");
const crypto = require("crypto");

const Cart = require("../models/Cart");
const Product = require("../models/Product");
const Address = require("../models/Address");
const Order = require("../models/Order");
const {
  calculateCouponDiscount
} = require("./couponService");

function orderError(message, status = 400) {
  const error = new Error(message);
  error.status = status;
  return error;
}

async function createOrder({
  userId,
  addressId,
  idempotencyKey,
  couponCode,
  expectedTotal
}) {
  if (
    !Number.isSafeInteger(expectedTotal) ||
    expectedTotal < 1 ||
    !Number.isSafeInteger(expectedTotal * 100)
  ) {
    throw orderError("Invalid expected checkout amount");
  }

  if (
    couponCode != null &&
    typeof couponCode !== "string"
  ) {
    throw orderError("Invalid coupon code");
  }

  const normalizedCoupon =
    couponCode?.trim().toUpperCase() || null;

  function validateExistingOrder(existing) {
    if (
      !existing.addressId ||
      String(existing.addressId) !== String(addressId) ||
      existing.amountBreakup.total !== expectedTotal ||
      (existing.couponCode || null) !== normalizedCoupon
    ) {
      throw orderError(
        "Checkout details differ from the existing order. Please check My Orders.",
        409
      );
    }
  }

  if (
    typeof addressId !== "string" ||
    !mongoose.isValidObjectId(addressId)
  ) {
    throw orderError("Invalid delivery address");
  }

  if (
    typeof idempotencyKey !== "string" ||
    !/^[a-zA-Z0-9_-]{16,100}$/.test(idempotencyKey)
  ) {
    throw orderError("Invalid idempotency key");
  }

  const session = await mongoose.startSession();

  let order;

  try {
    await session.withTransaction(async () => {
      // Prevent duplicate orders
      const existingOrder = await Order.findOne({
        userId,
        idempotencyKey
      }).session(session);

      if (existingOrder) {
        validateExistingOrder(existingOrder);
        order = existingOrder;
        return;
      }

      // Validate customer address
      const address = await Address.findOne({
        _id: addressId,
        userId
      }).session(session).lean();

      if (!address) {
        throw orderError("Delivery address not found", 404);
      }

      // Fetch customer cart
      const cart = await Cart.findOne({
        userId
      }).session(session).lean();

      if (!cart || cart.items.length === 0) {
        throw orderError("Your shopping bag is empty");
      }

      // Prevent multiple simultaneous pending orders
      const pendingOrder = await Order.findOne({
        userId,
        status: "created",
        stockStatus: "reserved"
      }).session(session);

      if (pendingOrder) {
        throw orderError(
          "You already have a pending order",
          409
        );
      }

      // Serialize checkout transactions for this cart
      const cartLock = await Cart.updateOne(
        { _id: cart._id, __v: cart.__v },
        { $inc: { __v: 1 } },
        { session }
      );

      if (cartLock.modifiedCount !== 1) {
        throw orderError("Cart changed. Please retry", 409);
      }

      const items = [];
      let subtotal = 0;

      for (const item of cart.items) {
        if (
          !Number.isInteger(item.quantity) ||
          item.quantity < 1 ||
          item.quantity > 99
        ) {
          throw orderError("Invalid product quantity");
        }

        const product = await Product.findOne({
          productId: item.productId,
          isActive: true
        }).session(session).lean();

        if (!product) {
          throw orderError(
            "Product is no longer available",
            409
          );
        }

        // Atomic stock reservation
        const result = await Product.updateOne(
          {
            _id: product._id,
            isActive: true,
            inventory: {
              $elemMatch: {
                size: item.size,
                stock: { $gte: item.quantity }
              }
            }
          },
          {
            $inc: {
              "inventory.$.stock": -item.quantity,
              __v: 1
            }
          },
          { session }
        );

        if (result.modifiedCount !== 1) {
          throw orderError(
            `Insufficient stock for ${product.name} (${item.size})`,
            409
          );
        }

        const lineTotal = product.price * item.quantity;

        if (!Number.isSafeInteger(lineTotal)) {
          throw orderError("Invalid product amount");
        }

        subtotal += lineTotal;

        items.push({
          productId: product.productId,
          name: product.name,
          image: product.image,
          size: item.size,
          quantity: item.quantity,
          price: product.price,
          lineTotal
        });
      }

      // Server-side pricing
      const shipping = subtotal >= 1999 ? 0 : 99;
      const coupon = await calculateCouponDiscount({
        couponCode,
        subtotal,
        session
      });

      const discount = coupon.discount;
      const total = subtotal - discount + shipping;

      if (
        total < 1 ||
        !Number.isSafeInteger(total * 100)
      ) {
        throw orderError("Invalid order amount");
      }

      if (total !== expectedTotal) {
        throw orderError(
          "Checkout amount changed. Please review your updated total.",
          409
        );
      }

      const orderNumber =
        "VEL-" +
        crypto.randomBytes(12).toString("hex").toUpperCase();

      const [createdOrder] = await Order.create(
        [
          {
            orderNumber,
            userId,
            idempotencyKey,
            addressId: address._id,
            items,

            address: {
              fullName: address.fullName,
              phone: address.phone,
              addressLine1: address.addressLine1,
              addressLine2: address.addressLine2,
              landmark: address.landmark,
              city: address.city,
              state: address.state,
              pincode: address.pincode,
              country: address.country,
              addressType: address.addressType
            },

            couponCode: coupon.couponCode,

            amountBreakup: {
              subtotal,
              discount,
              tax: 0,
              shipping,
              total
            },

            currency: "INR",
            status: "created",
            paymentMethod: "razorpay",
            paymentStatus: "pending",
            stockStatus: "reserved",

            reservationExpiresAt: new Date(
              Date.now() + 15 * 60 * 1000
            ),

            timeline: [
              {
                status: "created",
                message: "Order created and stock reserved"
              }
            ]
          }
        ],
        { session }
      );

      order = createdOrder;

    }, {
      readConcern: { level: "snapshot" },
      writeConcern: { w: "majority" },
      readPreference: "primary"
    });

    return order;

  } catch (error) {
    if (error.code === 11000) {
      const existing = await Order.findOne({
        userId,
        idempotencyKey
      });

      if (existing) {
        validateExistingOrder(existing);
        return existing;
      }
    }

    throw error;

  } finally {
    await session.endSession();
  }
}

module.exports = {
  createOrder,
  orderError
};