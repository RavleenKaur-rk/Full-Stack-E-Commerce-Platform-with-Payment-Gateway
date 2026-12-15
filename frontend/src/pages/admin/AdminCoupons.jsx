import { useEffect, useState } from "react";

import {
  getAdminCoupons,
  createAdminCoupon,
  updateAdminCoupon,
  deactivateAdminCoupon,
  restoreAdminCoupon
} from "../../utils/adminApi";

import "./AdminManagement.css";
import "./AdminCoupons.css";

function localDate(value) {
  const date = new Date(value);

  return new Date(
    date.getTime() - date.getTimezoneOffset() * 60000
  ).toISOString().slice(0, 16);
}

function emptyForm() {
  return {
    code: "",
    description: "",
    discountType: "percentage",
    discountValue: "",
    minimumOrderAmount: "0",
    maximumDiscount: "",
    startsAt: localDate(Date.now()),
    expiresAt: localDate(
      Date.now() + 30 * 24 * 60 * 60 * 1000
    ),
    isActive: true
  };
}

function couponStatus(coupon) {
  if (!coupon.isActive) return "Inactive";

  if (new Date(coupon.expiresAt) <= new Date()) {
    return "Expired";
  }

  if (new Date(coupon.startsAt) > new Date()) {
    return "Scheduled";
  }

  return "Active";
}

function money(value) {
  return `₹${Number(value).toLocaleString("en-IN")}`;
}

function formatDate(value) {
  return new Date(value).toLocaleString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit"
  });
}

