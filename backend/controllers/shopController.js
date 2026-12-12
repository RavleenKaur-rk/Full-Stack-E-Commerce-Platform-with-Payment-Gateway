const Cart = require("../models/Cart");
const Wishlist = require("../models/Wishlist");
const Product = require("../models/Product");

const validString = (value, max) =>
  typeof value === "string" &&
  value.trim().length > 0 &&
  value.length <= max;

const validQuantity = quantity =>
  Number.isInteger(quantity) &&
  quantity >= 1 &&
  quantity <= 99;

const fail = (res, status, message) =>
  res.status(status).json({
    success: false,
    message
  });

const handleError = (res, error) => {
  if (
    error.name === "VersionError" ||
    error.code === 11000
  ) {
    return fail(
      res,
      409,
      "Shopping data changed. Please try again."
    );
  }

  console.error("Shopping error:", error.name);

  return fail(res, 500, "Shopping operation failed");
};

// Validate product and available stock

const validateProductStock = async (
  productId,
  size,
  quantity
) => {
  const product = await Product.findOne({
    productId,
    isActive: true
  }).lean();

  if (!product) {
    return {
      valid: false,
      status: 404,
      message: "Product not found or unavailable"
    };
  }

  const inventory = product.inventory.find(
    item => item.size === size
  );

  if (!inventory || !product.sizes.includes(size)) {
    return {
      valid: false,
      status: 400,
      message: "Selected size is not available"
    };
  }

  if (inventory.stock === 0) {
    return {
      valid: false,
      status: 409,
      message: "Selected size is out of stock"
    };
  }

  if (quantity > inventory.stock) {
    return {
      valid: false,
      status: 409,
      message: `Only ${inventory.stock} units available for this size`
    };
  }

  return {
    valid: true
  };
};

// Get customer's cart

const getCart = async (req, res) => {
  try {
    const cart = await Cart.findOne({
      userId: req.user._id
    });

    return res.json({
      success: true,
      items: cart ? cart.items : []
    });

  } catch (error) {
    return handleError(res, error);
  }
};

// Add product to cart

const addToCart = async (req, res) => {
  try {
    const { productId, size, quantity = 1 } =
      req.body || {};

    if (
      !validString(productId, 100) ||
      !validString(size, 30) ||
      !validQuantity(quantity)
    ) {
      return fail(
        res,
        400,
        "Invalid product, size or quantity"
      );
    }

    const id = productId.trim();
    const selectedSize = size.trim();

    let cart = await Cart.findOne({
      userId: req.user._id
    });

    if (!cart) {
      cart = new Cart({
        userId: req.user._id,
        items: []
      });
    }

    const existing = cart.items.find(
      item =>
        item.productId === id &&
        item.size === selectedSize
    );

    const finalQuantity = existing
      ? existing.quantity + quantity
      : quantity;

    if (finalQuantity > 99) {
      return fail(res, 400, "Maximum quantity is 99");
    }

    // Validate combined cart quantity against stock

    const validation = await validateProductStock(
      id,
      selectedSize,
      finalQuantity
    );

    if (!validation.valid) {
      return fail(
        res,
        validation.status,
        validation.message
      );
    }

    if (existing) {
      existing.quantity = finalQuantity;

    } else {
      if (cart.items.length >= 100) {
        return fail(res, 400, "Shopping bag is full");
      }

      cart.items.push({
        productId: id,
        size: selectedSize,
        quantity
      });
    }

    await cart.save();

    return res.json({
      success: true,
      message: "Added to shopping bag",
      items: cart.items
    });

  } catch (error) {
    return handleError(res, error);
  }
};

// Update product quantity

