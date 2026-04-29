import { NextResponse } from "next/server";

import { rewriteMemoToArsisTone } from "@/lib/gemini/rewrite-to-arsis-tone";
import type {
  RewriteToMasterGuideRequest,
  RewriteToMasterGuideResponse,
} from "@/types/google-docs";

function isValidRequestBody(
  value: unknown,
): value is RewriteToMasterGuideRequest {
  if (!value || typeof value !== "object") {
    return false;
  }

  const candidate = value as Record<string, unknown>;
  return typeof candidate.text === "string";
}

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as unknown;
    if (!isValidRequestBody(body)) {
      const invalidBodyResponse: RewriteToMasterGuideResponse = {
        ok: false,
        error: "Invalid body. Expected: { text: string }",
      };
      return NextResponse.json(invalidBodyResponse, { status: 400 });
    }

    if (body.text.trim().length === 0) {
      const emptyResponse: RewriteToMasterGuideResponse = {
        ok: false,
        error: "テキストが空です。",
      };
      return NextResponse.json(emptyResponse, { status: 400 });
    }

    const result = await rewriteMemoToArsisTone(body.text);
    if (!result.ok) {
      const status = result.error.includes("GEMINI_API_KEY") ? 500 : 502;
      return NextResponse.json(result, { status });
    }

    return NextResponse.json(result, { status: 200 });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Unknown error occurred";
    const response: RewriteToMasterGuideResponse = {
      ok: false,
      error: message,
    };
    return NextResponse.json(response, { status: 500 });
  }
}
