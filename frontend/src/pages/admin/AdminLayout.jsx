import { Link, NavLink, Outlet, useNavigate } from "react-router-dom";
import { getUser, logout } from "../../utils/auth";
import "./Admin.css";

export default function AdminLayout() {
  const navigate = useNavigate();
  const user = getUser();

  async function handleLogout() {
    try {
      await logout();
      navigate("/login", { replace: true });
    } catch (error) {
      window.alert(
        error.message || "Unable to logout. Please retry."
      );
    }
  }

  return (
    <div className="admin-layout">

      <aside className="admin-sidebar">

        <div className="admin-brand">
          <h1>VELORA</h1>
          <span>ADMINISTRATION</span>
        </div>

        <div className="admin-nav-label">
          MANAGEMENT
        </div>

        <nav className="admin-navigation">

          <NavLink to="/admin" end>
            <span>▦</span>
            Dashboard
          </NavLink>

          <NavLink to="/admin/products">
  <span>◇</span>
  Products
</NavLink>

<NavLink to="/admin/inventory">
  <span>▤</span>
  Inventory
</NavLink>

<NavLink to="/admin/orders">
  <span>▣</span>
  Orders
</NavLink>

          <NavLink to="/admin/customers">
  <span>◎</span>
  Customers
</NavLink>

<NavLink to="/admin/coupons">
  <span>％</span>
  Coupons
</NavLink>

<NavLink to="/admin/reviews">
  <span>☆</span>
  Reviews
</NavLink>

<NavLink to="/admin/analytics">
  <span>▥</span>
  Analytics
</NavLink>

        </nav>

        <div className="admin-sidebar-bottom">

          <Link to="/">
            ← View Store
          </Link>

          <button onClick={handleLogout}>
            Logout
          </button>

        </div>

      </aside>

      <div className="admin-main">

        <header className="admin-header">

          <div>
            <h3>Store Administration</h3>
            <p>VELORA Management Portal</p>
          </div>

          <div className="admin-profile">

            <div className="admin-avatar">
              {user?.name?.charAt(0)?.toUpperCase() || "A"}
            </div>

            <div>
              <strong>{user?.name || "Administrator"}</strong>
              <p>Administrator</p>
            </div>

          </div>

        </header>

        <section className="admin-content">
          <Outlet />
        </section>

      </div>

    </div>
  );
}