const API_URL = (import.meta.env.VITE_API_URL || "http://localhost:8000").replace(/\/$/, "");
async function request(path, options = {}) {
  let response;
  try {
    response = await fetch(`${API_URL}/api/profiles/password/reset${path}`, {
      ...options, cache: "no-store", credentials: "include",
      headers: { "Content-Type": "application/json" },
    });
  } catch (cause) {
    if (cause.name === "AbortError") throw cause;
    throw new Error("Cannot connect to the authentication server. Please try again.", { cause });
  }
  const data = await response.json().catch(() => null);
  if (!response.ok) {
    const error = new Error(typeof data?.detail === "string" ? data.detail : "Unable to reset your password. Please try again.");
    error.status = response.status;
    throw error;
  }
  return data;
}
export async function validateResetToken(token, signal) {
  const data = await request(`/validate?${new URLSearchParams({ token })}`, { signal });
  if (data?.valid !== true) throw new Error("Invalid reset link.");
}
export function resetPassword(token, newPassword) {
  return request("", { method: "POST", body: JSON.stringify({ token, newPassword }) });
}
