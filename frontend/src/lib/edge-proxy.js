const cacheTtlMs = 5_000;
const cacheMaxEntries = 100;
const cachedBodyLimit = 512 * 1024;
const loginWindowMs = 15 * 60 * 1000;
const loginLimit = 20;
const loginLimiterMaxEntries = 1_000;
const requestBodyLimit = 16 * 1024;
const readCache = new Map();
const loginAttempts = new Map();

function jsonResponse(status, message, headers = {}) {
  return new Response(JSON.stringify({ message }), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", ...headers },
  });
}

function decodeBase64Url(value) {
  const base64 = value.replace(/-/g, "+").replace(/_/g, "/");
  const padded = base64.padEnd(Math.ceil(base64.length / 4) * 4, "=");
  return Uint8Array.from(atob(padded), (character) => character.charCodeAt(0));
}

function decodeHex(value) {
  if (!/^[\da-f]{128}$/i.test(value)) return null;
  return Uint8Array.from(value.match(/.{2}/g), (byte) => Number.parseInt(byte, 16));
}

async function verifyJwt(token, secret) {
  const secretBytes = decodeHex(secret);
  if (!secretBytes) return null;

  const parts = token.split(".");
  if (parts.length !== 3) return null;

  try {
    const header = JSON.parse(new TextDecoder().decode(decodeBase64Url(parts[0])));
    const payload = JSON.parse(new TextDecoder().decode(decodeBase64Url(parts[1])));
    if (
      header.alg !== "HS256" ||
      typeof payload.sub !== "string" ||
      typeof payload.jti !== "string" ||
      typeof payload.exp !== "number" ||
      payload.exp <= Math.floor(Date.now() / 1000) ||
      (typeof payload.nbf === "number" && payload.nbf > Math.floor(Date.now() / 1000))
    ) {
      return null;
    }

    const key = await crypto.subtle.importKey(
      "raw",
      secretBytes,
      { name: "HMAC", hash: "SHA-256" },
      false,
      ["verify"],
    );
    const valid = await crypto.subtle.verify(
      "HMAC",
      key,
      decodeBase64Url(parts[2]),
      new TextEncoder().encode(`${parts[0]}.${parts[1]}`),
    );
    return valid ? payload : null;
  } catch {
    return null;
  }
}

function limitLoginAttempts(ip, now = Date.now()) {
  const current = loginAttempts.get(ip);
  if (!current || now - current.startedAt >= loginWindowMs) {
    if (loginAttempts.size >= loginLimiterMaxEntries) {
      for (const [key, value] of loginAttempts) {
        if (now - value.startedAt >= loginWindowMs) loginAttempts.delete(key);
      }
      if (loginAttempts.size >= loginLimiterMaxEntries) {
        const oldestKey = loginAttempts.keys().next().value;
        if (oldestKey) loginAttempts.delete(oldestKey);
      }
    }
    loginAttempts.set(ip, { startedAt: now, count: 1 });
    return { allowed: true };
  }
  if (current.count >= loginLimit) {
    return {
      allowed: false,
      retryAfter: Math.max(1, Math.ceil((loginWindowMs - (now - current.startedAt)) / 1000)),
    };
  }
  current.count += 1;
  return { allowed: true };
}

async function readLimitedBody(request) {
  if (!request.body) return undefined;
  const reader = request.body.getReader();
  const chunks = [];
  let size = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > requestBodyLimit) {
      await reader.cancel();
      throw new RangeError("Request body exceeds limit");
    }
    chunks.push(value);
  }
  const body = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    body.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return body;
}

function isPublicAuthRequest(path, method) {
  return (
    (path === "/api/auth/login" || path === "/api/auth/register") &&
    method === "POST"
  );
}

function cacheKey(userId, tokenId, apiPath, search) {
  return `${userId}:${tokenId}:${apiPath}${search}`;
}

function getApiPath(requestUrl) {
  const rewrittenPath = requestUrl.searchParams.get("__proxyPath");
  if (requestUrl.pathname !== "/api/index" || rewrittenPath === null) {
    return requestUrl.pathname;
  }

  requestUrl.searchParams.delete("__proxyPath");
  const segments = rewrittenPath.replace(/^\/+/, "").split("/");
  if (
    segments.length === 0 ||
    segments.some((segment) => !segment || segment === "." || segment === "..") ||
    rewrittenPath.length > 512
  ) {
    return null;
  }
  return `/api/${segments.join("/")}`;
}

function clearUserCache(userId) {
  for (const key of readCache.keys()) {
    if (key.startsWith(`${userId}:`)) readCache.delete(key);
  }
}

function storeRead(key, responseBody, contentType) {
  if (readCache.size >= cacheMaxEntries) {
    const oldestKey = readCache.keys().next().value;
    if (oldestKey) readCache.delete(oldestKey);
  }
  readCache.set(key, {
    body: responseBody,
    contentType,
    expiresAt: Date.now() + cacheTtlMs,
  });
}