const updateCart = async (req, res) => {
  try {
    const { productId, size, quantity } =
      req.body || {};

    if (
      !validString(productId, 100) ||
      !validString(size, 30) ||
      !validQuantity(quantity)
    ) {
      return fail(res, 400, "Invalid cart details");
    }

    const id = productId.trim();
    const selectedSize = size.trim();

    const cart = await Cart.findOne({
      userId: req.user._id
    });

    if (!cart) {
      return fail(res, 404, "Shopping bag not found");
    }

    const item = cart.items.find(
      item =>
        item.productId === id &&
        item.size === selectedSize
    );

    if (!item) {
      return fail(res, 404, "Product not found in bag");
    }

    // Validate updated quantity

    const validation = await validateProductStock(
      id,
      selectedSize,
      quantity
    );

    if (!validation.valid) {
      return fail(
        res,
        validation.status,
        validation.message
      );
    }

    item.quantity = quantity;

    await cart.save();

    return res.json({
      success: true,
      message: "Quantity updated",
      items: cart.items
    });

  } catch (error) {
    return handleError(res, error);
  }
};

// Remove product from cart

const removeFromCart = async (req, res) => {
  try {
    const { productId, size } = req.body || {};

    if (
      !validString(productId, 100) ||
      !validString(size, 30)
    ) {
      return fail(res, 400, "Invalid product details");
    }

    const cart = await Cart.findOne({
      userId: req.user._id
    });

    if (!cart) {
      return res.json({
        success: true,
        items: []
      });
    }

    cart.items = cart.items.filter(
      item =>
        !(
          item.productId === productId.trim() &&
          item.size === size.trim()
        )
    );

    await cart.save();

    return res.json({
      success: true,
      message: "Product removed",
      items: cart.items
    });

  } catch (error) {
    return handleError(res, error);
  }
};

// Get customer's wishlist

const getWishlist = async (req, res) => {
  try {
    const wishlist = await Wishlist.findOne({
      userId: req.user._id
    });

    return res.json({
      success: true,
      products: wishlist ? wishlist.products : []
    });

  } catch (error) {
    return handleError(res, error);
  }
};

// Add or remove wishlist product

const toggleWishlist = async (req, res) => {
  try {
    const { productId } = req.body || {};

    if (!validString(productId, 100)) {
      return fail(res, 400, "Invalid product ID");
    }

    const id = productId.trim();

    let wishlist = await Wishlist.findOne({
      userId: req.user._id
    });

    if (!wishlist) {
      wishlist = new Wishlist({
        userId: req.user._id,
        products: []
      });
    }

    const alreadySaved = wishlist.products.includes(id);

    if (alreadySaved) {
      wishlist.products = wishlist.products.filter(
        item => item !== id
      );

    } else {
      // Only existing active products can be added

      const product = await Product.exists({
        productId: id,
        isActive: true
      });

      if (!product) {
        return fail(
          res,
          404,
          "Product not found or unavailable"
        );
      }

      if (wishlist.products.length >= 500) {
        return fail(res, 400, "Wishlist is full");
      }

      wishlist.products.push(id);
    }

    await wishlist.save();

    return res.json({
      success: true,
      message: alreadySaved
        ? "Removed from wishlist"
        : "Added to wishlist",
      products: wishlist.products
    });

  } catch (error) {
    return handleError(res, error);
  }
};

// Remove wishlist product

const removeFromWishlist = async (req, res) => {
  try {
    const { productId } = req.body || {};

    if (!validString(productId, 100)) {
      return fail(res, 400, "Invalid product ID");
    }

    const wishlist = await Wishlist.findOne({
      userId: req.user._id
    });

    if (!wishlist) {
      return res.json({
        success: true,
        products: []
      });
    }

    wishlist.products = wishlist.products.filter(
      item => item !== productId.trim()
    );

    await wishlist.save();

    return res.json({
      success: true,
      message: "Removed from wishlist",
      products: wishlist.products
    });

  } catch (error) {
    return handleError(res, error);
  }
};

module.exports = {
  getCart,
  addToCart,
  updateCart,
  removeFromCart,
  getWishlist,
  toggleWishlist,
  removeFromWishlist
};