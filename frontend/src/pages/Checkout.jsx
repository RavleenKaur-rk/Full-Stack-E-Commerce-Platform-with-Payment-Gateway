import { useEffect, useState, useRef } from "react";
import { Link, useNavigate } from "react-router-dom";

import {
  getAddresses,
  createAddress,
  updateAddress,
  deleteAddress,
  getCheckoutSummary,
  placeOrder,
  getMyOrders
} from "../utils/checkoutApi";

import { getToken, getSessionId, getUser } from "../utils/auth";

import "./Checkout.css";

const emptyAddress = {
  fullName: "",
  phone: "",
  addressLine1: "",
  addressLine2: "",
  landmark: "",
  city: "",
  state: "",
  pincode: "",
  addressType: "Home"
};

const fields = [
  ["fullName", "Full Name", true],
  ["phone", "Mobile Number", true],
  ["addressLine1", "House No. / Street Address", true],
  ["addressLine2", "Apartment / Area", false],
  ["landmark", "Landmark", false],
  ["city", "City", true],
  ["state", "State", true],
  ["pincode", "PIN Code", true]
];

function money(amount) {
  return `₹${Number(amount).toLocaleString("en-IN")}`;
}

export default function Checkout() {
  const navigate = useNavigate();

  const [addresses, setAddresses] = useState([]);
  const [selected, setSelected] = useState("");
  const [checkout, setCheckout] = useState(null);

  const [form, setForm] = useState(emptyAddress);
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState("");

  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [paying, setPaying] = useState(false);
  const [error, setError] = useState("");

  const [couponInput, setCouponInput] = useState("");
  const [couponBusy, setCouponBusy] = useState(false);
  const [couponError, setCouponError] = useState("");
  const couponLock = useRef(false);

  const paymentLock = useRef(false);
  const mounted = useRef(false);
  const paymentPopup = useRef(null);

  useEffect(() => {
    mounted.current = true;

    return () => {
      mounted.current = false;
      paymentPopup.current?.close();
    };
  }, []);

  useEffect(() => {
    let active = true;

    async function loadCheckout() {
      try {
        const orders = await getMyOrders();

        if (!active) return;

        const pendingOrder = orders.find(order =>
          order.status === "created" &&
          order.stockStatus === "reserved"
        );

        if (pendingOrder) {
          navigate(
            `/order-confirmation/${pendingOrder._id}`,
            { replace: true }
          );

          return;
        }

        const [savedAddresses, summary] =
          await Promise.all([
            getAddresses(),
            getCheckoutSummary()
          ]);

        if (!active) return;

        setAddresses(savedAddresses);
        setCheckout(summary);

        if (savedAddresses.length > 0) {
          setSelected(savedAddresses[0]._id);
        } else {
          setShowForm(true);
        }

      } catch (error) {
        if (active) setError(error.message);
      } finally {
        if (active) setLoading(false);
      }
    }

    loadCheckout();

    return () => {
      active = false;
    };
  }, [navigate]);

  function openNewAddress() {
    setForm({ ...emptyAddress });
    setEditingId("");
    setShowForm(true);
    setError("");
  }

  function editAddress(address) {
    const values = {};

    Object.keys(emptyAddress).forEach(key => {
      values[key] = address[key] || emptyAddress[key];
    });

    setForm(values);
    setEditingId(address._id);
    setShowForm(true);
    setError("");
  }

  async function saveAddress(event) {
    event.preventDefault();

    if (busy || paying) return;

    setBusy(true);
    setError("");

    try {
      const data = editingId
        ? await updateAddress(editingId, form)
        : await createAddress(form);

      const updated = await getAddresses();

      setAddresses(updated);
      setSelected(data.address._id);
      setShowForm(false);
      setEditingId("");
      setForm({ ...emptyAddress });

    } catch (error) {
      setError(error.message);
    } finally {
      setBusy(false);
    }
  }

  async function removeAddress(id) {
    if (busy || paying) return;

    if (!window.confirm("Delete this address?")) {
      return;
    }

    setBusy(true);
    setError("");

    try {
      await deleteAddress(id);

      const updated = await getAddresses();

      setAddresses(updated);

      if (selected === id) {
        setSelected(updated[0]?._id || "");
      }

      if (editingId === id) {
        setEditingId("");
        setShowForm(false);
      }

      if (updated.length === 0) {
        openNewAddress();
      }

    } catch (error) {
      setError(error.message);
    } finally {
      setBusy(false);
    }
  }

  async function applyCoupon(remove = false) {
    if (
      couponLock.current ||
      paymentLock.current ||
      busy ||
      paying
    ) return;

    const code = remove
      ? ""
      : couponInput.trim().toUpperCase();

    if (!remove && !code) {
      setCouponError("Please enter a coupon code.");
      return;
    }

    const token = getSessionId();

    couponLock.current = true;
    setCouponBusy(true);
    setCouponError("");

    try {
      const result = await getCheckoutSummary(code);

      if (
        !mounted.current ||
        getSessionId() !== token
      ) return;

      setCheckout(result);
      setCouponInput(result.summary.couponCode || "");

    } catch (error) {
      if (
        mounted.current &&
        getSessionId() === token
      ) {
        setCouponError(error.message);
      }
    } finally {
      couponLock.current = false;

      if (mounted.current) {
        setCouponBusy(false);
      }
    }
  }

  // Razorpay payment integration
  async function handlePayment() {
    if (
      paymentLock.current ||
      couponLock.current ||
      couponBusy ||
      busy ||
      !selected ||
      showForm
    ) {
      return;
    }

    if (typeof window.Razorpay !== "function") {
      setError(
        "Payment gateway could not load. Please refresh the page."
      );
      return;
    }

    const token = getSessionId();
    const user = getUser();

    if (!token || !user?.id) {
      navigate("/login");
      return;
    }

    const address = addresses.find(
      item => item._id === selected
    );

    if (!address) {
      setError("Please select a delivery address.");
      return;
    }

    paymentLock.current = true;
    setPaying(true);
    setError("");

    const storageKey = `veloraCheckoutAttempt:${user.id}`;

    let orderId = null;

    function releasePaymentLock() {
      paymentLock.current = false;
      paymentPopup.current = null;

      if (mounted.current) {
        setPaying(false);
      }
    }

    function openConfirmation() {
      releasePaymentLock();

      if (
        mounted.current &&
        getSessionId() === token &&
        orderId
      ) {
        navigate(`/order-confirmation/${orderId}`);
      }
    }

    try {
      let attempt = null;

      try {
        attempt = JSON.parse(
          sessionStorage.getItem(storageKey) || "null"
        );
      } catch {
        attempt = null;
      }

      const existingOrders = await getMyOrders();

      if (
        !mounted.current ||
        getSessionId() !== token
      ) {
        releasePaymentLock();
        return;
      }

      const pendingOrder = existingOrders.find(
        order =>
          order.status === "created" &&
          order.stockStatus === "reserved"
      );

      if (pendingOrder) {
        orderId = pendingOrder._id;
        openConfirmation();
        return;
      }

      if (attempt?.orderId) {
        const previousOrder = existingOrders.find(
          order => order._id === attempt.orderId
        );

        if (
          previousOrder &&
          previousOrder.stockStatus !== "reserved"
        ) {
          attempt = null;
          sessionStorage.removeItem(storageKey);
        }
      }

      const fingerprint = JSON.stringify({
        addressId: selected,
        couponCode: checkout.summary.couponCode || null,
        total: checkout.summary.total,
        items: checkout.items.map(item => [
          item.productId,
          item.size,
          item.quantity,
          item.price
        ]).sort()
      });

      if (
        !attempt?.key ||
        attempt.fingerprint !== fingerprint
      ) {
        attempt = {
          key: crypto.randomUUID(),
          fingerprint,
          orderId: null
        };
      }

      sessionStorage.setItem(
        storageKey,
        JSON.stringify(attempt)
      );

      const idempotencyKey = attempt.key;

      const data = await placeOrder(
        selected,
        idempotencyKey,
        checkout.summary.couponCode || null,
        checkout.summary.total
      );

      orderId = data.order.id;

      if (getSessionId() === token) {
        sessionStorage.setItem(
          storageKey,
          JSON.stringify({
            ...attempt,
            orderId
          })
        );
      }

      if (
        !mounted.current ||
        getSessionId() !== token
      ) {
        releasePaymentLock();
        return;
      }

      if (
        typeof data.payment?.keyId !== "string" ||
        !data.payment.keyId.startsWith("rzp_test_") ||
        typeof data.payment.orderId !== "string" ||
        !data.payment.orderId.startsWith("order_")
      ) {
        throw new Error(
          "Only test-mode payments are allowed."
        );
      }

      if (
        data.payment.amount !== checkout.summary.total * 100 ||
        data.payment.currency !== "INR"
      ) {
        throw new Error(
          "Payment amount mismatch. Payment stopped."
        );
      }

      const options = {
        key: data.payment.keyId,

        amount: data.payment.amount,

        currency: data.payment.currency,

        order_id: data.payment.orderId,

        name: "VELORA",

        description: `Order ${data.order.orderNumber}`,

        prefill: {
          name: address.fullName,
          email: user.email || "",
          contact: address.phone
        },

        theme: {
          color: "#292620"
        },

        handler: function () {
          // Backend must verify the payment.
          // Client callback alone does not confirm it.
          openConfirmation();
        },

        modal: {
          ondismiss: function () {
            openConfirmation();
          },

          confirm_close: true,

          escape: true
        },

        retry: {
          enabled: true
        }
      };

      const razorpay = new window.Razorpay(options);

      paymentPopup.current = razorpay;

      razorpay.on("payment.failed", function () {
        if (
          mounted.current &&
          getSessionId() === token
        ) {
          setError(
            "Payment attempt failed. You may retry inside Razorpay."
          );
        }
      });

      razorpay.open();

    } catch (error) {
      releasePaymentLock();

      if (
        !mounted.current ||
        getSessionId() !== token
      ) {
        return;
      }

      if (orderId) {
        setError(
          error.message +
          " Your order has been saved. Check My Orders before retrying."
        );
        return;
      }

      if (
        error.status === 503 ||
        !error.status
      ) {
        setError(
          "Payment initialization could not be confirmed. " +
          "Please check My Orders before attempting payment again."
        );
        return;
      }

      setError(error.message);

      if (
        error.message.includes("Checkout amount changed")
      ) {
        try {
          const refreshed = await getCheckoutSummary(
            checkout.summary.couponCode || ""
          );

          if (
            mounted.current &&
            getSessionId() === token
          ) {
            setCheckout(refreshed);

            setError(
              "Your checkout amount has changed. Please review the new total before paying."
            );
          }
        } catch (refreshError) {
          if (
            mounted.current &&
            getSessionId() === token
          ) {
            setError(refreshError.message);
          }
        }
      }
    }
  }

  if (loading) {
    return (
      <main className="checkout-page">
        <h2>Preparing your checkout...</h2>
      </main>
    );
  }

  if (!checkout) {
    return (
      <main className="checkout-page">
        <h2>Checkout unavailable</h2>
        <p className="checkout-error">{error}</p>

        <Link to="/cart">
          Return to Shopping Bag
        </Link>
      </main>
    );
  }

  return (
    <main className="checkout-page">

      <div className="checkout-heading">
        <span>THE VELORA EXPERIENCE</span>
        <h1>Checkout</h1>
        <p>Complete your delivery and payment details.</p>
      </div>

      {error && (
        <p className="checkout-error" role="alert">
          {error}{" "}
          <Link to="/orders">View My Orders</Link>
        </p>
      )}

      <div className="checkout-layout">

        <section className="checkout-delivery">

          <div className="checkout-section-heading">
            <h2>Delivery Address</h2>

            <button
              type="button"
              disabled={busy || paying}
              onClick={openNewAddress}
            >
              + Add Address
            </button>
          </div>

          {addresses.map(address => (
            <div
              key={address._id}
              className={
                selected === address._id
                  ? "checkout-address selected"
                  : "checkout-address"
              }
            >
              <label className="checkout-address-label">

                <input
                  type="radio"
                  name="deliveryAddress"
                  checked={selected === address._id}
                  disabled={busy || paying}
                  onChange={() => setSelected(address._id)}
                />

                <div>
                  <span className="checkout-address-type">
                    {address.addressType}
                  </span>

                  <h3>{address.fullName}</h3>

                  <p>{address.addressLine1}</p>

                  {address.addressLine2 && (
                    <p>{address.addressLine2}</p>
                  )}

                  {address.landmark && (
                    <p>{address.landmark}</p>
                  )}

                  <p>
                    {address.city}, {address.state}
                    {" - "}{address.pincode}
                  </p>

                  <p>{address.country}</p>
                  <p>Phone: {address.phone}</p>
                </div>

              </label>

              <div className="checkout-address-actions">

                <button
                  disabled={busy || paying}
                  onClick={() => editAddress(address)}
                >
                  Edit
                </button>

                <button
                  disabled={busy || paying}
                  onClick={() => removeAddress(address._id)}
                >
                  Delete
                </button>

              </div>
            </div>
          ))}

          {showForm && (
            <form
              className="checkout-form"
              onSubmit={saveAddress}
            >
              <h3>
                {editingId
                  ? "Edit Delivery Address"
                  : "New Delivery Address"}
              </h3>

              <div className="checkout-form-grid">

                {fields.map(([key, label, required]) => (
                  <label key={key}>
                    {label}{required ? " *" : ""}

                    <input
                      type={key === "phone" ? "tel" : "text"}
                      value={form[key]}
                      required={required}
                      disabled={busy || paying}
                      maxLength={
                        key === "phone" ? 10 :
                        key === "pincode" ? 6 :
                        key.startsWith("addressLine") ? 200 : 100
                      }
                      pattern={
                        key === "phone"
                          ? "[6-9][0-9]{9}"
                          : key === "pincode"
                            ? "[1-9][0-9]{5}"
                            : undefined
                      }
                      onChange={event =>
                        setForm(previous => ({
                          ...previous,
                          [key]: event.target.value
                        }))
                      }
                    />

                  </label>
                ))}

                <label>
                  Address Type

                  <select
                    value={form.addressType}
                    disabled={busy || paying}
                    onChange={event =>
                      setForm(previous => ({
                        ...previous,
                        addressType: event.target.value
                      }))
                    }
                  >
                    <option>Home</option>
                    <option>Work</option>
                    <option>Other</option>
                  </select>
                </label>

                <label>
                  Country
                  <input value="India" readOnly />
                </label>

              </div>

              <div className="checkout-form-actions">

                <button
                  className="checkout-primary"
                  type="submit"
                  disabled={busy || paying}
                >
                  {busy ? "SAVING..." : "SAVE ADDRESS"}
                </button>

                <button
                  type="button"
                  disabled={busy || paying}
                  onClick={() => setShowForm(false)}
                >
                  Cancel
                </button>

              </div>
            </form>
          )}

          <div className="checkout-payment">
            <h2>Payment Method</h2>

            <h3>Secure Online Payment</h3>

            <p>
              UPI, Debit Card, Credit Card and Net Banking.
            </p>

            <p>
              Payments are securely processed by Razorpay.
            </p>

            <div className="checkout-test-notice">
              TEST MODE — No real money will be collected.
            </div>
          </div>

        </section>

        <aside className="checkout-summary">

          <h2>Order Summary</h2>

          {checkout.items.map(item => (
            <div
              className="checkout-product"
              key={`${item.productId}-${item.size}`}
            >
              <img src={item.image} alt={item.name} />

              <div>
                <h4>{item.name}</h4>
                <p>Size: {item.size}</p>
                <p>Quantity: {item.quantity}</p>
                <strong>{money(item.lineTotal)}</strong>
              </div>
            </div>
          ))}

          <div className="checkout-coupon">

            <h3>Have a Coupon?</h3>

            <form
              className="checkout-coupon-form"
              onSubmit={event => {
                event.preventDefault();
                applyCoupon();
              }}
            >
              <input
                type="text"
                aria-label="Coupon code"
                placeholder="Enter coupon code"
                maxLength={30}
                value={couponInput}
                disabled={busy || paying || couponBusy}
                onChange={event => {
                  setCouponInput(
                    event.target.value.toUpperCase()
                  );
                  setCouponError("");
                }}
              />

              <button
                type="submit"
                disabled={busy || paying || couponBusy}
              >
                {couponBusy ? "WAIT..." : "APPLY"}
              </button>
            </form>

            {checkout.summary.couponCode && (
              <div className="checkout-coupon-success">
                <span>
                  {checkout.summary.couponCode} applied
                </span>

                <button
                  type="button"
                  disabled={busy || paying || couponBusy}
                  onClick={() => applyCoupon(true)}
                >
                  Remove
                </button>
              </div>
            )}

            {couponError && (
              <p
                className="checkout-coupon-error"
                role="alert"
              >
                {couponError}
              </p>
            )}

          </div>

          <div className="checkout-price-row">
            <span>Subtotal</span>
            <strong>{money(checkout.summary.subtotal)}</strong>
          </div>

          {checkout.summary.discount > 0 && (
            <div className="checkout-price-row checkout-discount">
              <span>Coupon Discount</span>
              <strong>
                -{money(checkout.summary.discount)}
              </strong>
            </div>
          )}

          <div className="checkout-price-row">
            <span>Delivery</span>

            <strong>
              {checkout.summary.shipping === 0
                ? "FREE"
                : money(checkout.summary.shipping)}
            </strong>
          </div>

          <div className="checkout-total">
            <span>Total</span>
            <strong>{money(checkout.summary.total)}</strong>
          </div>

          <p className="checkout-tax">
            Inclusive of applicable taxes.
          </p>

          <button
            className="checkout-primary checkout-pay"
            disabled={
              !selected ||
              busy ||
              paying ||
              couponBusy ||
              showForm
            }
            onClick={handlePayment}
          >
            {paying
              ? "PROCESSING..."
              : !selected
                ? "SELECT DELIVERY ADDRESS"
                : showForm
                  ? "SAVE DELIVERY ADDRESS"
                  : `PAY SECURELY — ${money(checkout.summary.total)}`}
          </button>

          <p className="checkout-secure-note">
            Secure checkout powered by Razorpay
          </p>

          {!paying && (
            <Link to="/cart">
              Return to Shopping Bag
            </Link>
          )}

        </aside>

      </div>
    </main>
  );
}