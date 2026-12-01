import { request } from "./request";

export async function getPremium() {
  const data = await request("/api/profiles/premium");
  return data?.status === true;
}
