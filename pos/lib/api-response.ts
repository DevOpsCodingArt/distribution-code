import { NextResponse } from "next/server";

export interface ApiMeta {
  timestamp: string;
  tenantSlug?: string;
  requestId?: string;
}

export interface ApiEnvelope<T> {
  success: boolean;
  data: T | null;
  error: {
    code: string;
    message: string;
  } | null;
  meta: ApiMeta;
}

export function apiSuccess<T>(
  data: T,
  status = 200,
  tenantSlug?: string
): NextResponse<ApiEnvelope<T>> {
  return NextResponse.json(
    {
      success: true,
      data,
      error: null,
      meta: {
        timestamp: new Date().toISOString(),
        tenantSlug,
      },
    },
    { status }
  );
}

export function apiError(
  code: string,
  message: string,
  status = 400,
  tenantSlug?: string
): NextResponse<ApiEnvelope<null>> {
  return NextResponse.json(
    {
      success: false,
      data: null,
      error: { code, message },
      meta: {
        timestamp: new Date().toISOString(),
        tenantSlug,
      },
    },
    { status }
  );
}
