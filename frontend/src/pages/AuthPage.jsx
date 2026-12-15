import { useState, useEffect, useRef } from "react";
import { Link, useNavigate } from "react-router-dom";

import loginHero from "../assets/auth-login.jpg.png";
import signupHero from "../assets/auth-signup.jpg.png";

import {
  authRequest,
  saveAuth,
  getToken,
  getUser,
  logout
} from "../utils/auth";

import {
  completePendingAction,
  clearPendingAction,
  mergeGuestShopping
} from "../utils/shop";

import "./Auth.css";

export default function AuthPage({ mode = "login" }) {
  const navigate = useNavigate();

  const isSignup = mode === "signup";
  const isReset = mode === "forgot";

  const [challenge, setChallenge] = useState(null);
  const [otp, setOtp] = useState("");
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  const authenticationInProgress = useRef(false);

  useEffect(() => {
    function redirectAuthenticatedUser() {
      if (
        isReset ||
        authenticationInProgress.current ||
        !getToken()
      ) {
        return;
      }

      navigate(
        getUser()?.role === "admin"
          ? "/admin"
          : "/account",
        { replace: true }
      );
    }

    redirectAuthenticatedUser();

    window.addEventListener(
      "authUpdated",
      redirectAuthenticatedUser
    );

    return () => {
      window.removeEventListener(
        "authUpdated",
        redirectAuthenticatedUser
      );
    };
  }, [navigate, isReset]);

  const [form, setForm] = useState({
    name: "",
    email: "",
    phone: "",
    password: "",
    confirmPassword: ""
  });

  function handleChange(e) {
    setForm(previous => ({
      ...previous,
      [e.target.name]: e.target.value
    }));

    setMessage("");
  }

  function validatePassword() {
    if (form.password.length < 8) {
      throw new Error(
        "Password must contain at least 8 characters."
      );
    }

    if (new TextEncoder().encode(form.password).length > 72) {
      throw new Error("Password is too long.");
    }

    if (
      (isSignup || isReset) &&
      form.password !== form.confirmPassword
    ) {
      throw new Error("Passwords do not match.");
    }
  }

  async function handleSubmit(e) {
    e.preventDefault();

    if (loading || authenticationInProgress.current) return;

    authenticationInProgress.current = true;

    setLoading(true);
    setMessage("");

    try {
      if (!challenge) {
        if (!isReset) {
          validatePassword();
        }

        const endpoint = isSignup
          ? "register"
          : isReset
          ? "forgot-password"
          : "login";

        const body = {
          email: form.email.trim()
        };

        if (!isSignup && !isReset) {
          body.password = form.password;
        }

        const data = await authRequest(endpoint, body);

        setChallenge(data);

        setMessage(
          isReset
            ? data.message
            : "Verification code sent. Check your email."
        );

        if (!isSignup && !isReset) {
          setForm(previous => ({
            ...previous,
            password: ""
          }));
        }

      } else {
        if (!/^\d{6}$/.test(otp)) {
          throw new Error("Enter a valid 6-digit OTP.");
        }

        const body = {
          challengeId: challenge.challengeId,
          pendingToken: challenge.pendingToken,
          purpose: challenge.purpose,
          otp
        };

        if (isSignup || isReset) {
          validatePassword();
          body.password = form.password;
        }

        if (isSignup) {
          body.name = form.name.trim();
          body.phone = "+91" + form.phone;
        }

        const data = await authRequest(
          isReset ? "reset-password" : "verify-otp",
          body
        );

        if (isReset) {
          await logout();

          navigate("/login", {
            replace: true
          });

          return;
        }

        let destination = "/account";
        let shoppingError = "";

        const requestedDestination =
          sessionStorage.getItem("veloraAfterLogin");

        saveAuth(data);

        try {
          if (data.user?.role === "customer") {
            const merged = await mergeGuestShopping();

            if (merged?.skipped?.length) {
              shoppingError =
                "Some guest items could not be merged. " +
                "They remain saved in your guest bag or wishlist.";

              destination = "/cart";
            } else {
              const pendingDestination =
                await completePendingAction();

              destination =
                requestedDestination === "/checkout"
                  ? "/checkout"
                  : pendingDestination || "/account";
            }
          } else {
            destination = "/admin";
          }

        } catch (error) {
          shoppingError =
            "Guest shopping data could not be merged. " +
            "Your guest items have not been intentionally cleared. " +
            error.message;

          destination = "/account";
        }

        sessionStorage.removeItem("veloraAfterLogin");

        if (shoppingError) {
          window.alert(shoppingError);
        }

        navigate(destination, {
          replace: true
        });
      }

    } catch (error) {
      setMessage(error.message);
    } finally {
      authenticationInProgress.current = false;
      setLoading(false);
    }
  }

  async function resendOTP() {
    if (loading || !challenge) return;

    setLoading(true);
    setMessage("");

    try {
      const data = await authRequest("resend-otp", {
        challengeId: challenge.challengeId,
        pendingToken: challenge.pendingToken,
        purpose: challenge.purpose
      });

      setChallenge(previous => ({
        ...previous,
        ...data
      }));

      setOtp("");
      setMessage("A new OTP has been sent.");

    } catch (error) {
      setMessage(error.message);
    } finally {
      setLoading(false);
    }
  }

  function restartVerification() {
    setChallenge(null);
    setOtp("");
    setMessage("");
  }

  const heading = challenge
    ? "Verify Your Email"
    : isSignup
    ? "Create Account"
    : isReset
    ? "Reset Password"
    : "Welcome Back";

  const passwordRequired =
    (!challenge && !isReset) ||
    (challenge && isReset);

  return (
    <main className="auth-page">

      <div className="auth-visual">
        <img
          src={isSignup ? signupHero : loginHero}
          alt="VELORA Fashion"
        />

        <div className="auth-overlay">
          <span>
            {isSignup
              ? "JOIN THE WORLD OF VELORA"
              : "THE VELORA EXPERIENCE"}
          </span>

          <h2>
            {isSignup
              ? "Make Style Your Signature."
              : "Elegance Begins Here."}
          </h2>

          <p>
            Discover fashion that feels uniquely yours.
          </p>
        </div>
      </div>

      <div className="auth-content">
        <div className="auth-card">

          <Link to="/" className="auth-brand">
            VELORA
          </Link>

          <span className="auth-eyebrow">
            YOUR PERSONAL STYLE DESTINATION
          </span>

          <h1>{heading}</h1>

          <p className="auth-subtitle">
            {challenge
              ? `Enter the verification code sent to ${form.email}`
              : isSignup
              ? "Your journey towards timeless fashion starts here."
              : isReset
              ? "Enter your registered email address."
              : "Sign in to continue your shopping experience."}
          </p>

          <form
            className="auth-form"
            onSubmit={handleSubmit}
          >

            {!challenge && isSignup && (
              <>
                <label htmlFor="name">Full Name</label>

                <input
                  id="name"
                  name="name"
                  value={form.name}
                  onChange={handleChange}
                  placeholder="Enter your full name"
                  autoComplete="name"
                  minLength={2}
                  maxLength={100}
                  required
                />
              </>
            )}

            {!challenge && (
              <>
                <label htmlFor="email">
                  Email Address
                </label>

                <input
                  id="email"
                  name="email"
                  type="email"
                  value={form.email}
                  onChange={handleChange}
                  placeholder="Enter your email"
                  autoComplete="email"
                  required
                />
              </>
            )}

            {!challenge && isSignup && (
              <>
                <label htmlFor="phone">
                  Mobile Number
                </label>

                <div className="auth-phone">
                  <span>+91</span>

                  <input
                    id="phone"
                    name="phone"
                    type="tel"
                    value={form.phone}
                    onChange={handleChange}
                    placeholder="Enter mobile number"
                    pattern="[6-9][0-9]{9}"
                    maxLength={10}
                    autoComplete="tel-national"
                    required
                  />
                </div>
              </>
            )}

            {challenge && (
              <>
                <label htmlFor="otp">
                  Verification Code
                </label>

                <input
                  id="otp"
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  value={otp}
                  onChange={e =>
                    setOtp(
                      e.target.value
                        .replace(/\D/g, "")
                        .slice(0, 6)
                    )
                  }
                  placeholder="Enter 6-digit OTP"
                  pattern="[0-9]{6}"
                  maxLength={6}
                  className="auth-code"
                  required
                />
              </>
            )}

            {passwordRequired && (
              <>
                <label htmlFor="password">
                  {isReset ? "New Password" : "Password"}
                </label>

                <div className="auth-password">
                  <input
                    id="password"
                    name="password"
                    type={showPassword ? "text" : "password"}
                    value={form.password}
                    onChange={handleChange}
                    placeholder="Minimum 8 characters"
                    autoComplete={
                      isSignup || isReset
                        ? "new-password"
                        : "current-password"
                    }
                    minLength={8}
                    required
                  />

                  <button
                    type="button"
                    onClick={() =>
                      setShowPassword(!showPassword)
                    }
                  >
                    {showPassword ? "Hide" : "Show"}
                  </button>
                </div>

                {(isSignup || isReset) && (
                  <>
                    <label htmlFor="confirmPassword">
                      Confirm Password
                    </label>

                    <input
                      id="confirmPassword"
                      name="confirmPassword"
                      type={showPassword ? "text" : "password"}
                      value={form.confirmPassword}
                      onChange={handleChange}
                      placeholder="Confirm your password"
                      autoComplete="new-password"
                      required
                    />
                  </>
                )}
              </>
            )}

            {!challenge && !isSignup && !isReset && (
              <Link
                to="/forgot-password"
                className="auth-forgot"
              >
                Forgot Password?
              </Link>
            )}

            {!challenge && isSignup && (
              <p className="auth-verification-note">
                Your account will be verified using email OTP.
              </p>
            )}

            <button
              type="submit"
              className="auth-primary"
              disabled={loading}
            >
              {loading
                ? "PLEASE WAIT..."
                : challenge
                ? isReset
                  ? "RESET PASSWORD"
                  : "VERIFY & CONTINUE"
                : isSignup
                ? "CREATE ACCOUNT"
                : isReset
                ? "SEND RESET CODE"
                : "SIGN IN"}
            </button>

            {challenge && (
              <div className="auth-otp-actions">
                <button
                  type="button"
                  onClick={resendOTP}
                  disabled={loading}
                >
                  Resend OTP
                </button>

                <button
                  type="button"
                  onClick={restartVerification}
                  disabled={loading}
                >
                  Start Again
                </button>
              </div>
            )}

          </form>

          {message && (
            <p className="auth-message" role="status">
              {message}
            </p>
          )}

          <p className="auth-switch">
            {isSignup || isReset ? (
              <>
                Already have an account?{" "}
                <Link to="/login">Sign In</Link>
              </>
            ) : (
              <>
                New to VELORA?{" "}
                <Link to="/signup">
                  Create an Account
                </Link>
              </>
            )}
          </p>

          <Link to="/products" className="auth-back">
            ← Continue Shopping
          </Link>

        </div>
      </div>
    </main>
  );
}