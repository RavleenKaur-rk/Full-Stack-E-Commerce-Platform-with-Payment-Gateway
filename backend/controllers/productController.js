const Product = require("../models/Product");
const { attachProductRatings } = require("../services/ratingService");

// Preserve existing frontend product structure

function formatProduct(product) {
  return {
    id: product.productId,
    name: product.name,
    price: product.price,
    category: product.category,
    brand: product.brand,

    image: product.image,
    images: product.images,

    description: product.description,
    color: product.color,
    fabric: product.fabric,
    fit: product.fit,

    sizes: product.sizes,
    inventory: product.inventory,

    totalStock: product.inventory.reduce(
      (total, item) => total + item.stock,
      0
    ),

    collection: product.fashionCollection,
    isNew: product.isNewArrival,

    details: product.details,
    care: product.care,
    delivery: product.delivery
  };
}

// GET ALL PRODUCTS

exports.getProducts = async (req, res) => {
  try {
    const {
      category,
      search,
      sort,
      collection,
      newArrival,
      clothingOnly,
      page,
      limit
    } = req.query;

    const filter = {
      isActive: true
    };

    // Validate query parameters

    const parameters = [
      category,
      search,
      sort,
      collection,
      newArrival
    ];

    if (
      parameters.some(
        value =>
          value !== undefined &&
          typeof value !== "string"
      )
    ) {
      return res.status(400).json({
        success: false,
        message: "Invalid query parameters"
      });
    }

    // Category filter

    if (category && category !== "All") {
      filter.category = category;
    }

    // Clothing-only catalogue

    if (clothingOnly !== undefined) {
      if (!["true", "false"].includes(clothingOnly)) {
        return res.status(400).json({
          success: false,
          message: "Invalid clothingOnly value"
        });
      }

      if (clothingOnly === "true") {
        const clothingCategories = [
          "Summer", "Winter", "Dresses",
          "Tops", "Jeans", "Outerwear"
        ];

        filter.$and = [
          { category: { $in: clothingCategories } }
        ];
      }
    }

    // Collection filter

    if (collection && collection !== "All") {
      filter.fashionCollection = collection;
    }

    // New arrivals filter

    if (newArrival !== undefined) {
      if (!["true", "false"].includes(newArrival)) {
        return res.status(400).json({
          success: false,
          message: "Invalid newArrival value"
        });
      }

      filter.isNewArrival = newArrival === "true";
    }

    // Product search

    if (search && search.trim()) {
      if (search.length > 100) {
        return res.status(400).json({
          success: false,
          message: "Search query is too long"
        });
      }

      const escapedSearch = search
        .trim()
        .replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

      const pattern = new RegExp(
        escapedSearch,
        "i"
      );

      filter.$or = [
        { name: pattern },
        { category: pattern },
        { description: pattern },
        { fashionCollection: pattern },
        { color: pattern },
        { fabric: pattern }
      ];
    }

    // Sorting

    let sortOption = {
      createdAt: 1,
      productId: 1
    };

    switch (sort) {
      case "price-low":
        sortOption = {
          price: 1,
          productId: 1
        };
        break;

      case "price-high":
        sortOption = {
          price: -1,
          productId: 1
        };
        break;

      case "newest":
        sortOption = {
          createdAt: -1,
          productId: 1
        };
        break;

      case "name":
        sortOption = {
          name: 1,
          productId: 1
        };
        break;

      case "featured":
      case undefined:
        break;

      default:
        return res.status(400).json({
          success: false,
          message: "Invalid sorting option"
        });
    }

    const usePagination =
      page !== undefined || limit !== undefined;

    let currentPage = 1;
    let pageSize = 12;

    if (usePagination) {
      const validInteger = value =>
        typeof value === "string" &&
        /^[1-9][0-9]*$/.test(value) &&
        Number.isSafeInteger(Number(value));

      if (
        (page !== undefined && !validInteger(page)) ||
        (limit !== undefined && !validInteger(limit))
      ) {
        return res.status(400).json({
          success: false,
          message: "Invalid pagination parameters"
        });
      }

      currentPage = Number(page ?? 1);
      pageSize = Number(limit ?? 12);

      if (pageSize > 100 || currentPage > 10000) {
        return res.status(400).json({
          success: false,
          message: "Pagination limit exceeded"
        });
      }
    }

    const query = Product.find(filter)
      .sort(sortOption);

    if (usePagination) {
      query
        .skip((currentPage - 1) * pageSize)
        .limit(pageSize);
    }

    const [products, totalProducts] = await Promise.all([
      query.lean(),
      usePagination
        ? Product.countDocuments(filter)
        : Promise.resolve(null)
    ]);

    const ratedProducts = await attachProductRatings(
      products.map(formatProduct)
    );

    const response = {
      success: true,
      count: ratedProducts.length,
      products: ratedProducts
    };

    if (usePagination) {
      const totalPages = Math.ceil(
        totalProducts / pageSize
      );

      response.pagination = {
        currentPage,
        pageSize,
        totalProducts,
        totalPages,
        hasNextPage: currentPage < totalPages,
        hasPreviousPage: currentPage > 1
      };
    }

    return res.status(200).json(response);

  } catch (error) {
    console.error(
      "Get products error:",
      error.name
    );

    return res.status(500).json({
      success: false,
      message: "Unable to fetch products"
    });
  }
};

// GET SINGLE PRODUCT

exports.getProductById = async (req, res) => {
  try {
    const id = req.params.id;

    if (!id || id.length > 100) {
      return res.status(400).json({
        success: false,
        message: "Invalid product ID"
      });
    }

    const product = await Product.findOne({
      productId: id,
      isActive: true
    }).lean();

    if (!product) {
      return res.status(404).json({
        success: false,
        message: "Product not found"
      });
    }

    const [ratedProduct] = await attachProductRatings([
      formatProduct(product)
    ]);

    return res.status(200).json({
      success: true,
      product: ratedProduct
    });

  } catch (error) {
    console.error(
      "Get product error:",
      error.name
    );

    return res.status(500).json({
      success: false,
      message: "Unable to fetch product"
    });
  }
};

// GET PRODUCT CATEGORIES

exports.getCategories = async (req, res) => {
  try {
    const categories = await Product.distinct(
      "category",
      { isActive: true }
    );

    return res.status(200).json({
      success: true,
      categories
    });

  } catch (error) {
    console.error(
      "Get categories error:",
      error.name
    );

    return res.status(500).json({
      success: false,
      message: "Unable to fetch categories"
    });
  }
};