"use server";

import { AuthError } from "next-auth";
import { redirect } from "next/navigation";
import { z } from "zod";
import { signIn } from "@/lib/auth/config";
import { createVerificationToken, hashPassword } from "@/lib/auth/password";
import { db } from "@/lib/db";
import { buildVerificationUrl, sendVerificationEmail } from "@/lib/email";

const signupSchema = z.object({
  email: z.string().email().transform((email) => email.toLowerCase()),
  password: z.string().min(8),
  name: z.string().trim().optional()
});

const loginSchema = z.object({
  email: z.string().email().transform((email) => email.toLowerCase()),
  password: z.string().min(1)
});

function getAdminEmails() {
  return new Set(
    (process.env.ADMIN_EMAILS ?? "")
      .split(",")
      .map((email) => email.trim().toLowerCase())
      .filter(Boolean)
  );
}

export async function signupWithPassword(formData: FormData) {
  const parsed = signupSchema.safeParse({
    email: formData.get("email"),
    password: formData.get("password"),
    name: formData.get("name")
  });

  if (!parsed.success) {
    redirect("/admin?auth=signup-invalid");
  }

  const { email, password, name } = parsed.data;
  const existing = await db
    .selectFrom("users")
    .select(["id", "email_verified"])
    .where("email", "=", email)
    .executeTakeFirst();

  if (existing?.email_verified) {
    redirect("/admin?auth=account-exists");
  }

  const passwordHash = await hashPassword(password);
  const verification = createVerificationToken();
  const role = getAdminEmails().has(email) ? "admin" : "viewer";

  if (existing) {
    await db
      .updateTable("users")
      .set({
        name: name || null,
        password_hash: passwordHash,
        role,
        email_verification_token_hash: verification.tokenHash,
        email_verification_expires: verification.expiresAt
      })
      .where("id", "=", existing.id)
      .execute();
  } else {
    await db
      .insertInto("users")
      .values({
        email,
        name: name || null,
        image: null,
        password_hash: passwordHash,
        role,
        email_verification_token_hash: verification.tokenHash,
        email_verification_expires: verification.expiresAt
      })
      .execute();
  }

  await sendVerificationEmail({
    to: email,
    verificationUrl: buildVerificationUrl(verification.token)
  });

  redirect("/admin?auth=verify-email");
}

export async function loginWithPassword(formData: FormData) {
  const parsed = loginSchema.safeParse({
    email: formData.get("email"),
    password: formData.get("password")
  });

  if (!parsed.success) {
    redirect("/admin?auth=login-invalid");
  }

  try {
    await signIn("credentials", {
      email: parsed.data.email,
      password: parsed.data.password,
      redirectTo: "/admin/dashboard"
    });
  } catch (error) {
    if (error instanceof AuthError) {
      redirect("/admin?auth=login-failed");
    }

    throw error;
  }
}