export default function AdminCoupons() {
  const [coupons, setCoupons] = useState([]);
  const [form, setForm] = useState(emptyForm);
  const [editingId, setEditingId] = useState("");
  const [showForm, setShowForm] = useState(false);

  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("All");

  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  async function loadCoupons(signal) {
    try {
      const data = await getAdminCoupons(signal);

      if (!signal?.aborted) {
        setCoupons(data.coupons);
      }
    } catch (error) {
      if (!signal?.aborted) {
        setError(error.message);
      }
    } finally {
      if (!signal?.aborted) {
        setLoading(false);
      }
    }
  }

  useEffect(() => {
    const controller = new AbortController();

    loadCoupons(controller.signal);

    return () => controller.abort();
  }, []);

  function changeField(key, value) {
    setForm(previous => ({
      ...previous,
      [key]: value
    }));
  }

  function openCreate() {
    setForm(emptyForm());
    setEditingId("");
    setShowForm(true);
    setError("");
    setSuccess("");
  }

  function openEdit(coupon) {
    setEditingId(coupon._id);

    setForm({
      code: coupon.code,
      description: coupon.description || "",
      discountType: coupon.discountType,
      discountValue: String(coupon.discountValue),
      minimumOrderAmount: String(
        coupon.minimumOrderAmount || 0
      ),
      maximumDiscount:
        coupon.maximumDiscount == null
          ? ""
          : String(coupon.maximumDiscount),
      startsAt: localDate(coupon.startsAt),
      expiresAt: localDate(coupon.expiresAt),
      isActive: coupon.isActive
    });

    setShowForm(true);
    setError("");
    setSuccess("");
  }

  async function saveCoupon(event) {
    event.preventDefault();

    if (busy) return;

    setError("");
    setSuccess("");

    const value = Number(form.discountValue);
    const minimum = Number(form.minimumOrderAmount);
    const maximum = form.maximumDiscount === ""
      ? null
      : Number(form.maximumDiscount);

    if (!/^[A-Z0-9_-]{3,30}$/.test(
      form.code.trim().toUpperCase()
    )) {
      setError("Enter a valid coupon code.");
      return;
    }

    if (
      !Number.isSafeInteger(value) ||
      value < 1 ||
      (form.discountType === "percentage" && value > 100)
    ) {
      setError("Enter a valid discount value.");
      return;
    }

    if (!Number.isSafeInteger(minimum) || minimum < 0) {
      setError("Invalid minimum order amount.");
      return;
    }

    if (
      maximum !== null &&
      (!Number.isSafeInteger(maximum) || maximum < 1)
    ) {
      setError("Invalid maximum discount.");
      return;
    }

    const start = new Date(form.startsAt);
    const expiry = new Date(form.expiresAt);

    if (
      !Number.isFinite(start.getTime()) ||
      !Number.isFinite(expiry.getTime()) ||
      expiry <= start
    ) {
      setError("Expiry must be after the starting date.");
      return;
    }

    const payload = {
      code: form.code.trim().toUpperCase(),
      description: form.description.trim(),
      discountType: form.discountType,
      discountValue: value,
      minimumOrderAmount: minimum,
      maximumDiscount: maximum,
      startsAt: start.toISOString(),
      expiresAt: expiry.toISOString(),
      isActive: form.isActive
    };

    setBusy(true);

    try {
      const result = editingId
        ? await updateAdminCoupon(editingId, payload)
        : await createAdminCoupon(payload);

      setSuccess(result.message);
      setShowForm(false);

      await loadCoupons();

    } catch (error) {
      setError(error.message);
    } finally {
      setBusy(false);
    }
  }

  async function toggleCoupon(coupon) {
    if (busy) return;

    const action = coupon.isActive
      ? "deactivate"
      : "restore";

    if (!window.confirm(
      `Are you sure you want to ${action} ${coupon.code}?`
    )) return;

    setBusy(true);
    setError("");
    setSuccess("");

    try {
      const result = coupon.isActive
        ? await deactivateAdminCoupon(coupon._id)
        : await restoreAdminCoupon(coupon._id);

      setSuccess(result.message);

      await loadCoupons();

    } catch (error) {
      setError(error.message);
    } finally {
      setBusy(false);
    }
  }

  const activeCount = coupons.filter(
    coupon => couponStatus(coupon) === "Active"
  ).length;

  const expiredCount = coupons.filter(
    coupon => couponStatus(coupon) === "Expired"
  ).length;

  const filtered = coupons.filter(coupon => {
    const matchesSearch =
      coupon.code.toLowerCase().includes(
        search.toLowerCase().trim()
      );

    const matchesStatus =
      filter === "All" ||
      couponStatus(coupon) === filter;

    return matchesSearch && matchesStatus;
  });

  return (
    <div className="admin-management admin-coupons">

      <div className="ac-heading">
        <div>
          <span>PROMOTIONAL MANAGEMENT</span>
          <h1>Coupon Management</h1>
          <p>Manage promotional offers and discounts.</p>
        </div>

        <button
          className="ac-primary"
          disabled={busy || loading || showForm}
          onClick={openCreate}
        >
          + CREATE COUPON
        </button>
      </div>

      {error && (
        <div className="admin-error-message" role="alert">
          {error}
        </div>
      )}

      {success && (
        <div className="admin-success-message" role="status">
          {success}
        </div>
      )}

      <div className="admin-management-summary">
        <div>
          <span>Total Coupons</span>
          <h2>{loading ? "—" : coupons.length}</h2>
        </div>

        <div>
          <span>Active Coupons</span>
          <h2>{loading ? "—" : activeCount}</h2>
        </div>

        <div>
          <span>Expired Coupons</span>
          <h2>{loading ? "—" : expiredCount}</h2>
        </div>
      </div>

      {showForm && (
        <section className="ac-form-panel">

          <h2>
            {editingId ? "Edit Coupon" : "Create Coupon"}
          </h2>

          <form onSubmit={saveCoupon}>

            <fieldset disabled={busy}>
              <div className="admin-form-grid">

                <label>
                  Coupon Code *
                  <input
                    required
                    minLength={3}
                    maxLength={30}
                    pattern="[A-Za-z0-9_\\-]{3,30}"
                    placeholder="VELORA10"
                    value={form.code}
                    onChange={e => changeField(
                      "code",
                      e.target.value.toUpperCase()
                    )}
                  />
                </label>

                <label>
                  Discount Type *
                  <select
                    value={form.discountType}
                    onChange={e => changeField(
                      "discountType",
                      e.target.value
                    )}
                  >
                    <option value="percentage">
                      Percentage (%)
                    </option>
                    <option value="fixed">
                      Fixed Amount (₹)
                    </option>
                  </select>
                </label>

                <label className="admin-full-width">
                  Description
                  <textarea
                    rows={3}
                    maxLength={200}
                    value={form.description}
                    onChange={e => changeField(
                      "description",
                      e.target.value
                    )}
                  />
                </label>

                <label>
                  Discount Value *
                  <input
                    type="number"
                    required
                    min="1"
                    step="1"
                    max={
                      form.discountType === "percentage"
                        ? 100
                        : undefined
                    }
                    value={form.discountValue}
                    onChange={e => changeField(
                      "discountValue",
                      e.target.value
                    )}
                  />
                </label>

                <label>
                  Minimum Order Amount (₹)
                  <input
                    type="number"
                    required
                    min="0"
                    step="1"
                    value={form.minimumOrderAmount}
                    onChange={e => changeField(
                      "minimumOrderAmount",
                      e.target.value
                    )}
                  />
                </label>

                <label>
                  Maximum Discount (₹)
                  <input
                    type="number"
                    min="1"
                    step="1"
                    placeholder="No maximum limit"
                    value={form.maximumDiscount}
                    onChange={e => changeField(
                      "maximumDiscount",
                      e.target.value
                    )}
                  />
                </label>

                <label>
                  Starts At *
                  <input
                    type="datetime-local"
                    required
                    value={form.startsAt}
                    onChange={e => changeField(
                      "startsAt",
                      e.target.value
                    )}
                  />
                </label>

                <label>
                  Expires At *
                  <input
                    type="datetime-local"
                    required
                    value={form.expiresAt}
                    onChange={e => changeField(
                      "expiresAt",
                      e.target.value
                    )}
                  />
                </label>

                <label className="admin-checkbox">
                  <input
                    type="checkbox"
                    checked={form.isActive}
                    onChange={e => changeField(
                      "isActive",
                      e.target.checked
                    )}
                  />
                  Enable Coupon
                </label>

              </div>
            </fieldset>

            <p className="admin-form-note">
              Coupon dates use your local time.
              Coupons can be reused while eligible and active.
            </p>

            <div className="admin-form-actions">
              <button
                type="button"
                className="admin-secondary"
                disabled={busy}
                onClick={() => setShowForm(false)}
              >
                Cancel
              </button>

              <button
                type="submit"
                className="ac-primary"
                disabled={busy}
              >
                {busy ? "SAVING..." : "SAVE COUPON"}
              </button>
            </div>

          </form>
        </section>
      )}

      <div className="admin-filter-bar">

        <input
          placeholder="Search coupon code..."
          aria-label="Search coupon code"
          value={search}
          onChange={e => setSearch(e.target.value)}
        />

        <select
          aria-label="Filter coupon status"
          value={filter}
          onChange={e => setFilter(e.target.value)}
        >
          <option>All</option>
          <option>Active</option>
          <option>Inactive</option>
          <option>Expired</option>
          <option>Scheduled</option>
        </select>

        <button
          className="admin-secondary"
          disabled={busy || loading}
          onClick={() => {
            setError("");
            setLoading(true);
            loadCoupons();
          }}
        >
          Refresh
        </button>

      </div>

      <div className="ac-table-panel">

        {loading ? (
          <p className="ac-empty">Loading coupons...</p>
        ) : (
          <table className="ac-table">

            <thead>
              <tr>
                <th>Coupon</th>
                <th>Discount</th>
                <th>Min. Order</th>
                <th>Max. Discount</th>
                <th>Expiry</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>

            <tbody>

              {filtered.map(coupon => {
                const status = couponStatus(coupon);

                return (
                  <tr key={coupon._id}>

                    <td>
                      <strong>{coupon.code}</strong>
                      <p className="ac-description">
                        {coupon.description}
                      </p>
                    </td>

                    <td>
                      {coupon.discountType === "percentage"
                        ? `${coupon.discountValue}%`
                        : money(coupon.discountValue)}
                    </td>

                    <td>
                      {money(coupon.minimumOrderAmount)}
                    </td>

                    <td>
                      {coupon.maximumDiscount == null
                        ? "No limit"
                        : money(coupon.maximumDiscount)}
                    </td>

                    <td>
                      {formatDate(coupon.expiresAt)}
                    </td>

                    <td>
                      <span className={
                        `ac-status ac-${status.toLowerCase()}`
                      }>
                        {status}
                      </span>
                    </td>

                    <td>
                      <div className="admin-actions">

                        <button
                          className="admin-secondary"
                          disabled={busy || showForm}
                          onClick={() => openEdit(coupon)}
                        >
                          Edit
                        </button>

                        <button
                          className={
                            coupon.isActive
                              ? "admin-danger"
                              : "admin-restore"
                          }
                          disabled={busy || showForm}
                          onClick={() => toggleCoupon(coupon)}
                        >
                          {coupon.isActive
                            ? "Deactivate"
                            : "Restore"}
                        </button>

                      </div>
                    </td>

                  </tr>
                );
              })}

              {filtered.length === 0 && (
                <tr>
                  <td colSpan={7} className="ac-empty">
                    No coupons found.
                  </td>
                </tr>
              )}

            </tbody>
          </table>
        )}

      </div>

    </div>
  );
}
