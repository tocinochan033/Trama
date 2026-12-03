import assert from "node:assert/strict";
import { createHmac, randomBytes } from "node:crypto";
import { afterEach, test } from "node:test";
import handler, { resetEdgeState, verifyJwt } from "./edge-proxy.js";

const jwtSecret = randomBytes(64).toString("hex");
const backendUrl = "https://backend.example";
const originalFetch = globalThis.fetch;
const originalBackendUrl = process.env.BACKEND_URL;
const originalJwtSecret = process.env.JWT_SECRET;

function encode(value) {
  return Buffer.from(JSON.stringify(value)).toString("base64url");
}

function createToken({ sub = "user-1", jti = "token-1", exp = Math.floor(Date.now() / 1000) + 3600, alg = "HS256" } = {}) {
  const header = encode({ alg, typ: "JWT" });
  const payload = encode({ sub, jti, exp });
  const signature = createHmac("sha256", Buffer.from(jwtSecret, "hex"))
    .update(`${header}.${payload}`)
    .digest("base64url");
  return `${header}.${payload}.${signature}`;
}

function makeRequest(path, { method = "GET", token, headers = {}, body } = {}) {
  const requestHeaders = new Headers(headers);
  if (token) requestHeaders.set("Authorization", `Bearer ${token}`);
  return new Request(`https://trama.example${path}`, {
    method,
    headers: requestHeaders,
    body,
  });
}

afterEach(() => {
  globalThis.fetch = originalFetch;
  if (originalBackendUrl === undefined) delete process.env.BACKEND_URL;
  else process.env.BACKEND_URL = originalBackendUrl;
  if (originalJwtSecret === undefined) delete process.env.JWT_SECRET;
  else process.env.JWT_SECRET = originalJwtSecret;
  resetEdgeState();
});

test("Edge proxy rejects invalid tokens before forwarding protected requests", async () => {
  process.env.BACKEND_URL = backendUrl;
  process.env.JWT_SECRET = jwtSecret;
  let forwarded = false;
  globalThis.fetch = async () => {
    forwarded = true;
    return new Response("{}", { status: 200 });
  };

  const response = await handler(makeRequest("/api/boards", { token: `${createToken()}.tampered` }));
  assert.equal(response.status, 401);
  assert.equal(forwarded, false);
});

test("Edge proxy validates HS256 and forwards authenticated requests", async () => {
  process.env.BACKEND_URL = backendUrl;
  process.env.JWT_SECRET = jwtSecret;
  let forwardedRequest;
  globalThis.fetch = async (url, options) => {
    forwardedRequest = { url: String(url), options };
    return new Response('{"boards":[]}', { status: 200, headers: { "Content-Type": "application/json" } });
  };

  const token = createToken();
  const response = await handler(makeRequest("/api/boards?view=all", { token }));
  assert.equal(response.status, 200);
  assert.equal(forwardedRequest.url, `${backendUrl}/api/boards?view=all`);
  assert.equal(forwardedRequest.options.headers.get("Authorization"), `Bearer ${token}`);
  assert.equal(await verifyJwt(token, jwtSecret).then(Boolean), true);
  assert.equal(await verifyJwt(createToken({ alg: "none" }), jwtSecret), null);
});

test("rewritten API paths preserve the endpoint and original query parameters", async () => {
  process.env.BACKEND_URL = backendUrl;
  process.env.JWT_SECRET = jwtSecret;
  let forwardedUrl;
  globalThis.fetch = async (url) => {
    forwardedUrl = String(url);
    return new Response('{"boards":[]}', { status: 200 });
  };

  const token = createToken();
  const response = await handler(makeRequest(
    "/api/index?__proxyPath=boards&filter=active",
    { token },
  ));
  assert.equal(response.status, 200);
  assert.equal(forwardedUrl, `${backendUrl}/api/boards?filter=active`);
});

test("cached board reads revalidate token revocation and mutations invalidate cached data", async () => {
  process.env.BACKEND_URL = backendUrl;
  process.env.JWT_SECRET = jwtSecret;
  let boardReads = 0;
  globalThis.fetch = async (url, options) => {
    const parsedUrl = new URL(String(url));
    if (parsedUrl.pathname === "/api/auth/me") {
      return new Response('{"user":{"id":"user-1"}}', { status: 200 });
    }
    if (parsedUrl.pathname === "/api/boards" && options.method === "GET") {
      boardReads += 1;
      return new Response(JSON.stringify({ boards: [{ revision: boardReads }] }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    }
    return new Response(null, { status: 204 });
  };

  const token = createToken();
  await handler(makeRequest("/api/boards", { token }));
  const cached = await handler(makeRequest("/api/boards", { token }));
  assert.deepEqual(await cached.json(), { boards: [{ revision: 1 }] });
  assert.equal(boardReads, 1);

  await handler(makeRequest("/api/boards", { method: "POST", token, body: "{}" }));
  await handler(makeRequest("/api/boards", { token }));
  assert.equal(boardReads, 2);
});

test("Edge proxy preserves empty 204 responses from the backend", async () => {
  process.env.BACKEND_URL = backendUrl;
  process.env.JWT_SECRET = jwtSecret;
  globalThis.fetch = async () => new Response(null, { status: 204 });

  const response = await handler(makeRequest("/api/tasks/task-1", {
    method: "DELETE",
    token: createToken(),
  }));
  assert.equal(response.status, 204);
  assert.equal(await response.text(), "");
});

test("Edge login limit returns 429 after the configured per-isolate threshold", async () => {
  process.env.BACKEND_URL = backendUrl;
  let forwarded = 0;
  globalThis.fetch = async () => {
    forwarded += 1;
    return new Response('{"message":"Correo o contraseña incorrectos"}', {
      status: 401,
      headers: { "Content-Type": "application/json" },
    });
  };

  for (let attempt = 0; attempt < 20; attempt += 1) {
    const response = await handler(makeRequest("/api/auth/login", {
      method: "POST",
      headers: { "x-real-ip": "203.0.113.1", "Content-Type": "application/json" },
      body: "{}",
    }));
    assert.equal(response.status, 401);
  }
  const limited = await handler(makeRequest("/api/auth/login", {
    method: "POST",
    headers: { "x-real-ip": "203.0.113.1", "Content-Type": "application/json" },
    body: "{}",
  }));
  assert.equal(limited.status, 429);
  assert.equal(limited.headers.get("retry-after") !== null, true);
  assert.equal(forwarded, 20);
});
