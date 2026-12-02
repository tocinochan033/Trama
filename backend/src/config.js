export function getJwtSecret() {
  const secret = process.env.JWT_SECRET ?? "";
  if (!/^[\da-fA-F]{128}$/.test(secret)) {
    throw new Error("JWT_SECRET must be 64 random bytes encoded as 128 hex characters.");
  }
  return Buffer.from(secret, "hex");
}
