import { createHash, randomBytes } from "node:crypto";
import bcrypt from "bcryptjs";

const passwordCost = 12;

export async function hashPassword(password: string) {
  return bcrypt.hash(password, passwordCost);
}

export async function verifyPassword(password: string, passwordHash: string) {
  return bcrypt.compare(password, passwordHash);
}

export function createVerificationToken() {
  const token = randomBytes(32).toString("base64url");
  return {
    token,
    tokenHash: hashVerificationToken(token),
    expiresAt: new Date(Date.now() + 1000 * 60 * 60 * 24)
  };
}

export function hashVerificationToken(token: string) {
  return createHash("sha256").update(token).digest("hex");
}
