import { signIn } from "@/lib/auth/config";
import { auth } from "@/lib/auth/config";
import Link from "next/link";
import { loginWithPassword, signupWithPassword } from "./auth-actions";

type AdminIndexPageProps = {
  searchParams: Promise<{
    auth?: string;
  }>;
};

export const dynamic = "force-dynamic";

const authMessages: Record<string, string> = {
  "verify-email": "Check your email for a verification link before signing in.",
  "signup-invalid": "Use a valid email and a password with at least 8 characters.",
  "account-exists": "That account already exists. Sign in instead.",
  "login-invalid": "Enter your email and password.",
  "login-failed": "Sign in failed. Check your password and make sure your email is verified."
};

export default async function AdminIndexPage({ searchParams }: AdminIndexPageProps) {
  const session = await auth();
  const { auth: authStatus } = await searchParams;
  const message = authStatus ? authMessages[authStatus] : null;

  if (!session?.user) {
    return (
      <main className="mx-auto grid min-h-screen max-w-5xl items-center gap-10 px-6 py-12 md:grid-cols-[1fr_1.1fr]">
        <section>
        <p className="text-sm uppercase tracking-[0.24em] text-clay">CMS</p>
        <h1 className="mt-3 font-serif text-5xl">Sign in to manage the portfolio</h1>
          {message ? <p className="mt-5 border border-clay/30 bg-white/70 p-4 text-sm text-ink/75">{message}</p> : null}
        <form
          action={async () => {
            "use server";
            await signIn("google", { redirectTo: "/admin/dashboard" });
          }}
        >
          <button className="mt-8 w-full bg-ink px-5 py-3 text-paper" type="submit">
            Continue with Google
          </button>
        </form>
        </section>

        <section className="grid gap-8">
          <form action={loginWithPassword} className="border border-ink/10 bg-white/60 p-6">
            <h2 className="font-serif text-3xl">Email login</h2>
            <div className="mt-5 grid gap-3">
              <input name="email" type="email" placeholder="Email" className="border border-ink/20 bg-white px-3 py-2" required />
              <input
                name="password"
                type="password"
                placeholder="Password"
                className="border border-ink/20 bg-white px-3 py-2"
                required
              />
              <button className="bg-ink px-4 py-3 text-paper" type="submit">
                Sign in
              </button>
            </div>
          </form>

          <form action={signupWithPassword} className="border border-ink/10 bg-white/60 p-6">
            <h2 className="font-serif text-3xl">Create account</h2>
            <div className="mt-5 grid gap-3">
              <input name="name" type="text" placeholder="Name" className="border border-ink/20 bg-white px-3 py-2" />
              <input name="email" type="email" placeholder="Email" className="border border-ink/20 bg-white px-3 py-2" required />
              <input
                name="password"
                type="password"
                placeholder="Password, 8+ characters"
                className="border border-ink/20 bg-white px-3 py-2"
                minLength={8}
                required
              />
              <button className="bg-moss px-4 py-3 text-paper" type="submit">
                Sign up
              </button>
            </div>
          </form>
        </section>
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-4xl px-6 py-16 sm:px-10">
      <p className="text-sm uppercase tracking-[0.24em] text-clay">CMS</p>
      <h1 className="mt-3 font-serif text-5xl">Portfolio admin</h1>
      <div className="mt-10 grid gap-4 sm:grid-cols-3">
        <Link className="border border-ink/15 bg-white/60 p-5" href="/admin/posts">
          Posts
        </Link>
        <Link className="border border-ink/15 bg-white/60 p-5" href="/admin/pages">
          Pages
        </Link>
        <Link className="border border-ink/15 bg-white/60 p-5" href="/admin/dashboard">
          Dashboard
        </Link>
      </div>
    </main>
  );
}
