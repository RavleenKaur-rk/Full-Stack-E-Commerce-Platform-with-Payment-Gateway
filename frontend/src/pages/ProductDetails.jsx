import ProductRating from "../components/ProductRating";
import { useState, useEffect, useCallback } from "react";
import ProductReviews from "../components/ProductReviews";
import { Link, useParams } from "react-router-dom";

import {
  getProductById,
  getSizeStock,
  getTotalStock
} from "../utils/productApi";

import {
  getWishlist,
  toggleWishlist,
  addToBag
} from "../utils/shop";

import "./ProductDetails.css";

function ProductDetails() {
  const { id } = useParams();

  const [product, setProduct] = useState(null);
  const [loading, setLoading] = useState(true);
  const [productError, setProductError] = useState("");
  const [reload, setReload] = useState(0);

  const [size, setSize] = useState("");
  const [quantity, setQuantity] = useState(1);
  const [wishlist, setWishlist] = useState([]);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  const handleRatingChange = useCallback((ratings) => {
    setProduct(current =>
      current ? { ...current, ...ratings } : current
    );
  }, []);

  // Fetch product from MongoDB

  useEffect(() => {
    const controller = new AbortController();

    async function loadProduct() {
      setLoading(true);
      setProduct(null);
      setProductError("");
      setSize("");
      setQuantity(1);
      setMessage("");

      try {
        const data = await getProductById(
          id,
          controller.signal
        );

        if (!controller.signal.aborted) {
          setProduct(data);
        }

      } catch (error) {
        if (!controller.signal.aborted) {
          setProductError(error.message);
        }

      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    }

    loadProduct();
    window.scrollTo(0, 0);

    return () => controller.abort();

  }, [id, reload]);

  // Fetch customer wishlist

  useEffect(() => {
    let active = true;
    let requestId = 0;

    async function refreshWishlist() {
      const current = ++requestId;

      try {
        const saved = await getWishlist();

        if (active && current === requestId) {
          setWishlist(saved);
        }

      } catch (error) {
        if (active && current === requestId) {
          setMessage(error.message);
        }
      }
    }

    refreshWishlist();

    window.addEventListener(
      "authUpdated",
      refreshWishlist
    );

    window.addEventListener(
      "wishlistUpdated",
      refreshWishlist
    );

    return () => {
      active = false;

      window.removeEventListener(
        "authUpdated",
        refreshWishlist
      );

      window.removeEventListener(
        "wishlistUpdated",
        refreshWishlist
      );
    };

  }, []);

  // Loading state

  if (loading) {
    return (
      <main className="details-not-found">
        <h1>Loading product...</h1>
        <p>Please wait while we fetch the latest details.</p>
      </main>
    );
  }

  // Error or unavailable product

  if (productError || !product) {
    return (
      <main className="details-not-found">
        <h1>Product unavailable</h1>

        <p>
          {productError || "Product not found"}
        </p>

        <button
          className="details-retry"
          onClick={() => setReload(value => value + 1)}
        >
          TRY AGAIN
        </button>

        <Link to="/products">
          BACK TO COLLECTION
        </Link>
      </main>
    );
  }

  // Stock information

  const totalStock = getTotalStock(product);

  const selectedStock = size
    ? getSizeStock(product, size)
    : 0;

  const maxQuantity = Math.min(99, selectedStock);

  // Select product size

  function handleSize(item) {
    if (getSizeStock(product, item) === 0) return;

    setSize(item);
    setQuantity(1);
    setMessage("");
  }

  // Add product to shopping bag

  async function handleAdd() {
    if (busy) return;

    if (!size) {
      setMessage("Please select a size first.");
      return;
    }

    if (selectedStock === 0) {
      setMessage("Selected size is out of stock.");
      return;
    }

    if (quantity > maxQuantity) {
      setMessage("Requested quantity is unavailable.");
      return;
    }


    setBusy(true);

    try {
      await addToBag(product, size, quantity);

      setMessage("Added to your shopping bag!");

    } catch (error) {
      setMessage(error.message);

    } finally {
      setBusy(false);
    }
  }

  // Wishlist functionality

  async function handleWishlist() {
    if (busy) return;


    setBusy(true);

    try {
      setWishlist(await toggleWishlist(product.id));

    } catch (error) {
      setMessage(error.message);

    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="details-page">

      <div className="details-breadcrumb">
        <Link to="/">HOME</Link> /
        <Link to="/products"> SHOP</Link> /
        {product.category.toUpperCase()}
      </div>

      <div className="details-layout">

        <div className="details-image">
          <img
            src={product.image}
            alt={product.name}
          />
        </div>

        <div className="details-info">

          <span className="details-eyebrow">
            THE VELORA COLLECTION
          </span>

          <h1>{product.name}</h1>

          <ProductRating
            averageRating={product.averageRating}
            totalReviews={product.totalReviews}
          />

          <p className="details-price">
            ₹{product.price.toLocaleString("en-IN")}
          </p>

          <p className="details-description">
            {product.description}
          </p>

          {/* Stock status */}

          {totalStock === 0 ? (
            <p className="stock-status out-of-stock">
              OUT OF STOCK
            </p>
          ) : (
            <p className="stock-status in-stock">
              IN STOCK
            </p>
          )}

          {/* Size selection */}

          <h3>SELECT SIZE</h3>

          <div className="size-options">

            {product.sizes.map(item => {
              const availableStock = getSizeStock(
                product,
                item
              );

              return (
                <button
                  key={item}
                  className={size === item ? "active" : ""}
                  disabled={busy || availableStock === 0}
                  title={
                    availableStock === 0
                      ? "Out of stock"
                      : "Available"
                  }
                  onClick={() => handleSize(item)}
                >
                  {item}
                </button>
              );
            })}

          </div>

          {/* Selected size availability */}

          {size && (
            <p className="selected-stock">

              {selectedStock === 0
                ? "Selected size is unavailable"
                : selectedStock <= 5
                  ? `Only ${selectedStock} left in stock`
                  : "Selected size is available"}

            </p>
          )}

          {/* Quantity selector */}

          <h3>QUANTITY</h3>

          <div className="quantity-selector">

            <button
              disabled={busy || quantity <= 1}
              onClick={() =>
                setQuantity(q => Math.max(1, q - 1))
              }
            >
              −
            </button>

            <span>{quantity}</span>

            <button
              disabled={
                busy ||
                !size ||
                quantity >= maxQuantity
              }
              onClick={() =>
                setQuantity(q =>
                  Math.min(maxQuantity, q + 1)
                )
              }
            >
              +
            </button>

          </div>

          {/* Add to bag */}

          <button
            className="details-add"
            disabled={
              busy ||
              totalStock === 0 ||
              (size && selectedStock === 0)
            }
            onClick={handleAdd}
          >
            {totalStock === 0
              ? "OUT OF STOCK"
              : "ADD TO BAG"}
          </button>

          {/* Wishlist */}

          <button
            className="details-wishlist"
            disabled={busy}
            onClick={handleWishlist}
          >
            {wishlist.includes(product.id)
              ? "♥ SAVED TO WISHLIST"
              : "♡ ADD TO WISHLIST"}
          </button>

          {message && (
            <p className="details-message" role="status">
              {message}
            </p>
          )}

          {/* Additional product information */}

          {product.details?.length > 0 && (
            <div className="details-extra">
              <h3>PRODUCT DETAILS</h3>

              {product.details.map((item, index) => (
                <p key={index}>{item}</p>
              ))}
            </div>
          )}

          {product.care?.length > 0 && (
            <div className="details-extra">
              <h3>CARE INSTRUCTIONS</h3>

              {product.care.map((item, index) => (
                <p key={index}>{item}</p>
              ))}
            </div>
          )}

          {product.delivery && (
            <div className="details-extra">
              <h3>DELIVERY</h3>
              <p>{product.delivery}</p>
            </div>
          )}

          <div className="details-benefits">
            <p>✓ Carefully curated fashion</p>
            <p>✓ Contemporary everyday elegance</p>
            <p>✓ Explore more from VELORA</p>
          </div>

          <Link
            to="/cart"
            className="details-view-bag"
          >
            VIEW SHOPPING BAG →
          </Link>

        </div>
      </div>

      <ProductReviews
        key={product.id}
        productId={product.id}
        onRatingChange={handleRatingChange}
      />

    </main>
  );
}

export default ProductDetails;