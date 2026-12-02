import assert from "node:assert/strict";
import test from "node:test";
import { getJwtSecret } from "../config.js";
import { isValidEmail, normalizeEmail, validateRegistrationInput } from "./auth-validation.js";

test("registration normalizes email and accepts an eight-character password", () => {
  const parsed = validateRegistrationInput({
    name: "  Lucía Martín ",
    email: "  Lucia@Example.com ",
    password: "pass1234",
  });

  assert.deepEqual(parsed, {
    value: {
      name: "Lucía Martín",
      email: "lucia@example.com",
      password: "pass1234",
    },
  });
});

test("registration rejects invalid email and passwords outside bcrypt's supported range", () => {
  assert.equal(isValidEmail("not-an-email"), false);
  assert.ok(validateRegistrationInput({
    name: "Lucía",
    email: "lucia@example.com",
    password: "1234567",
  }).error);
  assert.ok(validateRegistrationInput({
    name: "Lucía",
    email: "lucia@example.com",
    password: "á".repeat(37),
  }).error);
});

test("JWT secret must be exactly 64 bytes represented as hex", () => {
  const previous = process.env.JWT_SECRET;
  process.env.JWT_SECRET = Buffer.alloc(64, 7).toString("hex");
  assert.equal(getJwtSecret().byteLength, 64);
  process.env.JWT_SECRET = "too-short";
  assert.throws(() => getJwtSecret(), /64 random bytes/);
  if (previous === undefined) delete process.env.JWT_SECRET;
  else process.env.JWT_SECRET = previous;
});

test("email normalization trims and lowercases", () => {
  assert.equal(normalizeEmail("  USER@Example.COM "), "user@example.com");
});
