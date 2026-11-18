import type { NextRequest } from "next/server";
import { deleteMediaObjectForSession } from "@/lib/storage/media-service";
import { withStorageApiSession } from "@/lib/storage/route-handler";
import { StorageDomainError } from "@/lib/storage/types";

export async function DELETE(request: NextRequest) {
  return withStorageApiSession(request, async ({ session }) => {
    const queryKey = request.nextUrl.searchParams.get("key") ?? "";
    let targetKey = queryKey.trim();
    if (!targetKey) {
      const body = (await request.json().catch(() => null)) as { key?: string; objectKey?: string } | null;
      targetKey = (body?.objectKey ?? body?.key ?? "").trim();
    }
    if (!targetKey) {
      throw new StorageDomainError("VALIDATION_ERROR", "Media key is required for deletion.", 400);
    }
    return {
      data: await deleteMediaObjectForSession(session, targetKey),
      status: 200,
    };
  });
}
