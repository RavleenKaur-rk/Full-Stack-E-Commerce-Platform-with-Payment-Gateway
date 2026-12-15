import { useEffect, useState } from "react";

import {
  Link,
  useNavigate,
  useParams
} from "react-router-dom";

import {
  getAdminProduct,
  createAdminProduct,
  updateAdminProduct
} from "../../utils/adminApi";

import "./AdminManagement.css";

const categories = [
  "Summer",
  "Winter",
  "Dresses",
  "Tops",
  "Jeans",
  "Outerwear",
  "Shoes",
  "Sandals",
  "Bags",
  "Jewellery",
  "Accessories"
];

const collections = [
  "Everyday Edit",
  "Evening Edit",
  "Modern Classics",
  "Seasonal Edit"
];

const initialForm = {
  productId: "",
  name: "",
  price: "",
  category: "Summer",
  brand: "VELORA",
  image: "",
  images: "",
  description: "",
  color: "",
  fabric: "",
  fit: "",
  sizes: "XS, S, M, L, XL",
  fashionCollection: "Everyday Edit",
  isNewArrival: false,
  details: "",
  care: "",
  delivery: "Shipping calculated at checkout."
};

function splitLines(value) {
  return value
    .split("\n")
    .map(item => item.trim())
    .filter(Boolean);
}

