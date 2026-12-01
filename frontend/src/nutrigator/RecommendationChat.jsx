import { useEffect, useRef, useState } from "react";
import "./RecommendationChat.css";
import { UnauthorizedError } from "../api/meals";
import { getRecommendation, hasMealHistory, sendChatMessage } from "../api/recommendations";
import { getPremium } from "../api/profile";

const MAX_HISTORY = 40;

function loadChat(key) {
  try {
    return JSON.parse(localStorage.getItem(key)) || [];
  } catch {
    return [];
  }
}

function saveChat(key, messages) {
  try {
    localStorage.setItem(key, JSON.stringify(messages));
    return true;
  } catch {
    return false;
  }
}

export default function RecommendationChat({ userId, onUnauthorized }) {
  const storageKey = `nutrigator-chat-${userId}`;
  const [messages, setMessages] = useState(() => loadChat(storageKey));
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [plan, setPlan] = useState("loading");
  const chatEnd = useRef(null);

  useEffect(() => {
    getPremium()
      .then((premium) => setPlan(premium ? "premium" : "free"))
      .catch((err) => {
        if (err instanceof UnauthorizedError) {
          onUnauthorized();
        } else {
          setPlan("error");
        }
      });
  }, [onUnauthorized]);

  useEffect(() => {
    saveChat(storageKey, messages);
  }, [storageKey, messages]);

  useEffect(() => {
    if (open) {
      chatEnd.current?.scrollIntoView({ block: "end" });
    }
  }, [open, messages, loading]);

  function handleError(err) {
    if (err instanceof UnauthorizedError) {
      onUnauthorized();
    } else if (err.status === 403) {
      setPlan("free");
    } else {
      setError(err.message);
    }
  }

  async function mealsLogged() {
    const logged = await hasMealHistory();
    if (!logged) {
      setError("Log at least one meal to get a recommendation.");
    }
    return logged;
  }

  async function handleRecommend() {
    setLoading(true);
    setError("");

    try {
      if (await mealsLogged()) {
        const recommendation = await getRecommendation();
        setMessages([recommendation]);
      }
    } catch (err) {
      handleError(err);
    }

    setLoading(false);
  }

  async function handleSend(event) {
    event.preventDefault();
    const text = draft.trim();
    if (!text || loading) return;

    const userMessage = { role: "user", text };
    setMessages([...messages, userMessage]);
    setDraft("");
    setLoading(true);
    setError("");

    let reply = null;

    try {
      if (await mealsLogged()) {
        const updated = await sendChatMessage(messages.slice(-MAX_HISTORY), text);
        reply = updated[updated.length - 1];
      }
    } catch (err) {
      handleError(err);
    }

    if (reply) {
      setMessages([...messages, userMessage, reply]);
    } else {
      setMessages(messages);
      setDraft(text);
    }

    setLoading(false);
  }

  if (plan !== "premium") {
    return (
      <section className="aiCard" aria-label="AI recommendations">
        <h3 className="aiTitle">AI Recommendations</h3>
        <p className="aiNote">
          {plan === "loading" && "Checking your plan..."}
          {plan === "free" && "AI recommendations are a premium feature. You can subscribe in Account settings."}
          {plan === "error" && "AI recommendations could not be loaded right now."}
        </p>
      </section>
    );
  }

  const lastMessage = messages[messages.length - 1];

  return (
    <section className="aiCard" aria-label="AI recommendations">
      <div className="aiHeader">
        <h3 className="aiTitle">AI Recommendations</h3>
        <button
          type="button"
          className="aiButton aiPrimary"
          onClick={handleRecommend}
          disabled={loading}
        >
          {loading && !open
            ? "Thinking..."
            : messages.length > 0
              ? "New Recommendation"
              : "Get Recommendation"}
        </button>
      </div>

      {error && !open && (
        <p className="aiError" role="alert">{error}</p>
      )}

      {lastMessage && (
        <button
          type="button"
          className="aiPreview"
          onClick={() => setOpen(true)}
        >
          <span className="aiPreviewText">{lastMessage.text}</span>
          <span className="aiPreviewHint">Open chat</span>
        </button>
      )}

      {open && (
        <div className="aiOverlay">
          <div
            className="aiWindow"
            role="dialog"
            aria-modal="true"
            aria-label="AI chat"
          >
            <div className="aiHeader">
              <h3 className="aiTitle">NutriGator AI</h3>
              <button
                type="button"
                className="aiButton"
                onClick={() => setOpen(false)}
              >
                Close
              </button>
            </div>

            <div className="aiMessages">
              {messages.map((message, index) => (
                <div
                  key={index}
                  className={message.role === "user" ? "aiBubble aiUser" : "aiBubble aiModel"}
                >
                  {message.text}
                </div>
              ))}

              {loading && (
                <div className="aiBubble aiModel aiWaiting">Thinking...</div>
              )}

              <div ref={chatEnd} />
            </div>

            {error && (
              <p className="aiError" role="alert">{error}</p>
            )}

            <form className="aiForm" onSubmit={handleSend}>
              <input
                type="text"
                aria-label="Message"
                placeholder="Ask about your recommendation..."
                value={draft}
                onChange={(event) => setDraft(event.target.value)}
                disabled={loading}
              />
              <button
                type="submit"
                className="aiButton aiPrimary"
                disabled={loading || !draft.trim()}
              >
                Send
              </button>
            </form>
          </div>
        </div>
      )}
    </section>
  );
}
