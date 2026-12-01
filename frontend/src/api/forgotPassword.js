const API_URL = (import.meta.env.VITE_API_URL || "http://localhost:8000").replace(/\/$/, "");

export async function requestPasswordReset(email) {
  // Never expose account existence, upstream response text, or delivery status.
  try {
    await fetch(`${API_URL}/api/profiles/password/forgot`, {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email }),
      signal: AbortSignal.timeout(15000),
    });
  } catch {
    // Network failures receive the same neutral UI as every HTTP response.
  }
}
