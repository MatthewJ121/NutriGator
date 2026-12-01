import { useState } from "react";
import "./AccountActions.css";
import { UnauthorizedError } from "../api/meals";
import { deleteAccount } from "../api/profile";

export default function DeleteAccount({ onSessionEnded }) {
  const [open, setOpen] = useState(false);
  const [password, setPassword] = useState("");
  const [wrongPassword, setWrongPassword] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState("");

  const showDelete = password.length >= 7 && !wrongPassword;

  function closeModal() {
    setOpen(false);
    setPassword("");
    setWrongPassword(false);
    setError("");
  }

  function handlePasswordChange(event) {
    setPassword(event.target.value);
    setWrongPassword(false);
    setError("");
  }

  async function handleDelete() {
    setDeleting(true);
    setError("");

    try {
      await deleteAccount(password);
      onSessionEnded();
      return;
    } catch (err) {
      if (err instanceof UnauthorizedError) {
        onSessionEnded();
        return;
      }
      if (err.status === 403) {
        setWrongPassword(true);
        setError("Incorrect password. Please re-enter it.");
      } else {
        setError(err.message);
      }
    }

    setDeleting(false);
  }

  return (
    <>
      <button
        type="button"
        className="account-action account-danger"
        onClick={() => setOpen(true)}
      >
        Delete account
      </button>

      {open && (
        <div className="account-modal-backdrop">
          <div
            className="account-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="delete-modal-title"
          >
            <h3 id="delete-modal-title">Delete your account?</h3>
            <p className="account-warning">
              This will permanently delete your account. This cannot be undone.
            </p>
            <p>Enter your password to continue.</p>

            <div className="account-field">
              <label htmlFor="delete-password">Password</label>
              <input
                id="delete-password"
                type="password"
                autoComplete="current-password"
                value={password}
                onChange={handlePasswordChange}
                disabled={deleting}
                autoFocus
              />
            </div>

            {error && (
              <p className="account-error" role="alert">{error}</p>
            )}

            <div className="account-buttons">
              {showDelete && (
                <button
                  type="button"
                  className="account-action account-danger"
                  onClick={handleDelete}
                  disabled={deleting}
                >
                  {deleting ? "Deleting..." : "Delete"}
                </button>
              )}
              <button
                type="button"
                className="account-action"
                onClick={closeModal}
                disabled={deleting}
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