async function forward(url, method, headers, body) {
  return fetch(url, {
    method,
    headers,
    body: body === undefined ? undefined : body,
    cache: "no-store",
  });
}

export default async function handler(request) {
  const requestUrl = new URL(request.url);
  const apiPath = getApiPath(requestUrl);
  if (!apiPath?.startsWith("/api/")) {
    return jsonResponse(404, "No encontrado");
  }
  if (!["GET", "POST", "PATCH", "DELETE"].includes(request.method)) {
    return jsonResponse(405, "Método no permitido", { Allow: "GET, POST, PATCH, DELETE" });
  }

  let backendUrl;
  try {
    backendUrl = new URL(process.env.BACKEND_URL ?? "");
    if (
      backendUrl.protocol !== "https:" ||
      backendUrl.username ||
      backendUrl.password ||
      backendUrl.pathname !== "/" ||
      backendUrl.search ||
      backendUrl.hash
    ) {
      throw new Error("Invalid backend URL");
    }
  } catch {
    return jsonResponse(503, "Servicio no disponible");
  }

  const isLogin = apiPath === "/api/auth/login" && request.method === "POST";
  if (isLogin) {
    const ip = request.headers.get("x-real-ip") ?? "unknown";
    const rateLimit = limitLoginAttempts(ip);
    if (!rateLimit.allowed) {
      return jsonResponse(429, "Demasiados intentos. Inténtalo más tarde.", {
        "Retry-After": String(rateLimit.retryAfter),
      });
    }
  }

  let claims = null;
  if (!isPublicAuthRequest(apiPath, request.method)) {
    const authorization = request.headers.get("authorization") ?? "";
    const match = /^Bearer ([^\s]+)$/.exec(authorization);
    claims = match
      ? await verifyJwt(match[1], process.env.JWT_SECRET ?? "")
      : null;
    if (!claims) return jsonResponse(401, "Autenticación requerida");
  }

  const upstreamUrl = new URL(apiPath + requestUrl.search, backendUrl);
  const headers = new Headers({ Accept: request.headers.get("accept") ?? "application/json" });
  const contentType = request.headers.get("content-type");
  const authorization = request.headers.get("authorization");
  if (contentType) headers.set("Content-Type", contentType);
  if (authorization) headers.set("Authorization", authorization);

  let body;
  try {
    body = await readLimitedBody(request);
  } catch (error) {
    if (error instanceof RangeError) return jsonResponse(413, "Solicitud demasiado grande");
    return jsonResponse(400, "Solicitud no válida");
  }

  const shouldCache =
    request.method === "GET" &&
    claims &&
    (apiPath === "/api/boards" || /^\/api\/boards\/[^/]+$/.test(apiPath));
  const key = shouldCache
    ? cacheKey(claims.sub, claims.jti, apiPath, requestUrl.search)
    : null;
  const cached = key ? readCache.get(key) : null;

  try {
    if (cached && cached.expiresAt > Date.now()) {
      const sessionCheck = await forward(
        new URL("/api/auth/me", backendUrl),
        "GET",
        new Headers({ Accept: "application/json", Authorization: authorization }),
      );
      if (sessionCheck.ok) {
        return new Response(cached.body, {
          status: 200,
          headers: {
            "Content-Type": cached.contentType,
            "Cache-Control": "no-store",
          },
        });
      }
      readCache.delete(key);
      return new Response(sessionCheck.body, {
        status: sessionCheck.status,
        headers: {
          "Content-Type": sessionCheck.headers.get("content-type") ?? "application/json",
          "Cache-Control": "no-store",
        },
      });
    }
    if (cached) readCache.delete(key);

    const upstreamResponse = await forward(upstreamUrl, request.method, headers, body);
    const responseBody = await upstreamResponse.arrayBuffer();
    const responseType = upstreamResponse.headers.get("content-type") ?? "application/json";
    if (
      shouldCache &&
      upstreamResponse.status === 200 &&
      responseType.includes("application/json") &&
      responseBody.byteLength <= cachedBodyLimit
    ) {
      storeRead(key, responseBody, responseType);
    }
    if (claims && request.method !== "GET" && upstreamResponse.ok) {
      clearUserCache(claims.sub);
    }
    const responseBodyForStatus = [204, 205, 304].includes(upstreamResponse.status)
      ? null
      : responseBody;
    return new Response(responseBodyForStatus, {
      status: upstreamResponse.status,
      headers: {
        "Content-Type": responseType,
        "Cache-Control": "no-store",
        ...(upstreamResponse.headers.has("retry-after")
          ? { "Retry-After": upstreamResponse.headers.get("retry-after") }
          : {}),
      },
    });
  } catch {
    return jsonResponse(502, "Servicio no disponible");
  }
}

export function resetEdgeState() {
  readCache.clear();
  loginAttempts.clear();
}

export { verifyJwt };
