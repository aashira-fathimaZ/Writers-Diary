import { useState } from "react";
import type { FormEvent } from "react";

import { Link, useNavigate } from "react-router-dom";
import axios from "axios";

import {
  Feather,
  Mail,
  LockKeyhole,
  Eye,
  EyeOff,
} from "lucide-react";

import { useAuth } from "../hooks/useAuth";
import ThemeSelector from "../components/ThemeSelector";

import "../styles/auth.css";


interface AuthPageProps {
  mode: "login" | "signup";
}


function AuthPage({ mode }: AuthPageProps) {
  const isSignup = mode === "signup";

  const navigate = useNavigate();

  const { login, register } = useAuth();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");

  const [showPassword, setShowPassword] = useState(false);

  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);


  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (busy) return;

    setError("");

    if (isSignup && password !== confirmPassword) {
      setError("Your passwords do not match.");
      return;
    }

    const credentials = {
      email: email.trim(),
      password,
    };

    let registered = false;

    setBusy(true);

    try {
      if (isSignup) {
        await register(credentials);
        registered = true;
      }

      await login(credentials);

      navigate("/library", { replace: true });

    } catch (err) {
      if (registered) {
        setError("Account created. Please sign in to continue.");
      } else if (axios.isAxiosError(err)) {
        switch (err.response?.status) {
          case 401:
            setError("Incorrect email or password.");
            break;

          case 409:
            setError("This email is unavailable. Try signing in.");
            break;

          case 422:
            setError("Please check your email and password.");
            break;

          case 429:
            setError("Too many attempts. Please wait a minute.");
            break;

          case 403:
            setError("Request blocked. Check your application address.");
            break;

          default:
            setError("Unable to connect to the server.");
        }
      } else {
        setError("Something went wrong. Please try again.");
      }
    } finally {
      setBusy(false);
    }
  }


  return (
    <main className="auth-page">

      <div className="auth-illustration" aria-hidden="true" />

      <section className="auth-panel">

        <div className="auth-theme">
          <ThemeSelector />
        </div>

        <div className="auth-container">

          <div className="auth-brand">
            <Feather size={46} strokeWidth={1.4} />

            <h1>Writer's Diary</h1>

            <div className="auth-ornament">❦</div>
          </div>

          <h2>
            {isSignup ? "Begin your story" : "Welcome back"}
          </h2>

          <p className="auth-subtitle">
            {isSignup
              ? "Every universe begins with a single line."
              : "Your worlds have been waiting for you."}
          </p>

          <form onSubmit={handleSubmit} className="auth-form">

            <div className="form-group">
              <label htmlFor="email">Email</label>

              <div className="input-wrapper">
                <Mail size={18} />

                <input
                  id="email"
                  type="email"
                  placeholder="Enter your email"
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                />
              </div>
            </div>

            <div className="form-group">
              <label htmlFor="password">Password</label>

              <div className="input-wrapper">
                <LockKeyhole size={18} />

                <input
                  id="password"
                  type={showPassword ? "text" : "password"}
                  placeholder="Enter your password"
                  autoComplete={
                    isSignup ? "new-password" : "current-password"
                  }
                  value={password}
                  minLength={isSignup ? 15 : 1}
                  maxLength={128}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                />

                <button
                  type="button"
                  aria-label={
                    showPassword ? "Hide password" : "Show password"
                  }
                  onClick={() => setShowPassword(!showPassword)}
                >
                  {showPassword
                    ? <EyeOff size={18} />
                    : <Eye size={18} />}
                </button>
              </div>

              {isSignup && (
                <small>Use at least 15 characters.</small>
              )}
            </div>

            {isSignup && (
              <div className="form-group">

                <label htmlFor="confirmPassword">
                  Confirm password
                </label>

                <div className="input-wrapper">
                  <LockKeyhole size={18} />

                  <input
                    id="confirmPassword"
                    type={showPassword ? "text" : "password"}
                    placeholder="Re-enter your password"
                    autoComplete="new-password"
                    value={confirmPassword}
                    onChange={(e) =>
                      setConfirmPassword(e.target.value)
                    }
                    required
                  />
                </div>

              </div>
            )}

            {error && (
              <p className="auth-error" role="alert">
                {error}
              </p>
            )}

            <button
              type="submit"
              className="primary-button auth-submit"
              disabled={busy}
            >
              {busy
                ? "Please wait..."
                : isSignup
                ? "Create account"
                : "Sign in"}
            </button>

          </form>

          <p className="auth-switch">
            {isSignup
              ? "Already have an account?"
              : "New to Writer's Diary?"}

            {" "}

            <Link to={isSignup ? "/login" : "/signup"}>
              {isSignup ? "Sign in" : "Create account"}
            </Link>
          </p>

        </div>

      </section>
    </main>
  );
}

export default AuthPage;