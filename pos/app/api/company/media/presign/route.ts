import type { NextRequest } from "next/server";
import { presignMediaUpload } from "@/lib/storage/media-service";
import { readStorageJsonBody, withStorageApiSession } from "@/lib/storage/route-handler";

export async function POST(request: NextRequest) {
  return withStorageApiSession(request, async ({ session }) => {
    const body = await readStorageJsonBody(request);
    return {
      data: await presignMediaUpload(session, body),
      status: 200,
    };
  });
}
