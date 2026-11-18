import type { NextRequest } from "next/server";
import { confirmMediaUpload } from "@/lib/storage/media-service";
import { readStorageJsonBody, withStorageApiSession } from "@/lib/storage/route-handler";

export async function POST(request: NextRequest) {
  return withStorageApiSession(request, async ({ session, meta }) => {
    const body = await readStorageJsonBody(request);
    return {
      data: await confirmMediaUpload(session, body, meta),
      status: 200,
    };
  });
}
