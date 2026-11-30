import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { requestPasswordReset } from "../api/forgotPassword";
import "./ForgotPassword.css";

function ForgotPasswordDialog({ onClose }) {
  const dialog = useRef(null);
  const sending = useRef(false);
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const okay = useRef(null);

  useEffect(() => {
    const element = dialog.current;
    element.showModal();
    return () => element.close();
  }, []);
  useEffect(() => { if (sent) okay.current?.focus(); }, [sent]);

  function close() { dialog.current.close(); onClose(); }

  async function send(event) {
    event.preventDefault();
    event.stopPropagation();
    if (sending.current || !email.trim()) return;
    sending.current = true;
    setBusy(true);
    await requestPasswordReset(email.trim());
    setEmail("");
    setSent(true);
    setBusy(false);
  }

  return <dialog ref={dialog} className="forgot-password-dialog" aria-labelledby="forgot-password-title" aria-describedby="forgot-password-description" onCancel={event => {
    event.preventDefault();
    if (!busy) close();
  }}>
    <h2 id="forgot-password-title">{sent ? "Check your email" : "Forgot your password?"}</h2>
    <p id="forgot-password-description">{sent
      ? "If that email belongs to an active account, a password reset email will be sent. Check your inbox and spam folder."
      : "Enter your account email. A password reset email will be sent if an active account exists."}</p>
    {sent ? <button ref={okay} type="button" className="forgot-password-button" onClick={close}>Okay</button> : <form onSubmit={send}>
      <label htmlFor="forgot-password-email">Account email</label>
      <input id="forgot-password-email" type="email" autoComplete="email" value={email} disabled={busy} required onChange={event => setEmail(event.target.value)} />
      <div className="forgot-password-actions">
        <button type="button" className="forgot-password-button" disabled={busy} onClick={close}>Cancel</button>
        <button type="submit" className="forgot-password-button forgot-password-primary" disabled={busy || !email.trim()}>{busy ? "Sending…" : "Send"}</button>
      </div>
    </form>}
  </dialog>;
}

export default function ForgotPassword({ disabled }) {
  const [open, setOpen] = useState(false);
  const trigger = useRef(null);
  function close() { setOpen(false); trigger.current?.focus(); }
  return <>
    <button ref={trigger} type="button" className="forgot-password-link" disabled={disabled} onClick={() => setOpen(true)}>Forgot Password?</button>
    {open && createPortal(<ForgotPasswordDialog onClose={close} />, document.body)}
  </>;
}
