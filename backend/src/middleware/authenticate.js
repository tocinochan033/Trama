import jwt from "jsonwebtoken";
import { getJwtSecret } from "../config.js";

export async function recordDenied(pool, userId = null) {
  const event = { event: "access_denied", timestamp: new Date().toISOString() };
  if (userId) event.userId = userId;

  try {
    if (pool) {
      await pool.query(
        "INSERT INTO kanba.security_events (event_type, user_id) VALUES ('access_denied', $1)",
        [userId],
      );
    } else {
      console.warn(JSON.stringify(event));
    }
  } catch (error) {
    console.error("Could not persist security event:", error);
  }
}

export function createAuthenticate(pool) {
  return async (request, response, next) => {
    const [scheme, token] = (request.get("authorization") ?? "").split(" ");
    if (scheme !== "Bearer" || !token) {
      await recordDenied(pool);
      return response.status(401).json({ message: "Autenticación requerida" });
    }

    try {
      if (!pool) {
        return response.status(503).json({ message: "Servicio no disponible" });
      }

      const payload = jwt.verify(token, getJwtSecret(), { algorithms: ["HS256"] });
      if (
        typeof payload === "string" ||
        typeof payload.sub !== "string" ||
        typeof payload.jti !== "string" ||
        typeof payload.exp !== "number"
      ) {
        await recordDenied(pool);
        return response.status(401).json({ message: "Autenticación requerida" });
      }

      const revoked = await pool.query(
        "SELECT 1 FROM kanba.revoked_tokens WHERE jti = $1 AND expires_at > now()",
        [payload.jti],
      );
      if (revoked.rowCount > 0) {
        await recordDenied(pool, payload.sub);
        return response.status(401).json({ message: "Autenticación requerida" });
      }

      request.auth = { userId: payload.sub, tokenId: payload.jti, expiresAt: payload.exp };
      return next();
    } catch (error) {
      if (error instanceof jwt.JsonWebTokenError || error instanceof jwt.NotBeforeError) {
        await recordDenied(pool);
        return response.status(401).json({ message: "Autenticación requerida" });
      }
      return next(error);
    }
  };
}
