import { useEffect, useRef, useState } from "react";
import { validateResetToken, resetPassword } from "../api/password";
import { passwordWarnings } from "../utils/password";
import logo from "../assets/nutrigator-logo.png";
import "./ResetPassword.css";

function Confirmation({ onOkay }) {
  const dialog = useRef(null);
  useEffect(() => {
    const element = dialog.current;
    element.showModal();
    return () => element.close();
  }, []);
  return <dialog className="reset-dialog" ref={dialog} aria-labelledby="reset-title" aria-describedby="reset-message" onCancel={event => { event.preventDefault(); onOkay(); }}>
    <h2 id="reset-title">Password updated</h2>
    <p id="reset-message">Your password has been changed. You can now log in with your new password.</p>
    <button type="button" className="form-button" onClick={onOkay}>Okay</button>
  </dialog>;
}

export default function ResetPassword() {
  const [params] = useState(() => new URLSearchParams(window.location.search));
  const token = params.get("token");
  const invalid = params.has("error") || params.getAll("token").length !== 1;
  const [validated, setValidated] = useState(false);
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState("");
  const inFlight = useRef(false);
  const warnings = passwordWarnings(password);
  const matches = password === confirmation;
  const loginUrl = new URL(import.meta.env.BASE_URL, window.location.origin).href;
  const goToLogin = () => window.location.replace(loginUrl);

  useEffect(() => {
    if (!token || invalid) { window.location.replace(loginUrl); return; }
    const controller = new AbortController();
    validateResetToken(token, controller.signal)
      .then(() => { if (!controller.signal.aborted) setValidated(true); })
      .catch(() => { if (!controller.signal.aborted) window.location.replace(loginUrl); });
    return () => controller.abort();
  }, [token, invalid, loginUrl]);

  async function save(event) {
    event.preventDefault();
    if (warnings.length || !matches || inFlight.current || saved) return;
    inFlight.current = true;
    setSaving(true); setError("");
    try {
      await resetPassword(token, password);
      setPassword(""); setConfirmation("");
      const clean = new URL(window.location.href);
      clean.searchParams.delete("token");
      window.history.replaceState(null, "", clean.pathname + clean.search);
      setSaved(true);
    } catch (failure) {
      const invalidToken = [401,403,404,410].includes(failure.status)
        || (failure.status === 400 && /token/i.test(failure.message));
      if (invalidToken) goToLogin();
      else setError(failure.message);
    } finally { inFlight.current = false; setSaving(false); }
  }

  if (!validated) return null;
  return <div className="login-page">
    <div className="login-container">
      <div className="branding"><img src={logo} alt="NutriGator Logo" className="nutrigator-logo" /><h1>NutriGator</h1></div>
      <form className="login-card reset-password" onSubmit={save}>
        <h2>Reset Password</h2>
        <label htmlFor="new-password">New password</label>
        <input id="new-password" type="password" autoComplete="new-password" value={password} disabled={saving || saved} onChange={event => setPassword(event.target.value)} aria-describedby="password-requirements" className={warnings.length === 0 ? "password-valid" : ""} required />
        <div id="password-requirements" aria-live="polite">{warnings.map(warning => <p className="password-warning" key={warning}>{warning}</p>)}</div>
        <label htmlFor="confirm-password">Confirm new password</label>
        <input id="confirm-password" type="password" autoComplete="new-password" value={confirmation} disabled={saving || saved} onChange={event => setConfirmation(event.target.value)} className={password && matches && warnings.length === 0 ? "password-valid" : ""} aria-describedby="password-match" required />
        <div id="password-match" aria-live="polite">{!matches && <p className="password-warning">Passwords do not match.</p>}</div>
        {error && <p className="password-warning" role="alert">{error}</p>}
        <button className="form-button" type="submit" disabled={saving || saved || warnings.length > 0 || !matches}>{saving ? "Saving…" : "Save"}</button>
      </form>
    </div>
    {saved && <Confirmation onOkay={goToLogin} />}
  </div>;
}
