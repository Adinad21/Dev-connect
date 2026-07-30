const BASE_URL = import.meta.env.VITE_API_URL || "http://localhost:5000/api";

async function request(path, body) {
  const res = await fetch(`${BASE_URL}${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });

  const data = await res.json();

  if (!res.ok) {
    throw new Error(data.error || "request failed");
  }

  return data;
}

export function signup({ email, password, username }) {
  return request("/auth/signup", { email, password, username });
}

export function login({ email, password }) {
  return request("/auth/login", { email, password });
}
