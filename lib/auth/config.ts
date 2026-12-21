import NextAuth from "next-auth";
import Credentials from "next-auth/providers/credentials";
import Google from "next-auth/providers/google";
import type { NextAuthConfig } from "next-auth";
import { z } from "zod";
import { db } from "@/lib/db";
import { verifyPassword } from "@/lib/auth/password";

const credentialsSchema = z.object({
  email: z.string().email().transform((email) => email.toLowerCase()),
  password: z.string().min(1)
});

export const authConfig = {
  providers: [
    Google({
      clientId: process.env.AUTH_GOOGLE_ID ?? "",
      clientSecret: process.env.AUTH_GOOGLE_SECRET ?? ""
    }),
    Credentials({
      credentials: {
        email: { label: "Email", type: "email" },
        password: { label: "Password", type: "password" }
      },
      async authorize(credentials) {
        const parsed = credentialsSchema.safeParse(credentials);
        if (!parsed.success) return null;

        const user = await db
          .selectFrom("users")
          .select(["id", "email", "name", "image", "role", "password_hash", "email_verified"])
          .where("email", "=", parsed.data.email)
          .executeTakeFirst();

        if (!user?.password_hash || !user.email_verified) return null;

        const validPassword = await verifyPassword(parsed.data.password, user.password_hash);
        if (!validPassword) return null;

        return {
          id: user.id,
          email: user.email,
          name: user.name,
          image: user.image,
          role: user.role
        };
      }
    })
  ],
  callbacks: {
    async signIn({ user, account }) {
      if (!user.email) return false;

      if (account?.provider === "credentials") {
        return true;
      }

      const existing = await db.selectFrom("users").select("id").where("email", "=", user.email).executeTakeFirst();
      const adminEmails = new Set(
        (process.env.ADMIN_EMAILS ?? "")
          .split(",")
          .map((email) => email.trim().toLowerCase())
          .filter(Boolean)
      );

      if (existing) {
        await db
          .updateTable("users")
          .set({ name: user.name ?? null, image: user.image ?? null, email_verified: new Date() })
          .where("id", "=", existing.id)
          .execute();
      } else {
        await db
          .insertInto("users")
          .values({
            email: user.email,
            name: user.name ?? null,
            image: user.image ?? null,
            role: adminEmails.has(user.email.toLowerCase()) ? "admin" : "viewer",
            email_verified: new Date()
          })
          .execute();
      }

      return true;
    },
    session({ session, token }) {
      if (session.user) {
        session.user.id = token.sub ?? "";
        session.user.role = (token.role as "admin" | "editor" | "viewer" | undefined) ?? "viewer";
      }
      return session;
    },
    async jwt({ token, user }) {
      if (user?.email) {
        const appUser = await db
          .selectFrom("users")
          .select(["id", "role"])
          .where("email", "=", user.email)
          .executeTakeFirst();

        token.sub = appUser?.id ?? token.sub;
        token.role = appUser?.role ?? "viewer";
      }
      return token;
    }
  },
  pages: {
    signIn: "/admin"
  }
} satisfies NextAuthConfig;

export const { handlers, auth, signIn, signOut } = NextAuth(authConfig);
