// Every entry point of the app goes through one of these wrappers, and tests/entry-points.test.ts checks that it
// does: the CMS ones check the session on the server, inside the page, action or route itself. The public ones
// change nothing; they make "this is public" an explicit, reviewable choice.
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { isSameOrigin } from "@/lib/request";
import { findSession, SESSION_COOKIE, type Session } from "./sessions";

export const SIGN_IN_PATH = "/hallinta/kirjaudu";

export async function currentSession(): Promise<Session | null> {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  return findSession(db(), token);
}

export async function requireSession(): Promise<Session> {
  const session = await currentSession();
  if (!session) redirect(SIGN_IN_PATH);
  return session;
}

interface PageProps {
  params: Promise<Record<string, string | string[] | undefined>>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

export type CmsPageProps = PageProps & { session: Session };

/** A CMS page: renders only for a signed-in session, otherwise goes to the sign-in page. */
export function cmsPage(render: (props: CmsPageProps) => Promise<React.ReactNode>) {
  return async function CmsPage(props: PageProps) {
    const session = await requireSession();
    return render({ ...props, session });
  };
}

/** A CMS layout: renders only for a signed-in session. (Its pages check too; a layout alone is not enough.) */
export function cmsLayout(render: (props: { children: React.ReactNode; session: Session }) => Promise<React.ReactNode>) {
  return async function CmsLayout(props: { children: React.ReactNode }) {
    const session = await requireSession();
    return render({ ...props, session });
  };
}

/** A CMS server action: runs only for a signed-in session. */
export function cmsAction<Args extends unknown[], Result>(action: (session: Session, ...args: Args) => Promise<Result>) {
  return async (...args: Args): Promise<Result> => {
    const session = await requireSession();
    return action(session, ...args);
  };
}

type RouteContext = { params: Promise<Record<string, string>> };

/** A CMS route handler: 401 without a session, 403 for a state-changing request from another site. */
export function cmsRoute(handler: (request: Request, context: RouteContext, session: Session) => Promise<Response>) {
  return async (request: Request, context: RouteContext): Promise<Response> => {
    const session = await currentSession();
    if (!session) return Response.json({ error: "unauthorized" }, { status: 401 });
    if (request.method !== "GET" && request.method !== "HEAD" && !isSameOrigin(request)) {
      return Response.json({ error: "forbidden" }, { status: 403 });
    }
    return handler(request, context, session);
  };
}

export function publicPage<Props>(render: (props: Props) => Promise<React.ReactNode>) {
  return render;
}

export function publicAction<Args extends unknown[], Result>(action: (...args: Args) => Promise<Result>) {
  return action;
}

export function publicRoute(handler: (request: Request, context: RouteContext) => Promise<Response>) {
  return handler;
}
