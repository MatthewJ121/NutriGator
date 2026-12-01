import { useCallback, useState } from "react";
import "../App.css";
import logo from "../assets/nutrigator-logo.png";
import GoalsDashboard from "./GoalsDashboard";
import FoodLog from "./FoodLog";
import { addUpMeals } from "../utils/nutrition";
import SignUp from "./SignUp";
import ForgotPassword from "./ForgotPassword";
import ResetPassword from "./ResetPassword";
import AccountSettings from "./AccountSettings";
import RecommendationChat from "./RecommendationChat";
import { loginUser, logoutUser } from "../api/auth";
import { getLocalUserId } from "../utils/userId";


function Login({ onLogin, onCreateAccount }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const handleLogin = async (event) => {
    event.preventDefault();
    setError("");

    if (!email.trim() || !password) {
      setError("Please enter your email and password.");
      return;
    }

    setLoading(true);

    try {
      const data = await loginUser(email.trim(), password);
      const account = data.user;

      if (!account?.id) {
        throw new Error("Login worked, but no user was returned.");
      }

      onLogin({
        email: account.email || email.trim(),
        name: account.name,
        userId: await getLocalUserId(account.id),
        token: data.token,
        isDemo: false,
      });
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to log in."
      );
      setLoading(false);
    }
  };

  return (
    <div className="login-page">
      <div className="login-container">
        <div className="branding">
          <img
            src={logo}
            alt="NutriGator Logo"
            className="nutrigator-logo"
          />
          <h1>NutriGator</h1>
        </div>

        <form
          className="login-card"
          onSubmit={handleLogin}
        >
          <h2>Login</h2>

          <label htmlFor="email">Email</label>
          <input
            id="email"
            type="email"
            placeholder="you@clinic.com"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            autoComplete="email"
            required
          />

          <label htmlFor="password">Password</label>
          <input
            id="password"
            type="password"
            placeholder="••••••••"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            autoComplete="current-password"
            required
          />

          <ForgotPassword disabled={loading} />

          {error && (
            <p
              role="alert"
              style={{ color: "#b42318" }}
            >
              {error}
            </p>
          )}

          <button
            type="submit"
            className="form-button"
            disabled={loading}
          >
            {loading ? "Logging In..." : "Log In"}
          </button>

          <button
            type="button"
            className="form-button"
            onClick={onCreateAccount}
            disabled={loading}
          >
            Create Account
          </button>

        </form>
      </div>
    </div>
  );
}

function Home({ user, onLogout, onSessionEnded }) {
  const [showSettings, setShowSettings] = useState(false);

  return (
    <div className="nutrigator-shell">
      <header className="nutrigator-header">
        <button
          type="button"
          className="nutrigator-account"
          aria-label="Account settings"
          aria-pressed={showSettings}
          onClick={() => setShowSettings(true)}
          title={user.email}
        >
          <svg
            viewBox="0 0 24 24"
            aria-hidden="true"
          >
            <path
              d="M12 12a4.5 4.5 0 1 0-4.5-4.5A4.5 4.5 0 0 0 12 12Zm0 2c-4.8 0-8 2.4-8 5v1h16v-1c0-2.6-3.2-5-8-5Z"
              fill="currentColor"
            />
          </svg>
          <span>{user.name || "account"}</span>
        </button>

        <img
          src={logo}
          alt="NutriGator"
          className="nutrigator-header-logo"
        />

        <button
          type="button"
          className="nutrigator-logout"
          onClick={onLogout}
        >
          Logout
        </button>
      </header>

      <main className="nutrigator-content">
        {showSettings && <AccountSettings onBack={() => setShowSettings(false)} onSessionEnded={onSessionEnded} />}
        {!showSettings && (
          <RecommendationChat
            userId={user.userId}
            onUnauthorized={onSessionEnded}
          />
        )}
        <div hidden={showSettings}>
        <FoodLog
          userId={user.userId}
          isDemo={user.isDemo}
          renderSummary={(meals, selectedDate) => (
            <GoalsDashboard
              key={selectedDate}
              selectedDate={selectedDate}
              onUnauthorized={onLogout}
              userId={user.userId}
              isDemo={user.isDemo}
              totals={addUpMeals(meals)}
            />
          )}
          onUnauthorized={onLogout}
        />
        </div>
      </main>

      <nav
        className="nutrigator-bottom-nav"
        aria-label="Main navigation"
      >
        <button type="button" className="account-log-link" onClick={() => setShowSettings(false)}>log</button>
      </nav>
    </div>
  );
}

function MainApp() {
  const [user, setUser] = useState(null);
  const [screen, setScreen] = useState("login");

  const handleSessionEnded = useCallback(() => {
    setUser(null);
    setScreen("login");
  }, []);

  const handleLogout = async () => {
    setUser(null);
    setScreen("login");

    try {
      await logoutUser();
    } catch (error) {
      alert(
        error instanceof Error
          ? `You were logged out locally, but server logout may have failed: ${error.message}`
          : "You were logged out locally, but server logout may have failed."
      );
    }
  };

  if (user) {
    return (
      <Home
        user={user}
        onLogout={handleLogout}
        onSessionEnded={handleSessionEnded}
      />
    );
  }

  if (screen === "signup") {
    return <SignUp onBackToLogin={() => setScreen("login")} />;
  }

  return (
    <Login
      onLogin={setUser}
      onCreateAccount={() => setScreen("signup")}
    />
  );
}

export default function NutriGatorApp() {
  const params = new URLSearchParams(window.location.search);
  const reset = window.location.pathname.replace(/\/$/, "").endsWith("/reset-password")
    || params.get("screen") === "reset-password";
  return reset ? <ResetPassword /> : <MainApp />;
}
