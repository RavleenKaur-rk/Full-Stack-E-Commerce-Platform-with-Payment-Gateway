const Product = require("../models/Product");

// Fields allowed during product creation and editing
const editableFields = [
  "name",
  "price",
  "category",
  "brand",
  "image",
  "images",
  "description",
  "color",
  "fabric",
  "fit",
  "fashionCollection",
  "isNewArrival",
  "details",
  "care",
  "delivery"
];

// Error response
const fail = (res, status, message) => {
  return res.status(status).json({
    success: false,
    message
  });
};

// Handle database errors
const handleError = (res, error) => {
  if (error.name === "ValidationError") {
    return fail(res, 400, "Invalid product data");
  }

  if (error.name === "CastError") {
    return fail(res, 400, "Invalid field value");
  }

  if (error.code === 11000) {
    return fail(res, 409, "Product ID already exists");
  }

  if (error.name === "VersionError") {
    return fail(
      res,
      409,
      "Product was recently modified. Please retry."
    );
  }

  console.error("Admin product error:", error.name);

  return fail(res, 500, "Product operation failed");
};

// Validate request body
const validBody = body =>
  body &&
  typeof body === "object" &&
  !Array.isArray(body);

// Validate product ID
const validId = id =>
  typeof id === "string" &&
  /^[a-z0-9][a-z0-9-]{0,99}$/.test(id);

// Validate sizes
const validSizes = sizes =>
  Array.isArray(sizes) &&
  sizes.length > 0 &&
  sizes.length <= 30 &&
  sizes.every(
    size =>
      typeof size === "string" &&
      size.trim().length > 0 &&
      size.length <= 30
  ) &&
  new Set(sizes.map(size => size.trim())).size ===
    sizes.length;

// Validate stock
const validStock = stock =>
  Number.isSafeInteger(stock) &&
  stock >= 0 &&
  stock <= 1000000;

// Validate editable field types
const validFields = body => {
  for (const field of editableFields) {
    if (!Object.hasOwn(body, field)) continue;

    const value = body[field];

    if (field === "price") {
      if (!Number.isSafeInteger(value) || value < 1) {
        return false;
      }
    } else if (field === "isNewArrival") {
      if (typeof value !== "boolean") return false;
    } else if (["images", "details", "care"].includes(field)) {
      if (
        !Array.isArray(value) ||
        value.length > 50 ||
        !value.every(
          item => typeof item === "string" &&
                  item.length <= 2000
        )
      ) {
        return false;
      }
    } else if (
      typeof value !== "string" ||
      value.length > 10000
    ) {
      return false;
    }
  }

  return true;
};

// GET ALL PRODUCTS (INCLUDING INACTIVE)

exports.getAdminProducts = async (req, res) => {
  try {
    const { status } = req.query;
    const filter = {};

    if (status !== undefined) {
      if (!["active", "inactive", "all"].includes(status)) {
        return fail(res, 400, "Invalid product status");
      }

      if (status !== "all") {
        filter.isActive = status === "active";
      }
    }

    const products = await Product.find(filter)
      .sort({ createdAt: -1, productId: 1 });

    return res.json({
      success: true,
      count: products.length,
      products
    });

  } catch (error) {
    return handleError(res, error);
  }
};

// GET SINGLE PRODUCT

exports.getAdminProduct = async (req, res) => {
  try {
    if (!validId(req.params.id)) {
      return fail(res, 400, "Invalid product ID");
    }

    const product = await Product.findOne({
      productId: req.params.id
    });

    if (!product) {
      return fail(res, 404, "Product not found");
    }

    return res.json({
      success: true,
      product
    });

  } catch (error) {
    return handleError(res, error);
  }
};

// CREATE NEW PRODUCT

exports.createProduct = async (req, res) => {
  try {
    if (!validBody(req.body)) {
      return fail(res, 400, "Invalid request body");
    }

    const { productId, sizes } = req.body;

    if (!validId(productId)) {
      return fail(res, 400, "Invalid product ID");
    }

    if (!validSizes(sizes)) {
      return fail(res, 400, "Invalid product sizes");
    }

    if (!validFields(req.body)) {
      return fail(res, 400, "Invalid product fields");
    }

    const allowed = [
      ...editableFields,
      "productId",
      "sizes"
    ];

    if (Object.keys(req.body).some(
      key => !allowed.includes(key)
    )) {
      return fail(res, 400, "Unsupported product field");
    }

    const normalizedSizes = sizes.map(size => size.trim());

    const data = {
      productId,
      sizes: normalizedSizes,
      inventory: normalizedSizes.map(size => ({
        size,
        stock: 0
      })),
      isActive: true
    };

    for (const field of editableFields) {
      if (Object.hasOwn(req.body, field)) {
        data[field] = req.body[field];
      }
    }

    const product = await Product.create(data);

    return res.status(201).json({
      success: true,
      message: "Product created successfully",
      product
    });

  } catch (error) {
    return handleError(res, error);
  }
};

