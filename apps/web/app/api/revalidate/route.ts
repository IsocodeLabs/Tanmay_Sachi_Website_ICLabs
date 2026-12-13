import { revalidatePath, revalidateTag } from "next/cache";
import { isPublicPath, secretMatches } from "@/lib/revalidate";

/*
 * The background worker posts one queued path at a time here (TDD §8.7): a page
 * refresh after a staleness sweep. Any status but 200 leaves the row queued.
 */
export async function POST(request: Request) {
  if (!secretMatches(request.headers.get("x-revalidate-secret"), process.env.REVALIDATE_SECRET)) return new Response(null, { status: 401 });
  const body = (await request.json().catch(() => null)) as { path?: unknown } | null;
  const path = body?.path;
  if (!isPublicPath(path)) return new Response(null, { status: 400 });
  // Scheme data is cached under this tag (lib/content), apart from the page itself.
  if (path.split("/")[2] === "schemes") revalidateTag("schemes");
  revalidatePath(path);
  return new Response(null, { status: 200 });
}
