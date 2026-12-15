import ProductRating from "../components/ProductRating";

import { useState, useEffect } from "react";
import { Link, useSearchParams } from "react-router-dom";
import {
  getPaginatedProducts,
  getCategories,
  getSizeStock,
  getTotalStock
} from "../utils/productApi";
import {
  getWishlist,
  toggleWishlist,
  addToBag
} from "../utils/shop";

import "./Products.css";

function Products({ mode = "all" }) {
  const [params, setParams] = useSearchParams();
  const requestedCategory = params.get("category");

  const [selectedProduct, setSelectedProduct] = useState(null);
  const [selectedSize, setSelectedSize] = useState("");

  const [collection, setCollection] = useState("All");
  const [search, setSearch] = useState("");
  const [sort, setSort] = useState("featured");

  const [wishlist, setWishlist] = useState([]);
  const [busy, setBusy] = useState(false);

  const [products, setProducts] = useState([]);
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [catalogError, setCatalogError] = useState("");
  const [reload, setReload] = useState(0);

  const [pageSelection, setPageSelection] = useState({
    key: "",
    page: 1
  });

  const [pagination, setPagination] = useState({
    currentPage: 1,
    pageSize: 12,
    totalProducts: 0,
    totalPages: 0
  });

  useEffect(() => {
    const controller = new AbortController();

    getCategories(controller.signal)
      .then(data => {
        if (!controller.signal.aborted) {
          setCategories(data);
        }
      })
      .catch(error => {
        if (!controller.signal.aborted) {
          console.error(error.message);
        }
      });

    return () => controller.abort();
  }, [reload]);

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

    window.addEventListener("authUpdated", refreshWishlist);
    window.addEventListener("wishlistUpdated", refreshWishlist);

    return () => {
      active = false;
      window.removeEventListener("authUpdated", refreshWishlist);
      window.removeEventListener("wishlistUpdated", refreshWishlist);
    };
  }, []);

  const [message, setMessage] = useState("");

  const clothingCategories = [
    "Summer",
    "Winter",
    "Dresses",
    "Tops",
    "Jeans",
    "Outerwear"
  ];

  const collections = [
    "All",
    "Everyday Edit",
    "Evening Edit",
    "Modern Classics",
    "Seasonal Edit"
  ];

  const pageInfo = {
    all: {
      label: "SHOP ALL",
      description: "Explore our complete collection."
    },
    new: {
      label: "NEW ARRIVALS",
      description: "Fresh styles, just added."
    },
    clothing: {
      label: "CLOTHING",
      description: "Discover your everyday essentials."
    },
    collections: {
      label: "COLLECTIONS",
      description: "Explore our curated fashion edits."
    }
  };

  const currentPage = pageInfo[mode] || pageInfo.all;

  const visibleCategories =
    mode === "clothing"
      ? clothingCategories.filter(item => categories.includes(item))
      : categories;

  const selectedCategory =
    visibleCategories.find(
      item =>
        item.toLowerCase() ===
        requestedCategory?.toLowerCase()
    ) || "All";

  useEffect(() => {
    setCollection("All");
    setSearch("");
    setSort("featured");
    setMessage("");
    setSelectedProduct(null);
    setSelectedSize("");
    window.scrollTo(0, 0);
  }, [mode]);

  const filterKey = JSON.stringify([
    mode,
    selectedCategory,
    collection,
    search,
    sort
  ]);

  const page =
    pageSelection.key === filterKey
      ? pageSelection.page
      : 1;

  useEffect(() => {
    const controller = new AbortController();

    setLoading(true);
    setCatalogError("");

    async function loadProducts() {
      try {
        const data = await getPaginatedProducts({
          page,
          limit: 12,
          category: selectedCategory,
          search: search.trim(),
          sort:
            sort === "low"
              ? "price-low"
              : sort === "high"
                ? "price-high"
                : "featured",
          collection:
            mode === "collections"
              ? collection
              : undefined,
          newArrival:
            mode === "new" ? true : undefined,
          clothingOnly:
            mode === "clothing" ? true : undefined
        }, controller.signal);

        if (!controller.signal.aborted) {
          if (
            page > 1 &&
            page > data.pagination.totalPages
          ) {
            setPageSelection({
              key: filterKey,
              page: Math.max(
                1,
                data.pagination.totalPages
              )
            });

            return;
          }

          setProducts(data.products);
          setPagination(data.pagination);
        }

      } catch (error) {
        if (!controller.signal.aborted) {
          setCatalogError(error.message);
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    }

    const timer = setTimeout(loadProducts, 250);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [filterKey, page, reload]);

  const filtered = products;

  function changePage(nextPage) {
    if (
      nextPage < 1 ||
      nextPage > pagination.totalPages ||
      nextPage === page
    ) {
      return;
    }

    setLoading(true);

    setPageSelection({
      key: filterKey,
      page: nextPage
    });

    window.scrollTo({
      top: 0,
      behavior: "smooth"
    });
  }

  const pageNumbers = Array.from(
    { length: pagination.totalPages },
    (_, index) => index + 1
  ).filter(number =>
    number === 1 ||
    number === pagination.totalPages ||
    Math.abs(number - page) <= 2
  );

  function handleCategory(item) {
    const updatedParams = new URLSearchParams(params);

    if (item === "All") {
      updatedParams.delete("category");
    } else {
      updatedParams.set("category", item.toLowerCase());
    }

    setParams(updatedParams);
  }

  async function handleWishlist(id) {
    if (busy) return;


    setBusy(true);

    try {
      setWishlist(await toggleWishlist(id));
    } catch (error) {
      setMessage(error.message);
    } finally {
      setBusy(false);
    }
  }

  function handleBag(product) {
    if (getTotalStock(product) === 0) {
      setMessage("This product is currently out of stock.");
      return;
    }

    setSelectedProduct(product);
    setSelectedSize("");
  }

  function closeModal() {
    setSelectedProduct(null);
    setSelectedSize("");
  }

  async function confirmAddToBag() {
    if (!selectedProduct || !selectedSize || busy) return;

    if (getSizeStock(selectedProduct, selectedSize) === 0) {
      setMessage("Selected size is out of stock.");
      return;
    }


    setBusy(true);

    try {
      await addToBag(selectedProduct, selectedSize, 1);

      setMessage(
        `${selectedProduct.name} (Size ${selectedSize}) added to bag!`
      );

      closeModal();
    } catch (error) {
      setMessage(error.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="products-page">
      <section className="products-container">

        {/* SMALL PAGE HEADER */}

        <div className="shop-heading">
          <div>
            <span className="shop-eyebrow">
              VELORA / {currentPage.label}
            </span>

            <p>{currentPage.description}</p>
          </div>

          <Link to="/products" className="shop-all-link">
            SHOP ALL
          </Link>
        </div>

        {/* COLLECTION FILTERS */}

        {mode === "collections" && (
          <div className="collection-filters">
            {collections.map(item => (
              <button
                key={item}
                className={
                  collection === item ? "active" : ""
                }
                onClick={() => setCollection(item)}
              >
                {item}
              </button>
            ))}
          </div>
        )}

        {/* SEARCH */}

        <div className="product-search">
          <span>⌕</span>

          <input
            type="search"
            placeholder="Search dresses, tops, shoes, bags..."
            value={search}
            onChange={e => setSearch(e.target.value)}
          />
        </div>

        {/* CATEGORY FILTERS */}

        <div className="category-filters">
          {["All", ...visibleCategories].map(item => (
            <button
              key={item}
              className={
                selectedCategory === item ? "selected" : ""
              }
              onClick={() => handleCategory(item)}
            >
              {item}
            </button>
          ))}
        </div>

        {/* SORTING */}

        <div className="products-toolbar">
          <span>
            {loading
              ? "LOADING PRODUCTS..."
              : catalogError
                ? "PRODUCTS UNAVAILABLE"
                : pagination.totalProducts === 0
                  ? "0 PRODUCTS"
                  : `SHOWING ${
                      (page - 1) * 12 + 1
                    }–${
                      (page - 1) * 12 + filtered.length
                    } OF ${
                      pagination.totalProducts
                    } PRODUCTS`}
          </span>

          <select
            value={sort}
            onChange={e => setSort(e.target.value)}
          >
            <option value="featured">
              Featured
            </option>

            <option value="low">
              Price: Low to High
            </option>

            <option value="high">
              Price: High to Low
            </option>
          </select>
        </div>

        {/* BAG MESSAGE */}

        {message && (
          <div className="bag-message" role="status">
            <span>{message}</span>

            <Link to="/cart">
              VIEW BAG
            </Link>

            <button
              onClick={() => setMessage("")}
              aria-label="Close message"
            >
              ×
            </button>
          </div>
        )}

        {loading && (
          <div className="no-products" role="status">
            <h3>Loading collection...</h3>
            <p>Please wait while we fetch the latest products.</p>
          </div>
        )}

        {!loading && catalogError && (
          <div className="no-products" role="alert">
            <h3>Unable to load products</h3>
            <p>{catalogError}</p>

            <button
              className="product-add"
              onClick={() => setReload(value => value + 1)}
            >
              TRY AGAIN
            </button>
          </div>
        )}

        {/* PRODUCTS GRID */}

        <div className="products-grid">
          {!loading && !catalogError && filtered.map(product => (
            <article
              className="product-card"
              key={product.id}
            >
              <div className="product-image">

                <Link to={`/products/${product.id}`}>
                  <img
                    src={product.image}
                    alt={product.name}
                    loading="lazy"
                  />
                </Link>

                {product.isNew && (
                  <span className="product-label">
                    NEW
                  </span>
                )}

                <button
                  className={`wishlist-heart ${
                    wishlist.includes(product.id)
                      ? "saved"
                      : ""
                  }`}
                  disabled={busy}
                  onClick={() => handleWishlist(product.id)}
                  aria-label="Toggle wishlist"
                >
                  {wishlist.includes(product.id)
                    ? "♥"
                    : "♡"}
                </button>
              </div>

              <div className="product-info">

                <p className="product-category">
                  {product.category}
                </p>

                <Link
                  className="product-name"
                  to={`/products/${product.id}`}
                >
                  {product.name}
                </Link>

                <ProductRating
                  averageRating={product.averageRating}
                  totalReviews={product.totalReviews}
                />

                <p className="product-price">
                  ₹{product.price.toLocaleString("en-IN")}
                </p>

                <button
                  className="product-add"
                  disabled={getTotalStock(product) === 0}
                  onClick={() => handleBag(product)}
                >
                  {getTotalStock(product) === 0
                    ? "OUT OF STOCK"
                    : "ADD TO BAG"}
                </button>

              </div>
            </article>
          ))}
        </div>

        {/* EMPTY STATE */}

        {!loading && !catalogError && filtered.length === 0 && (
          <div className="no-products">
            <h3>No products found</h3>
            <p>Try another category or search.</p>
          </div>
        )}

        {/* PAGINATION */}

        {!loading &&
          !catalogError &&
          pagination.totalPages > 1 && (
          <nav
            className="catalog-pagination"
            aria-label="Product catalogue pages"
          >
            <button
              disabled={page === 1}
              onClick={() => changePage(page - 1)}
            >
              ← Previous
            </button>

            {pageNumbers.map((number, index) => (
              <span
                className="pagination-item"
                key={number}
              >
                {index > 0 &&
                  number - pageNumbers[index - 1] > 1 && (
                  <span className="pagination-dots">
                    …
                  </span>
                )}

                <button
                  className={
                    page === number ? "active" : ""
                  }
                  aria-current={
                    page === number ? "page" : undefined
                  }
                  aria-label={`Page ${number}`}
                  onClick={() => changePage(number)}
                >
                  {number}
                </button>
              </span>
            ))}

            <button
              disabled={page >= pagination.totalPages}
              onClick={() => changePage(page + 1)}
            >
              Next →
            </button>
          </nav>
        )}

        {/* SIZE SELECTION MODAL */}

        {selectedProduct && (
          <div
            className="size-modal-overlay"
            onClick={closeModal}
          >
            <div
              className="size-modal"
              role="dialog"
              aria-modal="true"
              aria-label="Select product size"
              onClick={e => e.stopPropagation()}
            >
              <button
                className="modal-close"
                onClick={closeModal}
                aria-label="Close size selection"
              >
                ×
              </button>

              <img
                className="modal-product-image"
                src={selectedProduct.image}
                alt={selectedProduct.name}
              />

              <h2>{selectedProduct.name}</h2>

              <p>
                ₹{selectedProduct.price.toLocaleString("en-IN")}
              </p>

              <h3>SELECT YOUR SIZE</h3>

              <div className="modal-sizes">
                {(selectedProduct.sizes || []).map(size => (
                  <button
                    key={size}
                    className={
                      selectedSize === size ? "active" : ""
                    }
                    disabled={getSizeStock(selectedProduct, size) === 0}
                    title={
                      getSizeStock(selectedProduct, size) === 0
                        ? "Out of stock"
                        : "Available"
                    }
                    onClick={() => setSelectedSize(size)}
                  >
                    {size}
                  </button>
                ))}
              </div>

              <button
                className="modal-add"
                disabled={
                  !selectedSize ||
                  busy ||
                  getSizeStock(selectedProduct, selectedSize) === 0
                }
                onClick={confirmAddToBag}
              >
                ADD TO BAG
              </button>

              <Link
                to={`/products/${selectedProduct.id}`}
                className="modal-details"
                onClick={closeModal}
              >
                VIEW FULL PRODUCT DETAILS
              </Link>
            </div>
          </div>
        )}

      </section>
    </main>
  );
}

export default Products;
