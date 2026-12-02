import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test from "node:test";
import express from "express";
import jwt from "jsonwebtoken";
import { createAuthenticate } from "./authenticate.js";

async function requestWithToken(token, pool) {
  const app = express();
  app.get("/private", createAuthenticate(pool), (request, response) => {
    response.json({ userId: request.auth.userId });
  });
  const server = app.listen(0);
  try {
    const response = await fetch(`http://127.0.0.1:${server.address().port}/private`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
    return { status: response.status, body: await response.json() };
  } finally {
    await new Promise((resolve, reject) => {
      server.close((error) => error ? reject(error) : resolve());
    });
  }
}

test("authentication accepts only HS256 tokens and returns 401 without a valid token", async () => {
  const secret = Buffer.alloc(64, 4);
  const previous = process.env.JWT_SECRET;
  process.env.JWT_SECRET = secret.toString("hex");
  const userId = randomUUID();
  const pool = {
    async query(sql) {
      if (sql.includes("revoked_tokens")) return { rowCount: 0 };
      return { rowCount: 1 };
    },
  };

  try {
    const validToken = jwt.sign(
      { jti: randomUUID() },
      secret,
      { algorithm: "HS256", subject: userId, expiresIn: "2h" },
    );
    const valid = await requestWithToken(validToken, pool);
    assert.equal(valid.status, 200);
    assert.equal(valid.body.userId, userId);

    const wrongAlgorithm = jwt.sign(
      { jti: randomUUID() },
      secret,
      { algorithm: "HS384", subject: userId, expiresIn: "2h" },
    );
    const invalid = await requestWithToken(wrongAlgorithm, pool);
    assert.equal(invalid.status, 401);

    const missing = await requestWithToken(null, pool);
    assert.equal(missing.status, 401);
  } finally {
    if (previous === undefined) delete process.env.JWT_SECRET;
    else process.env.JWT_SECRET = previous;
  }
});
