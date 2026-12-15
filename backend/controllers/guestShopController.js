const mongoose = require("mongoose");
const Cart = require("../models/Cart");
const Wishlist = require("../models/Wishlist");
const Product = require("../models/Product");

exports.mergeGuestShopping = async (req, res) => {
  const { items = [], products = [] } = req.body || {};

  const validId = value =>
    typeof value === "string" &&
    value.trim().length > 0 &&
    value.length <= 100;

  if (
    !Array.isArray(items) ||
    !Array.isArray(products) ||
    items.length > 100 ||
    products.length > 500 ||
    items.some(item =>
      !item ||
      !validId(item.productId) ||
      typeof item.size !== "string" ||
      !item.size.trim() ||
      item.size.length > 30 ||
      !Number.isInteger(item.quantity) ||
      item.quantity < 1 ||
      item.quantity > 99
    ) ||
    products.some(id => !validId(id))
  ) {
    return res.status(400).json({
      success: false,
      message: "Invalid guest shopping data"
    });
  }

  const session = await mongoose.startSession();

  let result;

  try {
    await session.withTransaction(async () => {
      const userId = req.user._id;

      let cart = await Cart.findOne({
        userId
      }).session(session);

      let wishlist = await Wishlist.findOne({
        userId
      }).session(session);

      if (!cart) {
        cart = new Cart({
          userId,
          items: []
        });
      }

      if (!wishlist) {
        wishlist = new Wishlist({
          userId,
          products: []
        });
      }

      const ids = [...new Set([
        ...items.map(item => item.productId.trim()),
        ...products.map(id => id.trim())
      ])];

      const catalogue = await Product.find({
        productId: { $in: ids },
        isActive: true
      }).session(session).lean();

      const productMap = new Map(
        catalogue.map(product => [
          product.productId,
          product
        ])
      );

      const skipped = [];

      for (const item of items) {
        const productId = item.productId.trim();
        const size = item.size.trim();

        const product = productMap.get(productId);

        const stock = product?.inventory?.find(
          entry => entry.size === size
        )?.stock ?? 0;

        if (
          !product ||
          !product.sizes.includes(size) ||
          stock < item.quantity
        ) {
          skipped.push({
            type: "cart",
            productId,
            size,
            quantity: item.quantity,
            reason: "Product or quantity unavailable"
          });

          continue;
        }

        const existing = cart.items.find(
          entry =>
            entry.productId === productId &&
            entry.size === size
        );

        if (existing) {
          existing.quantity = Math.max(
            existing.quantity,
            item.quantity
          );
        } else {
          if (cart.items.length >= 100) {
            skipped.push({
              type: "cart",
              productId,
              size,
              quantity: item.quantity,
              reason: "Shopping bag is full"
            });

            continue;
          }

          cart.items.push({
            productId,
            size,
            quantity: item.quantity
          });
        }
      }

      for (const rawId of products) {
        const productId = rawId.trim();

        if (wishlist.products.includes(productId)) {
          continue;
        }

        if (
          !productMap.has(productId) ||
          wishlist.products.length >= 500
        ) {
          skipped.push({
            type: "wishlist",
            productId,
            reason: "Product unavailable or wishlist full"
          });

          continue;
        }

        wishlist.products.push(productId);
      }

      await cart.save({ session });
      await wishlist.save({ session });

      result = {
        success: true,
        message: "Guest shopping data merged",
        items: cart.items.toObject(),
        products: [...wishlist.products],
        skipped
      };
    }, {
      readConcern: { level: "snapshot" },
      writeConcern: { w: "majority" },
      readPreference: "primary"
    });

    return res.json(result);

  } catch (error) {
    console.error("Guest merge error:", error.name);

    if (
      error.name === "VersionError" ||
      error.code === 11000
    ) {
      return res.status(409).json({
        success: false,
        message: "Shopping data changed. Please retry."
      });
    }

    return res.status(500).json({
      success: false,
      message: "Unable to merge shopping data"
    });

  } finally {
    await session.endSession();
  }
};
