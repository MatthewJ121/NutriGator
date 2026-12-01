import { useState } from "react";
import "./AccountActions.css";
import { UnauthorizedError } from "../api/meals";
import { updatePassword } from "../api/profile";
import { passwordWarnings } from "../utils/password";

export default function ChangePassword({ onSessionEnded }) {
  const [open, setOpen] = useState(false);
  const [current, setCurrent] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const warnings = passwordWarnings(newPassword);
  const matches = newPassword === confirmation;
  const canSave = current.length > 0 && warnings.length === 0 && matches && !saving;

  function openForm() {
    setSuccess("");
    setOpen(true);
  }

  function closeForm() {
    setOpen(false);
    setCurrent("");
    setNewPassword("");
    setConfirmation("");
    setError("");
  }

  async function handleSave(event) {
    event.preventDefault();
    if (!canSave) return;

    setSaving(true);
    setError("");

    try {
      await updatePassword(current, newPassword);
      closeForm();
      setSuccess("Your password was updated.");
    } catch (err) {
      if (err instanceof UnauthorizedError) {
        onSessionEnded();
        return;
      }
      setError(err.status === 403 ? "Your current password is incorrect." : err.message);
    }

    setSaving(false);
  }

  if (!open) {
    return (
      <>
        {success && (
          <p className="account-success" role="status">{success}</p>
        )}
        <button type="button" className="account-action" onClick={openForm}>
          Change password
        </button>
      </>
    );
  }

  return (
    <form onSubmit={handleSave} noValidate>
      <div className="account-field">
        <label htmlFor="change-current-password">Current password</label>
        <input
          id="change-current-password"
          type="password"
          autoComplete="current-password"
          value={current}
          onChange={(event) => setCurrent(event.target.value)}
          disabled={saving}
        />
      </div>

      <div className="account-field">
        <label htmlFor="change-new-password">New password</label>
        <input
          id="change-new-password"
          type="password"
          autoComplete="new-password"
          value={newPassword}
          onChange={(event) => setNewPassword(event.target.value)}
          disabled={saving}
          aria-describedby="change-password-requirements"
          className={warnings.length === 0 ? "password-valid" : ""}
        />
        <div id="change-password-requirements" aria-live="polite">
          {warnings.map((warning) => (
            <p className="account-error" key={warning}>{warning}</p>
          ))}
        </div>
      </div>

      <div className="account-field">
        <label htmlFor="change-confirm-password">Confirm new password</label>
        <input
          id="change-confirm-password"
          type="password"
          autoComplete="new-password"
          value={confirmation}
          onChange={(event) => setConfirmation(event.target.value)}
          disabled={saving}
          className={confirmation && matches && warnings.length === 0 ? "password-valid" : ""}
        />
        {confirmation && !matches && (
          <p className="account-error">Passwords do not match.</p>
        )}
      </div>

      {error && (
        <p className="account-error" role="alert">{error}</p>
      )}

      <div className="account-buttons">
        <button type="submit" className="account-action account-primary" disabled={!canSave}>
          {saving ? "Saving..." : "Save"}
        </button>
        <button type="button" className="account-action" onClick={closeForm} disabled={saving}>
          Cancel
        </button>
      </div>
    </form>
  );
}
