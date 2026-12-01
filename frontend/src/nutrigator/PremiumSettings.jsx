import { useEffect, useState } from "react";
import "./AccountActions.css";
import { UnauthorizedError } from "../api/meals";
import { getPremium, updatePremium } from "../api/profile";

export default function PremiumSettings({ onSessionEnded }) {
  const [premium, setPremium] = useState(null);
  const [loadError, setLoadError] = useState("");
  const [confirming, setConfirming] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  useEffect(() => {
    getPremium()
      .then(setPremium)
      .catch((err) => {
        if (err instanceof UnauthorizedError) {
          onSessionEnded();
        } else {
          setLoadError("Premium status could not be loaded. Please try again later.");
        }
      });
  }, [onSessionEnded]);

  function openConfirm() {
    setError("");
    setSuccess("");
    setConfirming(true);
  }

  async function handleConfirm() {
    setSaving(true);

    try {
      await updatePremium(!premium);
      setSuccess(
        premium
          ? "Your Premium subscription was cancelled."
          : "You are now subscribed to Premium."
      );
      setPremium(!premium);
    } catch (err) {
      if (err instanceof UnauthorizedError) {
        onSessionEnded();
        return;
      }
      setError("The request failed. Please try again.");
    }

    setSaving(false);
    setConfirming(false);
  }

  return (
    <>
      <p>
        Premium is a mock subscription that gives you access to AI food
        recommendations and the AI chat.
      </p>

      {loadError && (
        <p className="account-error" role="alert">{loadError}</p>
      )}

      {premium === null && !loadError && (
        <p className="account-unavailable">Loading your plan...</p>
      )}

      {premium !== null && (
        <>
          <p>{premium ? "You are subscribed to Premium." : "You are on the free plan."}</p>

          {success && (
            <p className="account-success" role="status">{success}</p>
          )}

          {error && (
            <p className="account-error" role="alert">{error}</p>
          )}

          <button
            type="button"
            className={premium ? "account-action" : "account-action account-primary"}
            onClick={openConfirm}
          >
            {premium ? "Unsubscribe" : "Subscribe"}
          </button>
        </>
      )}

      {confirming && (
        <div className="account-modal-backdrop">
          <div
            className="account-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="premium-modal-title"
          >
            <h3 id="premium-modal-title">
              {premium ? "Cancel Premium?" : "Subscribe to Premium?"}
            </h3>
            <p>
              {premium
                ? "You will lose access to AI recommendations and the AI chat."
                : "This is a mock subscription, so you will not be charged. You will get access to AI recommendations and the AI chat."}
            </p>
            <div className="account-buttons">
              <button
                type="button"
                className="account-action account-primary"
                onClick={handleConfirm}
                disabled={saving}
              >
                {saving ? "Saving..." : "Confirm"}
              </button>
              <button
                type="button"
                className="account-action"
                onClick={() => setConfirming(false)}
                disabled={saving}
                autoFocus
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
