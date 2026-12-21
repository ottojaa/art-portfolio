import { redirect } from "next/navigation";
import { auth } from "./config";

export async function requireEditor() {
  const session = await auth();
  const role = session?.user?.role;

  if (role !== "admin" && role !== "editor") {
    redirect("/admin");
  }

  return session;
}
