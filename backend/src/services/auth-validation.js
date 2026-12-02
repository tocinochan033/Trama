export function normalizeEmail(email) {
  return email.trim().toLowerCase();
}

export function isValidEmail(email) {
  return email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

export function validateRegistrationInput(body) {
  const name = typeof body?.name === "string" ? body.name.trim() : "";
  const email = typeof body?.email === "string" ? normalizeEmail(body.email) : "";
  const password = typeof body?.password === "string" ? body.password : "";

  if (!name || name.length > 100) {
    return { error: "El nombre es obligatorio y debe tener hasta 100 caracteres." };
  }
  if (!isValidEmail(email)) {
    return { error: "Introduce un correo electrónico válido." };
  }
  if (password.length < 8 || Buffer.byteLength(password, "utf8") > 72) {
    return { error: "La contraseña debe tener entre 8 y 72 bytes." };
  }

  return { value: { name, email, password } };
}
