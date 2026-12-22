import { NextResponse, type NextRequest } from "next/server";
import { SESSION_COOKIE, SESSION_DAYS } from "@/lib/auth/sessions";
import { searchVisible } from "@/lib/search-visibility";

// Runs before every request (Node.js runtime). It authorises nothing: every CMS page, action and route checks the
// session itself. It only adds the noindex header while the site is hidden, and keeps the CMS cookie's lifetime in
// step with the session's, which the server renews on use.
export async function proxy(request: NextRequest) {
  const response = NextResponse.next();
  const cms = request.nextUrl.pathname.startsWith("/hallinta") || request.nextUrl.pathname.startsWith("/api/hallinta");
  if (cms || !(await searchVisible())) response.headers.set("X-Robots-Tag", "noindex, nofollow");
  const session = request.cookies.get(SESSION_COOKIE)?.value;
  if (cms && session) {
    response.cookies.set(SESSION_COOKIE, session, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      maxAge: SESSION_DAYS * 24 * 60 * 60,
      path: "/"
    });
  }
  return response;
}

export const config = {
  // Everything, the built files and pictures included.
  matcher: "/:path*"
};
