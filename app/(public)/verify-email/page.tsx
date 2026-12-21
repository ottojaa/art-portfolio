import Link from "next/link";
import { hashVerificationToken } from "@/lib/auth/password";
import { db } from "@/lib/db";

type VerifyEmailPageProps = {
  searchParams: Promise<{
    token?: string;
  }>;
};

export const dynamic = "force-dynamic";

export default async function VerifyEmailPage({ searchParams }: VerifyEmailPageProps) {
  const { token } = await searchParams;
  let verified = false;

  if (token) {
    const tokenHash = hashVerificationToken(token);
    const user = await db
      .selectFrom("users")
      .select(["id", "email_verification_expires"])
      .where("email_verification_token_hash", "=", tokenHash)
      .executeTakeFirst();

    if (user?.email_verification_expires && new Date(user.email_verification_expires) > new Date()) {
      await db
        .updateTable("users")
        .set({
          email_verified: new Date(),
          email_verification_token_hash: null,
          email_verification_expires: null
        })
        .where("id", "=", user.id)
        .execute();

      verified = true;
    }
  }

  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col justify-center px-6">
      <p className="text-sm uppercase tracking-[0.24em] text-clay">Email verification</p>
      <h1 className="mt-3 font-serif text-5xl">{verified ? "Email verified" : "Verification link invalid"}</h1>
      <p className="mt-5 text-ink/70">
        {verified ? "You can now sign in with your email and password." : "The link is missing, expired, or has already been used."}
      </p>
      <Link className="mt-8 bg-ink px-5 py-3 text-center text-paper" href="/admin">
        Continue
      </Link>
    </main>
  );
}
