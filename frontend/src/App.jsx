import {
  BrowserRouter,
  Routes,
  Route,
  Navigate,
  Outlet
} from "react-router-dom";
import AdminOrders from "./pages/admin/AdminOrders";
import AdminAnalytics from "./pages/admin/AdminAnalytics";
import AdminCoupons from "./pages/admin/AdminCoupons";
import AdminReviews from "./pages/admin/AdminReviews";
import AdminOrderDetails from "./pages/admin/AdminOrderDetails";
import AdminProducts from "./pages/admin/AdminProducts";
import AdminProductForm from "./pages/admin/AdminProductForm";
import AdminInventory from "./pages/admin/AdminInventory";
import { useEffect, useState } from "react";

import Home from "./pages/Home";
import Products from "./pages/Products";
import ProductDetails from "./pages/ProductDetails";
import Wishlist from "./pages/Wishlist";
import Cart from "./pages/Cart";
import Login from "./pages/Login";
import Signup from "./pages/Signup";
import AuthPage from "./pages/AuthPage";
import Account from "./pages/Account";

import Navbar from "./components/Navbar";
import Footer from "./components/Footer";

import AdminRoute from "./components/AdminRoute";
import AdminLayout from "./pages/admin/AdminLayout";
import AdminDashboard from "./pages/admin/AdminDashboard";
import AdminCustomers from "./pages/admin/AdminCustomers";
import Checkout from "./pages/Checkout";
import OrderConfirmation from "./pages/OrderConfirmation";
import { getToken } from "./utils/auth";

import "./App.css";
import MyOrders from "./pages/MyOrders";
import OrderDetails from "./pages/OrderDetails";
// Customer website layout
function StoreLayout() {
  return (
    <>
      <Navbar />
      <Outlet />
      <Footer />
    </>
  );
}

function App() {
  const [isLoggedIn, setIsLoggedIn] = useState(
    Boolean(getToken())
  );

  useEffect(() => {
    function refreshAuth() {
      setIsLoggedIn(Boolean(getToken()));
    }

    refreshAuth();

    window.addEventListener("authUpdated", refreshAuth);
    window.addEventListener("storage", refreshAuth);

    return () => {
      window.removeEventListener("authUpdated", refreshAuth);
      window.removeEventListener("storage", refreshAuth);
    };
  }, []);

  return (
    <BrowserRouter>
      <Routes>

        {/* Customer Website */}

        <Route element={<StoreLayout />}>

          <Route path="/" element={<Home />} />

          <Route
            path="/products"
            element={<Products />}
          />

          <Route
            path="/new-arrivals"
            element={<Products mode="new" />}
          />

          <Route
            path="/clothing"
            element={<Products mode="clothing" />}
          />

          <Route
            path="/collections"
            element={<Products mode="collections" />}
          />

          <Route
            path="/products/:id"
            element={<ProductDetails />}
          />

          <Route
            path="/wishlist"
            element={<Wishlist />}
          />

          <Route
            path="/cart"
            element={<Cart />}
          />

<Route
  path="/checkout"
  element={
    isLoggedIn
      ? <Checkout />
      : <Navigate to="/login" replace />
  }
/>

<Route
  path="/order-confirmation/:id"
  element={
    isLoggedIn
      ? <OrderConfirmation />
      : <Navigate to="/login" replace />
  }
/>

          <Route
            path="/login"
            element={<Login />}
          />

          <Route
            path="/signup"
            element={<Signup />}
          />

          <Route
            path="/forgot-password"
            element={<AuthPage mode="forgot" />}
          />

          <Route
            path="/account"
            element={
              isLoggedIn
                ? <Account />
                : <Navigate to="/login" replace />
            }
          />
       

<Route
  path="/orders"
  element={
    isLoggedIn
      ? <MyOrders />
      : <Navigate to="/login" replace />
  }
/>

<Route
  path="/orders/:id"
  element={
    isLoggedIn
      ? <OrderDetails />
      : <Navigate to="/login" replace />
  }
/>

</Route>

{/* Protected Admin Website */}

<Route
  path="/admin"
  element={
    <AdminRoute>
      <AdminLayout />
    </AdminRoute>
  }
>
  <Route
    index
    element={<AdminDashboard />}
  />

  <Route
    path="products"
    element={<AdminProducts />}
  />

  <Route
    path="products/new"
    element={<AdminProductForm key="new" />}
  />

  <Route
    path="products/:id/edit"
    element={<AdminProductForm key="edit" />}
  />

  <Route
    path="inventory"
    element={<AdminInventory />}
  />

<Route
  path="customers"
  element={<AdminCustomers />}
/>

<Route
  path="orders"
  element={<AdminOrders />}
/>

<Route
  path="orders/:id"
  element={<AdminOrderDetails />}
/>

<Route
  path="analytics"
  element={<AdminAnalytics />}
/>

<Route
  path="coupons"
  element={<AdminCoupons />}
/>

<Route
  path="reviews"
  element={<AdminReviews />}
/>

</Route>

      </Routes>
    </BrowserRouter>
  );
}

export default App;