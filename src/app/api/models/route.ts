import { listModelPosts } from "@/lib/db";
export const runtime = "nodejs";

export async function GET() {
  return Response.json({ models: listModelPosts(50) });
}
