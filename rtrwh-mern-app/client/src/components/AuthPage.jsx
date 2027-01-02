/**
 * AuthPage.jsx — login / register screen shown when nobody is logged in.
 *
 * One form, two modes. Register asks for name + email + password; login
 * asks for email + password. On success the server sets an httpOnly
 * session cookie and returns the user, which we hand up to App.jsx.
 * The password is only ever sent to our own API over the connection —
 * the server stores a scrypt hash of it, never the password itself.
 */
import { useState } from "react";
import { login, register } from "../api.js";

export default function AuthPage({ onAuthenticated }) {
  const [mode, setMode] = useState("login"); // "login" | "register"
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [errors, setErrors] = useState({});
  const [loading, setLoading] = useState(false);

  const isRegister = mode === "register";

  function switchMode(nextMode) {
    setMode(nextMode);
    setErrors({});
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setLoading(true);
    setErrors({});
    try {
      const data = isRegister
        ? await register(name, email, password)
        : await login(email, password);
      onAuthenticated(data.user);
    } catch (err) {
      if (err.fieldErrors && Object.keys(err.fieldErrors).length > 0) {
        setErrors(err.fieldErrors);
      } else {
        setErrors({ auth: "Could not reach the server. Is it running?" });
      }
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="page">
      <header>
        <h1>🌧️ Rainwater Harvesting Advisory System</h1>
        <p className="muted">
          How much rainwater can your roof collect, what tank size do you
          need, and is your site suitable for a groundwater recharge pit?
          Log in to calculate and keep your own saved history.
        </p>
      </header>

      <section className="card auth-card">
        <div className="auth-toggle" role="tablist" aria-label="Login or register">
          <button
            type="button"
            className={isRegister ? "" : "active"}
            onClick={() => switchMode("login")}
          >
            Log in
          </button>
          <button
            type="button"
            className={isRegister ? "active" : ""}
            onClick={() => switchMode("register")}
          >
            Register
          </button>
        </div>

        <form onSubmit={handleSubmit}>
          {isRegister && (
            <label className="field">
              <span>Name</span>
              <input
                type="text"
                name="name"
                autoComplete="name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
              />
              {errors.name && <small className="error">{errors.name}</small>}
            </label>
          )}

          <label className="field">
            <span>Email</span>
            <input
              type="email"
              name="email"
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />
            {errors.email && <small className="error">{errors.email}</small>}
          </label>

          <label className="field">
            <span>Password</span>
            <input
              type="password"
              name="password"
              autoComplete={isRegister ? "new-password" : "current-password"}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />
            {isRegister && !errors.password && (
              <small className="muted">At least 8 characters.</small>
            )}
            {errors.password && <small className="error">{errors.password}</small>}
          </label>

          {errors.auth && <p className="error">{errors.auth}</p>}

          <button className="primary" type="submit" disabled={loading}>
            {loading
              ? "Please wait…"
              : isRegister
                ? "Create account"
                : "Log in"}
          </button>
        </form>

        <p className="muted auth-switch">
          {isRegister ? (
            <>
              Already have an account?{" "}
              <button type="button" className="link-button" onClick={() => switchMode("login")}>
                Log in
              </button>
            </>
          ) : (
            <>
              New here?{" "}
              <button type="button" className="link-button" onClick={() => switchMode("register")}>
                Create an account
              </button>
            </>
          )}
        </p>
      </section>

      <footer className="muted">
        Stack: MySQL (accounts + history) · Express (API) · React (this
        page) · Node.js (server).
      </footer>
    </main>
  );
}