export default function AdminProductForm() {
  const { id } = useParams();
  const navigate = useNavigate();

  const editing = Boolean(id);

  const [form, setForm] = useState(initialForm);
  const [loading, setLoading] = useState(editing);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [loadFailed, setLoadFailed] = useState(false);

  useEffect(() => {
    const controller = new AbortController();

    setError("");
    setLoadFailed(false);
    setForm(initialForm);

    if (!id) {
      setLoading(false);
      return () => controller.abort();
    }

    setLoading(true);

    getAdminProduct(id, controller.signal)
      .then(data => {
        if (controller.signal.aborted) return;

        const p = data.product;

        setForm({
          productId: p.productId,
          name: p.name,
          price: String(p.price),
          category: p.category,
          brand: p.brand || "VELORA",
          image: p.image,
          images: (p.images || []).join("\n"),
          description: p.description,
          color: p.color || "",
          fabric: p.fabric || "",
          fit: p.fit || "",
          sizes: p.sizes.join(", "),
          fashionCollection: p.fashionCollection,
          isNewArrival: p.isNewArrival,
          details: (p.details || []).join("\n"),
          care: (p.care || []).join("\n"),
          delivery: p.delivery || ""
        });
      })
      .catch(error => {
        if (!controller.signal.aborted) {
          setError(error.message);
          setLoadFailed(true);
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      });

    return () => controller.abort();
  }, [id]);

  function change(field, value) {
    setForm(previous => ({
      ...previous,
      [field]: value
    }));
  }

  function changeCategory(value) {
    setForm(previous => {
      let sizes = previous.sizes;

      if (!editing) {
        if (["Shoes", "Sandals"].includes(value)) {
          sizes = "UK 3, UK 4, UK 5, UK 6, UK 7, UK 8";
        } else if (
          ["Bags", "Jewellery", "Accessories"].includes(value)
        ) {
          sizes = "One Size";
        } else {
          sizes = "XS, S, M, L, XL";
        }
      }

      return {
        ...previous,
        category: value,
        sizes
      };
    });
  }

  async function handleSubmit(event) {
    event.preventDefault();

    if (saving || loadFailed) return;

    setError("");

    const price = Number(form.price);

    const sizes = form.sizes
      .split(",")
      .map(size => size.trim())
      .filter(Boolean);

    if (!Number.isSafeInteger(price) || price < 1) {
      setError("Price must be a positive whole number.");
      return;
    }

    if (
      !form.name.trim() ||
      !form.description.trim() ||
      !form.image.trim()
    ) {
      setError("Please complete all required fields.");
      return;
    }

    if (!editing) {
      if (!/^[a-z0-9][a-z0-9-]{0,99}$/.test(form.productId)) {
        setError("Enter a valid lowercase product ID.");
        return;
      }

      if (
        sizes.length === 0 ||
        sizes.length > 30 ||
        sizes.some(size => size.length > 30) ||
        new Set(sizes).size !== sizes.length
      ) {
        setError("Please enter unique and valid sizes.");
        return;
      }
    }

    const payload = {
      name: form.name.trim(),
      price,
      category: form.category,
      brand: form.brand.trim(),
      image: form.image.trim(),
      images: splitLines(form.images),
      description: form.description.trim(),
      color: form.color.trim(),
      fabric: form.fabric.trim(),
      fit: form.fit.trim(),
      fashionCollection: form.fashionCollection,
      isNewArrival: form.isNewArrival,
      details: splitLines(form.details),
      care: splitLines(form.care),
      delivery: form.delivery.trim()
    };

    if (!editing) {
      payload.productId = form.productId;
      payload.sizes = sizes;
    }

    setSaving(true);

    try {
      if (editing) {
        await updateAdminProduct(id, payload);
      } else {
        await createAdminProduct(payload);
      }

      navigate("/admin/products");

    } catch (error) {
      setError(error.message);
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return (
      <div className="admin-state">
        Loading product...
      </div>
    );
  }

  if (loadFailed) {
    return (
      <div className="admin-state">
        <p>{error}</p>
        <Link to="/admin/products">
          Return to Products
        </Link>
      </div>
    );
  }

  return (
    <div className="admin-management">

      <div className="admin-page-heading">

        <div>
          <span>CATALOGUE MANAGEMENT</span>
          <h1>{editing ? "Edit Product" : "Add Product"}</h1>
          <p>Manage product information and presentation.</p>
        </div>

        <Link
          to="/admin/products"
          className="admin-secondary admin-link"
        >
          ← Back to Products
        </Link>

      </div>

      {error && (
        <div className="admin-error-message" role="alert">
          {error}
        </div>
      )}

      <form
        className="admin-product-form"
        onSubmit={handleSubmit}
      >

        <section className="admin-panel">

          <h2>Basic Information</h2>

          <div className="admin-form-grid">

            <label>
              Product ID *
              <input
                required
                disabled={editing}
                maxLength={100}
                pattern="[a-z0-9][a-z0-9\-]{0,99}"
                placeholder="summer-linen-01"
                value={form.productId}
                onChange={e =>
                  change("productId", e.target.value.toLowerCase())
                }
              />
            </label>

            <label>
              Product Name *
              <input
                required
                maxLength={200}
                value={form.name}
                onChange={e => change("name", e.target.value)}
              />
            </label>

            <label>
              Price (₹) *
              <input
                type="number"
                min="1"
                step="1"
                required
                value={form.price}
                onChange={e => change("price", e.target.value)}
              />
            </label>

            <label>
              Brand
              <input
                value={form.brand}
                onChange={e => change("brand", e.target.value)}
              />
            </label>

            <label>
              Category *
              <select
                value={form.category}
                onChange={e => changeCategory(e.target.value)}
              >
                {categories.map(category => (
                  <option key={category}>{category}</option>
                ))}
              </select>
            </label>

            <label>
              Collection *
              <select
                value={form.fashionCollection}
                onChange={e =>
                  change("fashionCollection", e.target.value)
                }
              >
                {collections.map(collection => (
                  <option key={collection}>
                    {collection}
                  </option>
                ))}
              </select>
            </label>

            <label className="admin-full-width">
              Description *
              <textarea
                required
                rows={5}
                value={form.description}
                onChange={e =>
                  change("description", e.target.value)
                }
              />
            </label>

          </div>

        </section>

        <section className="admin-panel">

          <h2>Product Images</h2>

          <div className="admin-form-grid">

            <label className="admin-full-width">
              Main Image URL *
              <input
                required
                value={form.image}
                placeholder="https://..."
                onChange={e => change("image", e.target.value)}
              />
            </label>

            {form.image && (
              <img
                className="admin-image-preview"
                src={form.image}
                alt="Product preview"
              />
            )}

            <label className="admin-full-width">
              Additional Image URLs — one per line
              <textarea
                rows={4}
                value={form.images}
                onChange={e => change("images", e.target.value)}
              />
            </label>

          </div>

        </section>

        <section className="admin-panel">

          <h2>Product Specifications</h2>

          <div className="admin-form-grid">

            {["color", "fabric", "fit"].map(field => (
              <label key={field}>
                {field.charAt(0).toUpperCase() + field.slice(1)}
                <input
                  value={form[field]}
                  onChange={e => change(field, e.target.value)}
                />
              </label>
            ))}

            <label>
              Available Sizes *
              <input
                required
                disabled={editing}
                value={form.sizes}
                onChange={e => change("sizes", e.target.value)}
              />
              <small>
                {editing
                  ? "Existing sizes cannot be modified."
                  : "Separate sizes using commas."}
              </small>
            </label>

            <label className="admin-full-width">
              Product Details — one per line
              <textarea
                rows={4}
                value={form.details}
                onChange={e => change("details", e.target.value)}
              />
            </label>

            <label className="admin-full-width">
              Care Instructions — one per line
              <textarea
                rows={4}
                value={form.care}
                onChange={e => change("care", e.target.value)}
              />
            </label>

            <label className="admin-full-width">
              Delivery Information
              <input
                value={form.delivery}
                onChange={e => change("delivery", e.target.value)}
              />
            </label>

            <label className="admin-checkbox">
              <input
                type="checkbox"
                checked={form.isNewArrival}
                onChange={e =>
                  change("isNewArrival", e.target.checked)
                }
              />
              Mark as New Arrival
            </label>

          </div>

        </section>

        {!editing && (
          <p className="admin-form-note">
            New products start with zero stock.
            Add available stock from Inventory Management.
          </p>
        )}

        <div className="admin-form-actions">

          <Link
            to="/admin/products"
            className="admin-secondary admin-link"
          >
            Cancel
          </Link>

          <button
            className="admin-primary"
            type="submit"
            disabled={saving}
          >
            {saving
              ? "Saving..."
              : editing
                ? "Save Changes"
                : "Create Product"}
          </button>

        </div>

      </form>

    </div>
  );
}