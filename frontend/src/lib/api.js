const apiUrl = import.meta.env.VITE_API_URL
  ?? (import.meta.env.DEV ? "http://localhost:3001" : "");
const tokenKey = "trama.authToken";
const userKey = "trama.authUser";

export function getAuthToken() {
  return localStorage.getItem(tokenKey) ?? sessionStorage.getItem(tokenKey);
}

export function getAuthUser() {
  const serializedUser = localStorage.getItem(userKey) ?? sessionStorage.getItem(userKey);
  if (!serializedUser) return null;
  try {
    return JSON.parse(serializedUser);
  } catch {
    clearAuthToken();
    return null;
  }
}

export function storeAuthToken(token, rememberSession, user) {
  localStorage.removeItem(tokenKey);
  sessionStorage.removeItem(tokenKey);
  localStorage.removeItem(userKey);
  sessionStorage.removeItem(userKey);
  const storage = rememberSession ? localStorage : sessionStorage;
  storage.setItem(tokenKey, token);
  storage.setItem(userKey, JSON.stringify(user));
}

export function clearAuthToken() {
  localStorage.removeItem(tokenKey);
  sessionStorage.removeItem(tokenKey);
  localStorage.removeItem(userKey);
  sessionStorage.removeItem(userKey);
}

export async function apiRequest(path, { method = "GET", body, token = getAuthToken() } = {}) {
  const headers = { Accept: "application/json" };
  if (body !== undefined) headers["Content-Type"] = "application/json";
  if (token) headers.Authorization = `Bearer ${token}`;

  const response = await fetch(`${apiUrl}${path}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const payload = response.status === 204 ? null : await response.json();
  if (!response.ok) {
    throw new Error(payload?.message ?? "No se pudo completar la solicitud.");
  }
  return payload;
}
