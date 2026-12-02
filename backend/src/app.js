import "./config/load-env.js";
import cors from "cors";
import express from "express";
import helmet from "helmet";
import { isIP } from "node:net";
import { pool } from "./services/database.js";
import { createAuthRouter } from "./routes/auth.js";
import { createAuthenticate } from "./middleware/authenticate.js";
import { createBoardRouter } from "./routes/boards.js";
import { createTaskRouter } from "./routes/tasks.js";

const app = express();
const allowedOrigins = new Set(
  (process.env.FRONTEND_URL ?? "http://localhost:5173")
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean),
);

function isPrivateIpv4(hostname) {
  const octets = hostname.split(".").map(Number);
  if (octets.length !== 4 || octets.some((octet) => !Number.isInteger(octet) || octet > 255)) {
    return false;
  }
  return (
    octets[0] === 10 ||
    (octets[0] === 192 && octets[1] === 168) ||
    (octets[0] === 172 && octets[1] >= 16 && octets[1] <= 31) ||
    (octets[0] === 100 && octets[1] >= 64 && octets[1] <= 127)
  );
}

function isLocalDevelopmentOrigin(origin) {
  if (process.env.NODE_ENV === "production" || !origin) return false;

  try {
    const url = new URL(origin);
    if (url.protocol !== "http:" || !url.port) return false;

    const hostname = url.hostname.replace(/^\[|\]$/g, "").toLowerCase();
    if (hostname === "localhost" || hostname === "127.0.0.1") return true;
    if (isIP(hostname) === 4) return isPrivateIpv4(hostname);
    return isIP(hostname) === 6 && (hostname === "::1" || /^(fc|fd|fe80:)/.test(hostname));
  } catch {
    return false;
  }
}

app.use(helmet());
app.use(cors({
  origin(origin, callback) {
    callback(null, !origin || allowedOrigins.has(origin) || isLocalDevelopmentOrigin(origin));
  },
}));
app.use(express.json({ limit: "16kb" }));
app.use("/api/auth", createAuthRouter(pool));
app.use("/api/boards", createAuthenticate(pool), createBoardRouter(pool));
app.use("/api/tasks", createAuthenticate(pool), createTaskRouter(pool));

app.get("/health", (_request, response) => {
  response.json({
    status: "ok",
    database: pool ? "configured" : "not_configured",
  });
});

app.use((error, _request, response, _next) => {
  console.error("Unhandled request error:", error);
  response.status(500).json({ error: "Error interno del servidor" });
});

export default app;
