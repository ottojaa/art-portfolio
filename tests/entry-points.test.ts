// Every way into the app (page, layout of the CMS, route handler, server action) must say who may use it, by
// going through a wrapper from lib/auth/guard.ts; in the CMS that wrapper must check the session. This test reads
// every file under app/ and fails on an entry point that doesn't, so a new page or action can't forget it.
import { promises as fs } from "node:fs";
import path from "node:path";
import ts from "typescript";
import { describe, expect, it, vi } from "vitest";

const APP = path.join(process.cwd(), "app");
const CMS_AREAS = ["app/hallinta/", "app/api/hallinta/"];
/** The CMS's only public entry points: the sign-in page and the sign-in action. */
const PUBLIC_IN_CMS = new Set(["app/hallinta/kirjaudu/page.tsx", "app/hallinta/_actions/auth.ts#signInAction"]);
const HTTP_METHODS = new Set(["GET", "HEAD", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"]);

const isCms = (file: string) => CMS_AREAS.some((area) => file.startsWith(area));

function wrapperOf(node: ts.Node | undefined): string | undefined {
  if (node && ts.isCallExpression(node) && ts.isIdentifier(node.expression)) return node.expression.text;
  return undefined;
}

function hasUseServer(statements: ts.NodeArray<ts.Statement>) {
  return statements.some(
    (s) => ts.isExpressionStatement(s) && ts.isStringLiteral(s.expression) && s.expression.text === "use server"
  );
}

/** Problems with one source file's entry points; empty when every entry point is wrapped as it should be. */
export function checkEntryPoints(file: string, source: string): string[] {
  const sf = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true, file.endsWith("x") ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  const base = path.basename(file);
  const problems: string[] = [];
  const cms = isCms(file);
  const allowedPublic = (name?: string) => PUBLIC_IN_CMS.has(name ? `${file}#${name}` : file);
  const want = (kind: "Page" | "Layout" | "Route" | "Action", wrapper: string | undefined, what: string, name?: string) => {
    const ok = cms && !allowedPublic(name) ? wrapper === `cms${kind}` : wrapper === `cms${kind}` || wrapper === `public${kind}`;
    if (!ok) problems.push(`${file}: ${what} is not wrapped in ${cms && !allowedPublic(name) ? `cms${kind}` : `cms${kind} or public${kind}`}`);
  };
  const isUseServerFile = hasUseServer(sf.statements);

  for (const statement of sf.statements) {
    const exported = ts.canHaveModifiers(statement) && ts.getModifiers(statement)?.some((m) => m.kind === ts.SyntaxKind.ExportKeyword);
    const isDefault = ts.canHaveModifiers(statement) && ts.getModifiers(statement)?.some((m) => m.kind === ts.SyntaxKind.DefaultKeyword);
    if (ts.isExportAssignment(statement) && (base === "page.tsx" || base === "layout.tsx")) {
      if (base === "page.tsx") want("Page", wrapperOf(statement.expression), "the page");
      else if (cms) want("Layout", wrapperOf(statement.expression), "the layout");
      continue;
    }
    if (exported && isDefault && (base === "page.tsx" || (base === "layout.tsx" && cms))) {
      problems.push(`${file}: the default export must be a wrapped expression, not a declaration`);
      continue;
    }
    if (!exported) continue;
    if (ts.isFunctionDeclaration(statement)) {
      const name = statement.name?.text ?? "default";
      if (isUseServerFile) problems.push(`${file}: server action ${name} is a bare function; wrap it in cmsAction or publicAction`);
      if (base === "route.ts" && HTTP_METHODS.has(name)) problems.push(`${file}: ${name} is a bare function; wrap it in cmsRoute or publicRoute`);
    }
    if (ts.isVariableStatement(statement)) {
      for (const declaration of statement.declarationList.declarations) {
        const name = declaration.name.getText(sf);
        if (isUseServerFile) want("Action", wrapperOf(declaration.initializer), `server action ${name}`, name);
        else if (base === "route.ts" && HTTP_METHODS.has(name)) want("Route", wrapperOf(declaration.initializer), name);
      }
    }
  }

  // A "use server" inside a function body would make an action that no wrapper guards.
  const visit = (node: ts.Node) => {
    if (ts.isBlock(node) && node.parent && ts.isFunctionLike(node.parent) && hasUseServer(node.statements)) {
      problems.push(`${file}: inline "use server" function; put actions in a "use server" file and wrap them`);
    }
    ts.forEachChild(node, visit);
  };
  visit(sf);
  return problems;
}

async function sourceFiles(dir: string): Promise<string[]> {
  const entries = await fs.readdir(dir, { recursive: true, withFileTypes: true });
  return entries
    .filter((e) => e.isFile() && /\.(ts|tsx)$/.test(e.name))
    .map((e) => path.relative(process.cwd(), path.join(e.parentPath, e.name)).split(path.sep).join("/"));
}

describe("entry points", () => {
  it("every page, CMS layout, route and server action is wrapped, and CMS ones check the session", async () => {
    const files = await sourceFiles(APP);
    const problems: string[] = [];
    let checked = 0;
    for (const file of files) {
      const source = await fs.readFile(file, "utf8");
      const base = path.basename(file);
      if (base === "page.tsx" || base === "route.ts" || (base === "layout.tsx" && isCms(file)) || source.includes("use server")) checked++;
      problems.push(...checkEntryPoints(file, source));
    }
    expect(problems).toEqual([]);
    expect(checked).toBeGreaterThan(15);
  });

  it("catches an entry point that forgets", () => {
    expect(checkEntryPoints("app/hallinta/(suojattu)/uusi/page.tsx", "export default async function Page() { return null; }")).toHaveLength(1);
    expect(checkEntryPoints("app/hallinta/(suojattu)/uusi/page.tsx", "export default publicPage(async () => null);")).toHaveLength(1);
    expect(checkEntryPoints("app/api/hallinta/x/route.ts", "export async function POST() { return new Response(); }")).toHaveLength(1);
    expect(checkEntryPoints("app/api/hallinta/x/route.ts", "export const POST = publicRoute(async () => new Response());")).toHaveLength(1);
    expect(checkEntryPoints("app/hallinta/_actions/x.ts", '"use server";\nexport async function erase() {}')).toHaveLength(1);
    expect(checkEntryPoints("app/hallinta/_actions/x.ts", '"use server";\nexport const erase = publicAction(async () => {});')).toHaveLength(1);
    expect(checkEntryPoints("app/(public)/x/page.tsx", 'export default publicPage(async () => { async function a() { "use server"; } return null; });')).toHaveLength(1);
    expect(checkEntryPoints("app/hallinta/_actions/x.ts", '"use server";\nexport const ok = cmsAction(async () => {});')).toEqual([]);
  });
});

// The wrappers themselves: without a session, nothing runs.
const jar = { token: undefined as string | undefined };
vi.mock("next/headers", () => ({
  cookies: async () => ({ get: () => (jar.token ? { value: jar.token } : undefined) })
}));
vi.mock("next/navigation", () => ({
  redirect: (to: string) => {
    throw new Error(`redirect:${to}`);
  }
}));

describe("the CMS wrappers", () => {
  it("refuse without a session and run with one", async () => {
    const { setupTestEnvironment, makeUser } = await import("./helpers");
    const { cmsAction, cmsPage, cmsRoute } = await import("@/lib/auth/guard");
    const { signIn } = await import("@/lib/auth/sign-in");
    const env = await setupTestEnvironment();
    try {
      let ran = 0;
      const action = cmsAction(async () => void ran++);
      const page = cmsPage(async () => (ran++, null));
      const route = cmsRoute(async () => (ran++, new Response("ok")));
      const request = (method: string, origin?: string) =>
        new Request("http://localhost/api/hallinta/x", { method, headers: { host: "localhost", ...(origin ? { origin } : {}) } });

      jar.token = undefined;
      await expect(action()).rejects.toThrow("redirect:/hallinta/kirjaudu");
      await expect(page({ params: Promise.resolve({}), searchParams: Promise.resolve({}) })).rejects.toThrow("redirect:/hallinta/kirjaudu");
      expect((await route(request("POST", "http://localhost"), { params: Promise.resolve({}) })).status).toBe(401);
      jar.token = "forged";
      expect((await route(request("GET"), { params: Promise.resolve({}) })).status).toBe(401);
      expect(ran).toBe(0);

      await makeUser(env.db);
      const result = await signIn(env.db, { username: "taiteilija", password: "oikea-salasana-123", ip: "1", deviceToken: undefined, userAgent: null });
      if (!result.ok) throw new Error("sign-in failed");
      jar.token = result.sessionToken;
      await action();
      await page({ params: Promise.resolve({}), searchParams: Promise.resolve({}) });
      expect((await route(request("POST", "http://localhost"), { params: Promise.resolve({}) })).status).toBe(200);
      // A signed-in browser tricked into posting from another site is refused.
      expect((await route(request("POST", "https://elsewhere.example"), { params: Promise.resolve({}) })).status).toBe(403);
      expect(ran).toBe(3);
    } finally {
      await env.teardown();
    }
  });
});
