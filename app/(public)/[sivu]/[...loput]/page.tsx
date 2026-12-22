import { notFound } from "next/navigation";
import { publicPage } from "@/lib/auth/guard";

// Any deeper address under a page is not a page: the site's own 404, inside its frame.
export default publicPage(async () => notFound());