// UPDATE PRODUCT DETAILS

exports.updateProduct = async (req, res) => {
  try {
    if (!validId(req.params.id)) {
      return fail(res, 400, "Invalid product ID");
    }

    if (!validBody(req.body)) {
      return fail(res, 400, "Invalid request body");
    }

    const fields = Object.keys(req.body);

    if (
      fields.length === 0 ||
      fields.some(field => !editableFields.includes(field))
    ) {
      return fail(res, 400, "Unsupported update fields");
    }

    if (!validFields(req.body)) {
      return fail(res, 400, "Invalid product fields");
    }

    const product = await Product.findOne({
      productId: req.params.id
    });

    if (!product) {
      return fail(res, 404, "Product not found");
    }

    for (const field of fields) {
      product[field] = req.body[field];
    }

    await product.save();

    return res.json({
      success: true,
      message: "Product updated successfully",
      product
    });

  } catch (error) {
    return handleError(res, error);
  }
};

// SOFT DELETE PRODUCT

exports.deleteProduct = async (req, res) => {
  try {
    if (!validId(req.params.id)) {
      return fail(res, 400, "Invalid product ID");
    }

    const product = await Product.findOne({
      productId: req.params.id
    });

    if (!product) {
      return fail(res, 404, "Product not found");
    }

    product.isActive = false;

    await product.save();

    return res.json({
      success: true,
      message: "Product deactivated successfully"
    });

  } catch (error) {
    return handleError(res, error);
  }
};

// RESTORE PRODUCT

exports.restoreProduct = async (req, res) => {
  try {
    if (!validId(req.params.id)) {
      return fail(res, 400, "Invalid product ID");
    }

    const product = await Product.findOne({
      productId: req.params.id
    });

    if (!product) {
      return fail(res, 404, "Product not found");
    }

    product.isActive = true;

    await product.save();

    return res.json({
      success: true,
      message: "Product restored successfully",
      product
    });

  } catch (error) {
    return handleError(res, error);
  }
};

// UPDATE SIZE-WISE INVENTORY

exports.updateInventory = async (req, res) => {
  try {
    if (!validId(req.params.id)) {
      return fail(res, 400, "Invalid product ID");
    }

    if (!validBody(req.body)) {
      return fail(res, 400, "Invalid request body");
    }

    const { inventory } = req.body;

    if (
      !Array.isArray(inventory) ||
      inventory.length === 0 ||
      inventory.length > 30
    ) {
      return fail(res, 400, "Invalid inventory data");
    }

    const valid = inventory.every(item =>
      item &&
      typeof item === "object" &&
      typeof item.size === "string" &&
      item.size.trim().length > 0 &&
      validStock(item.stock)
    );

    if (!valid) {
      return fail(res, 400, "Invalid size or stock value");
    }

    const sizes = inventory.map(item => item.size.trim());

    if (new Set(sizes).size !== sizes.length) {
      return fail(res, 400, "Duplicate inventory sizes");
    }

    const product = await Product.findOne({
      productId: req.params.id
    });

    if (!product) {
      return fail(res, 404, "Product not found");
    }

    for (const item of inventory) {
      const existing = product.inventory.find(
        entry => entry.size === item.size.trim()
      );

      if (!existing) {
        return fail(
          res,
          400,
          `Invalid product size: ${item.size}`
        );
      }

      existing.stock = item.stock;
    }

    await product.save();

    return res.json({
      success: true,
      message: "Inventory updated successfully",
      product
    });

  } catch (error) {
    return handleError(res, error);
  }
};

// GET INVENTORY OVERVIEW

exports.getInventory = async (req, res) => {
  try {
    const products = await Product.find({
      isActive: true
    }).sort({ name: 1 });

    const lowStockThreshold = 5;

    const inventory = products.map(product => ({
      productId: product.productId,
      name: product.name,
      category: product.category,
      image: product.image,
      inventory: product.inventory,
      totalStock: product.totalStock,

      status:
        product.totalStock === 0
          ? "out-of-stock"
          : product.inventory.some(
              item => item.stock <= lowStockThreshold
            )
            ? "low-stock"
            : "in-stock"
    }));

    return res.json({
      success: true,

      summary: {
        totalProducts: inventory.length,

        totalUnits: inventory.reduce(
          (total, product) => total + product.totalStock,
          0
        ),

        inStock: inventory.filter(
          product => product.status === "in-stock"
        ).length,

        lowStock: inventory.filter(
          product => product.status === "low-stock"
        ).length,

        outOfStock: inventory.filter(
          product => product.status === "out-of-stock"
        ).length
      },

      lowStockThreshold,
      inventory
    });

  } catch (error) {
    return handleError(res, error);
  }
};