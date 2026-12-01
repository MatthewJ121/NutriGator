import { useEffect, useRef } from "react";
import "./AccountSettings.css";
import ChangePassword from "./ChangePassword";
import PremiumSettings from "./PremiumSettings";
import DeleteAccount from "./DeleteAccount";

export default function AccountSettings({ onBack, onSessionEnded }) {
  const heading = useRef(null);
  useEffect(() => { heading.current?.focus(); }, []);

  return (
    <section className="account-settings" aria-labelledby="account-settings-title">
      <button type="button" className="account-back" onClick={onBack}>← Back to food log</button>
      <h1 id="account-settings-title" ref={heading} tabIndex={-1}>Account settings</h1>
      <nav className="account-sections" aria-label="Account settings sections">
        <a href="#account-password">Password</a>
        <a href="#account-premium">Premium</a>
        <a href="#account-delete">Delete account</a>
      </nav>
      <div className="account-settings-card">
      <section id="account-password" className="account-setting" aria-labelledby="account-password-title">
        <h2 id="account-password-title">Password</h2>
        <p>Update your account password.</p>
        <ChangePassword onSessionEnded={onSessionEnded} />
      </section>
      <section id="account-premium" className="account-setting" aria-labelledby="account-premium-title">
        <h2 id="account-premium-title">Premium</h2>
        <PremiumSettings onSessionEnded={onSessionEnded} />
      </section>
      <section id="account-delete" className="account-setting" aria-labelledby="account-delete-title">
        <h2 id="account-delete-title">Delete account</h2>
        <p>Manage deletion of your account.</p>
        <DeleteAccount onSessionEnded={onSessionEnded} />
      </section>
      </div>
    </section>
  );
}
