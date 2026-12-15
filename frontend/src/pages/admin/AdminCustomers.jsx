import { useEffect, useState } from "react";
import { apiRequest } from "../../utils/apiClient";
import "./AdminManagement.css";
import "./AdminCustomers.css";

async function customerRequest(
  endpoint = "",
  method = "GET",
  body
) {
  return apiRequest(
    `/admin/customers${endpoint}`,
    method,
    body
  );
}

function formatDate(value) {
  if (!value) return "—";

  return new Date(value).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric"
  });
}

export default function AdminCustomers() {
  const [customers, setCustomers] = useState([]);
  const [summary, setSummary] = useState({});
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("all");
  const [verification, setVerification] = useState("all");

  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  async function loadCustomers() {
    setLoading(true);
    setError("");

    try {
      const data = await customerRequest();

      setCustomers(data.customers);
      setSummary(data.summary);
    } catch (error) {
      setError(error.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadCustomers();
  }, []);

  async function changeStatus(customer) {
    const nextStatus = customer.isActive === false;

    const confirmed = window.confirm(
      `${nextStatus ? "Unblock" : "Block"} ${customer.name}?`
    );

    if (!confirmed) return;

    setBusy(true);
    setError("");
    setMessage("");

    try {
      const data = await customerRequest(
        `/${customer._id}/status`,
        "PATCH",
        { isActive: nextStatus }
      );

      setMessage(data.message);
      await loadCustomers();

    } catch (error) {
      setError(error.message);
    } finally {
      setBusy(false);
    }
  }

  const filteredCustomers = customers.filter((customer) => {
    const query = search.trim().toLowerCase();

    const matchesSearch = [
      customer.name,
      customer.email,
      customer.phone
    ].some((value) =>
      String(value || "").toLowerCase().includes(query)
    );

    const active = customer.isActive !== false;
    const verified = customer.isEmailVerified === true;

    const matchesStatus =
      status === "all" ||
      (status === "active" && active) ||
      (status === "blocked" && !active);

    const matchesVerification =
      verification === "all" ||
      (verification === "verified" && verified) ||
      (verification === "unverified" && !verified);

    return (
      matchesSearch &&
      matchesStatus &&
      matchesVerification
    );
  });

  const stats = [
    ["Total Customers", summary.totalCustomers],
    ["Verified", summary.verifiedCustomers],
    ["Unverified", summary.unverifiedCustomers],
    ["Active Accounts", summary.activeCustomers],
    ["Blocked Accounts", summary.blockedCustomers]
  ];

  return (
    <div className="vc-customers">

      <div className="vc-heading">
        <div>
          <span className="vc-eyebrow">
            CUSTOMER MANAGEMENT
          </span>

          <h1>Customers</h1>

          <p>
            Monitor and manage registered VELORA customers.
          </p>
        </div>

        <button
          className="vc-primary"
          onClick={loadCustomers}
          disabled={loading || busy}
        >
          Refresh Customers
        </button>
      </div>

      <div className="vc-stats">
        {stats.map(([label, value]) => (
          <div className="vc-card" key={label}>
            <p>{label}</p>
            <h2>{value ?? "—"}</h2>
          </div>
        ))}
      </div>

      {error && (
        <div className="vc-error">{error}</div>
      )}

      {message && (
        <div className="vc-success">{message}</div>
      )}

      <div className="vc-panel">

        <div className="vc-filters">
          <input
            type="search"
            placeholder="Search name, email or phone..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />

          <select
            value={status}
            onChange={(e) => setStatus(e.target.value)}
          >
            <option value="all">All Statuses</option>
            <option value="active">Active</option>
            <option value="blocked">Blocked</option>
          </select>

          <select
            value={verification}
            onChange={(e) => setVerification(e.target.value)}
          >
            <option value="all">All Verification</option>
            <option value="verified">Verified</option>
            <option value="unverified">Unverified</option>
          </select>
        </div>

        {loading ? (
          <p className="vc-empty">Loading customers...</p>
        ) : error ? (
          <p className="vc-empty">
            Refresh to load current customer information.
          </p>
        ) : (
          <>
            <p className="vc-count">
              Showing {filteredCustomers.length} customers
            </p>

            <div className="vc-table-wrapper">
              <table className="vc-table">
                <thead>
                  <tr>
                    <th>Customer</th>
                    <th>Phone</th>
                    <th>Provider</th>
                    <th>Verification</th>
                    <th>Joined</th>
                    <th>Last Login</th>
                    <th>Status</th>
                    <th>Action</th>
                  </tr>
                </thead>

                <tbody>
                  {filteredCustomers.map((customer) => (
                    <tr key={customer._id}>

                      <td>
                        <div className="vc-person">
                          <div className="vc-avatar">
                            {customer.name?.[0]?.toUpperCase() || "C"}
                          </div>

                          <div>
                            <strong>{customer.name}</strong>
                            <small>{customer.email}</small>
                          </div>
                        </div>
                      </td>

                      <td>{customer.phone || "—"}</td>

                      <td>
                        {customer.authProvider || "Unknown"}
                      </td>

                      <td>
                        <span className={
                          customer.isEmailVerified
                            ? "vc-badge vc-green"
                            : "vc-badge vc-yellow"
                        }>
                          {customer.isEmailVerified
                            ? "Verified"
                            : "Unverified"}
                        </span>
                      </td>

                      <td>{formatDate(customer.createdAt)}</td>

                      <td>{formatDate(customer.lastLogin)}</td>

                      <td>
                        <span className={
                          customer.isActive === false
                            ? "vc-badge vc-red"
                            : "vc-badge vc-green"
                        }>
                          {customer.isActive === false
                            ? "Blocked"
                            : "Active"}
                        </span>
                      </td>

                      <td>
                        <button
                          className={
                            customer.isActive === false
                              ? "vc-unblock"
                              : "vc-block"
                          }
                          disabled={busy}
                          onClick={() => changeStatus(customer)}
                        >
                          {customer.isActive === false
                            ? "Unblock"
                            : "Block"}
                        </button>
                      </td>

                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {filteredCustomers.length === 0 && (
              <p className="vc-empty">
                No customers found.
              </p>
            )}
          </>
        )}
      </div>
    </div>
  );
}