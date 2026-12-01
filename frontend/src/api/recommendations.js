import { request } from "./request";

export async function hasMealHistory() {
  const history = await request("/api/meals/history");
  return history !== null;
}

export function getRecommendation() {
  return request("/api/recommend");
}

export function sendChatMessage(history, newMessage) {
  return request("/api/chat", {
    method: "POST",
    body: JSON.stringify({ history, new_message: newMessage }),
  });
}
