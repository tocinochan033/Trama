import { randomUUID } from "node:crypto";
import { Router } from "express";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { getJwtSecret } from "../config.js";
import { createAuthenticate } from "../middleware/authenticate.js";
import { isValidEmail, normalizeEmail, validateRegistrationInput } from "../services/auth-validation.js";

const failedLoginMessage = "Correo o contraseña incorrectos";
const failureWindowMs = 15 * 60 * 1000;
const lockoutMs = 15 * 60 * 1000;
const dummyPasswordHash = await bcrypt.hash("unavailable-user-placeholder", 12);

function createToken(userId, secret) {
  const tokenId = randomUUID();
  const token = jwt.sign(
    { jti: tokenId },
    secret,
    { algorithm: "HS256", subject: userId, expiresIn: "2h" },
  );
  return { token, tokenId };
}

async function writeSecurityEvent(client, eventType, userId = null) {
  await client.query(
    "INSERT INTO kanba.security_events (event_type, user_id) VALUES ($1, $2)",
    [eventType, userId],
  );
}

export function createAuthRouter(pool) {
  const router = Router();
  const authenticate = createAuthenticate(pool);

  router.post("/register", async (request, response, next) => {
    const parsed = validateRegistrationInput(request.body);
    if (parsed.error) {
      return response.status(400).json({ message: parsed.error });
    }
    if (!pool) {
      return response.status(503).json({ message: "Servicio no disponible" });
    }

    try {
      const secret = getJwtSecret();
      const passwordHash = await bcrypt.hash(parsed.value.password, 12);
      const result = await pool.query(
        `INSERT INTO kanba.users (name, email, password_hash)
         VALUES ($1, $2, $3)
         RETURNING id, name, email, created_at`,
        [parsed.value.name, parsed.value.email, passwordHash],
      );
      const user = result.rows[0];
      const { token } = createToken(user.id, secret);
      return response.status(201).json({
        user: { id: user.id, name: user.name, email: user.email, createdAt: user.created_at },
        token,
      });
    } catch (error) {
      if (error.code === "23505") {
        return response.status(409).json({ message: "El correo ya está en uso" });
      }
      return next(error);
    }
  });

  router.post("/login", async (request, response, next) => {
    const email = typeof request.body?.email === "string"
      ? normalizeEmail(request.body.email)
      : "";
    const password = typeof request.body?.password === "string"
      ? request.body.password
      : "";
    if (!isValidEmail(email) || !password) {
      return response.status(401).json({ message: failedLoginMessage });
    }
    if (!pool) {
      return response.status(503).json({ message: "Servicio no disponible" });
    }

    const client = await pool.connect();
    try {
      const secret = getJwtSecret();
      await client.query("BEGIN");
      await client.query(
        `INSERT INTO kanba.login_attempts (email)
         VALUES ($1)
         ON CONFLICT (email) DO NOTHING`,
        [email],
      );
      const attemptResult = await client.query(
        `SELECT failed_attempts, window_started_at, locked_until
         FROM kanba.login_attempts
         WHERE email = $1
         FOR UPDATE`,
        [email],
      );
      const attempt = attemptResult.rows[0];
      if (attempt.locked_until && new Date(attempt.locked_until).getTime() > Date.now()) {
        await writeSecurityEvent(client, "account_locked");
        await client.query("COMMIT");
        return response.status(401).json({ message: failedLoginMessage });
      }

      const userResult = await client.query(
        `SELECT id, name, email, password_hash, created_at
         FROM kanba.users
         WHERE email = $1`,
        [email],
      );
      const user = userResult.rows[0];
      const passwordMatches = await bcrypt.compare(password, user?.password_hash ?? dummyPasswordHash);

      if (!user || !passwordMatches) {
        const now = Date.now();
        const inCurrentWindow =
          now - new Date(attempt.window_started_at).getTime() < failureWindowMs;
        const failedAttempts = inCurrentWindow ? attempt.failed_attempts + 1 : 1;
        const lockedUntil = failedAttempts >= 5 ? new Date(now + lockoutMs) : null;
        await client.query(
          `UPDATE kanba.login_attempts
           SET failed_attempts = $2,
               window_started_at = CASE WHEN $3 THEN window_started_at ELSE now() END,
               locked_until = $4,
               updated_at = now()
           WHERE email = $1`,
          [email, failedAttempts, inCurrentWindow, lockedUntil],
        );
        await writeSecurityEvent(client, "login_failed", user?.id ?? null);
        if (lockedUntil) {
          await writeSecurityEvent(client, "account_locked", user?.id ?? null);
        }
        await client.query("COMMIT");
        return response.status(401).json({ message: failedLoginMessage });
      }

      await client.query(
        `UPDATE kanba.login_attempts
         SET failed_attempts = 0, window_started_at = now(), locked_until = NULL, updated_at = now()
         WHERE email = $1`,
        [email],
      );
      const { token } = createToken(user.id, secret);
      await client.query("COMMIT");
      return response.json({
        user: { id: user.id, name: user.name, email: user.email, createdAt: user.created_at },
        token,
      });
    } catch (error) {
      await client.query("ROLLBACK");
      return next(error);
    } finally {
      client.release();
    }
  });

  router.get("/me", authenticate, async (request, response, next) => {
    try {
      const result = await pool.query(
        "SELECT id, name, email, created_at FROM kanba.users WHERE id = $1",
        [request.auth.userId],
      );
      const user = result.rows[0];
      if (!user) {
        return response.status(401).json({ message: "Autenticación requerida" });
      }
      return response.json({
        user: { id: user.id, name: user.name, email: user.email, createdAt: user.created_at },
      });
    } catch (error) {
      return next(error);
    }
  });

  router.post("/logout", authenticate, async (request, response, next) => {
    try {
      await pool.query(
        `INSERT INTO kanba.revoked_tokens (jti, user_id, expires_at)
         VALUES ($1, $2, to_timestamp($3))
         ON CONFLICT (jti) DO NOTHING`,
        [request.auth.tokenId, request.auth.userId, request.auth.expiresAt],
      );
      return response.json({ message: "Sesión cerrada correctamente" });
    } catch (error) {
      return next(error);
    }
  });

  return router;
}
