import { request } from "./request";

export async function getPremium() {
  const data = await request("/api/profiles/premium");
  return data?.status === true;
}

export function updatePassword(currentPassword, newPassword) {
  return request("/api/profiles/password/update", {
    method: "POST",
    body: JSON.stringify({
      current1: currentPassword,
      current2: currentPassword,
      new: newPassword,
    }),
  });
}

export function updatePremium(state) {
  return request("/api/profiles/premium", {
    method: "PUT",
    body: JSON.stringify({ state }),
  });
}
