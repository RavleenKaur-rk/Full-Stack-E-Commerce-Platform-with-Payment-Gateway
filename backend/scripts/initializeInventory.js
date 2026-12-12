require("dotenv").config({
    path: require("path").join(__dirname, "../.env")
  });

  const mongoose = require("mongoose");
  const Product = require("../models/Product");

  const stockByCategory = {
    Summer: 20,
    Winter: 20,
    Dresses: 20,
    Tops: 20,
    Jeans: 20,
    Outerwear: 20,
    Shoes: 15,
    Sandals: 15,
    Bags: 25,
    Jewellery: 30
  };

  const expectedIds = Object.keys(stockByCategory)
    .flatMap(category =>
      Array.from(
        { length: 4 },
        (_, i) => `${category.toLowerCase()}-${i + 1}`
      )
    );

  async function initializeInventory() {
    let session;

    try {
      const apply = process.argv.includes(
        "--apply-demo-stock"
      );

      if (!process.env.MONGO_URI) {
        throw new Error("MONGO_URI is missing");
      }

      await mongoose.connect(process.env.MONGO_URI);

      console.log("MongoDB connected");
      console.log("Mode:", apply ? "APPLY DEMO STOCK" : "DRY RUN");

      session = await mongoose.startSession();

      await session.withTransaction(async () => {
        const products = await Product.find({
          productId: { $in: expectedIds },
          isActive: true
        }).session(session);

        if (products.length !== expectedIds.length) {
          throw new Error(
            "Original catalogue is incomplete"
          );
        }

        const stockedProducts = products.filter(
          product =>
            product.inventory.some(item => item.stock > 0)
        );

        console.log("Catalogue products:", products.length);
        console.log("Already stocked:", stockedProducts.length);

        if (stockedProducts.length > 0) {
          console.log(
            "Initialization blocked: existing inventory detected."
          );

          console.log("No database changes made.");
          return;
        }

        let totalUnits = 0;

        for (const product of products) {
          const stock = stockByCategory[product.category];

          if (stock === undefined) {
            throw new Error("Unexpected product category");
          }

          totalUnits += product.inventory.length * stock;

          if (apply) {
            for (const item of product.inventory) {
              item.stock = stock;
            }

            await product.save({ session });
          }
        }

        console.log("Demo stock units:", totalUnits);

        if (apply) {
          console.log("DEMO INVENTORY INITIALIZED");
        } else {
          console.log("DRY RUN COMPLETE");
          console.log("No database changes made.");
        }
      });

    } catch (error) {
      console.error("Initialization failed:", error.message);
      process.exitCode = 1;

    } finally {
      if (session) {
        await session.endSession();
      }

      await mongoose.disconnect();
    }
  }

  initializeInventory();