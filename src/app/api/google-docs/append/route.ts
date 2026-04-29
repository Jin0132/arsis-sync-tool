import { NextResponse } from "next/server";

import { appendTextToGoogleDoc } from "@/lib/google-docs/append-text";
import type {
  AppendGoogleDocTextRequest,
  AppendGoogleDocTextResponse,
} from "@/types/google-docs";

type GeminiGenerateContentResponse = {
  candidates?: Array<{
    content?: {
      parts?: Array<{
        text?: string;
      }>;
    };
  }>;
};

function isValidAppendRequestBody(
  value: unknown,
): value is AppendGoogleDocTextRequest {
  if (!value || typeof value !== "object") {
    return false;
  }

  const candidate = value as Record<string, unknown>;
  return (
    (typeof candidate.documentId === "undefined" ||
      typeof candidate.documentId === "string") &&
    typeof candidate.text === "string"
  );
}

function fallbackSummary(text: string): string {
  const normalized = text.replace(/\s+/g, " ").trim();
  if (!normalized) {
    return "(空文字)";
  }
  return normalized.length > 140
    ? `${normalized.slice(0, 140)}...`
    : normalized;
}

async function summarizeWithGemini(text: string): Promise<string> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return fallbackSummary(text);
  }

  const model = process.env.GEMINI_MODEL ?? "gemini-2.5-flash";
  const prompt =
    "以下はGoogleドキュメントに追記した本文です。変更履歴カードに載せるため、客観的かつ簡潔な日本語で2〜3文に要約してください。\n\n" +
    `---\n${text.trim()}\n---`;

  const response = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        contents: [
          {
            parts: [{ text: prompt }],
          },
        ],
      }),
      cache: "no-store",
    },
  );

  if (!response.ok) {
    return fallbackSummary(text);
  }

  const data = (await response.json()) as GeminiGenerateContentResponse;
  const summary =
    data.candidates?.[0]?.content?.parts
      ?.map((part) => part.text ?? "")
      .join("")
      .trim() ?? "";

  return summary || fallbackSummary(text);
}

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as unknown;

    if (!isValidAppendRequestBody(body)) {
      const invalidBodyResponse: AppendGoogleDocTextResponse = {
        ok: false,
        error: "Invalid body. Expected: { text: string, documentId?: string }",
      };

      return NextResponse.json(invalidBodyResponse, { status: 400 });
    }

    const defaultDocumentId = process.env.GOOGLE_DOC_ID;
    const resolvedDocumentId = body.documentId?.trim() || defaultDocumentId?.trim();

    if (!resolvedDocumentId) {
      const missingConfigResponse: AppendGoogleDocTextResponse = {
        ok: false,
        error: "GOOGLE_DOC_ID is not set and documentId was not provided.",
      };

      return NextResponse.json(missingConfigResponse, { status: 500 });
    }

    const { insertedAtIndex } = await appendTextToGoogleDoc({
      documentId: resolvedDocumentId,
      text: body.text,
    });
    const summary = await summarizeWithGemini(body.text);

    const successResponse: AppendGoogleDocTextResponse = {
      ok: true,
      documentId: resolvedDocumentId,
      insertedTextLength: body.text.length,
      insertedAtIndex,
      summary,
    };

    return NextResponse.json(successResponse, { status: 200 });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Unknown error occurred";

    const errorResponse: AppendGoogleDocTextResponse = {
      ok: false,
      error: message,
    };

    return NextResponse.json(errorResponse, { status: 500 });
  }
}
