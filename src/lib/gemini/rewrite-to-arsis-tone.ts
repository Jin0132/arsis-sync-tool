import type { RewriteToMasterGuideResponse } from "@/types/google-docs";

type GeminiGenerateContentResponse = {
  candidates?: Array<{
    content?: {
      parts?: Array<{
        text?: string;
      }>;
    };
  }>;
};

const ARSIS_REWRITE_INSTRUCTION =
  "以下のメモを、Arsis公式のトーン（客観的、論理的、一人称の排除）に合わせてリライトしてください。" +
  "『マスターガイド』に掲載する品質の文章にしてください。" +
  "出力はMarkdown形式のみとし、前置きや説明文は付けないでください。";

export async function rewriteMemoToArsisTone(
  rawMemo: string,
): Promise<RewriteToMasterGuideResponse> {
  const trimmed = rawMemo.trim();
  if (!trimmed) {
    return { ok: false, error: "テキストが空です。" };
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return { ok: false, error: "GEMINI_API_KEY is not set." };
  }

  const model = process.env.GEMINI_MODEL ?? "gemini-2.5-flash";
  const prompt = `${ARSIS_REWRITE_INSTRUCTION}\n\n---\n${trimmed}\n---`;

  const geminiResponse = await fetch(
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

  if (!geminiResponse.ok) {
    const detail = await geminiResponse.text();
    return {
      ok: false,
      error: `Gemini rewrite failed: ${geminiResponse.status} ${detail}`,
    };
  }

  const data = (await geminiResponse.json()) as GeminiGenerateContentResponse;
  const rewrittenText =
    data.candidates?.[0]?.content?.parts
      ?.map((part) => part.text ?? "")
      .join("")
      .trim() ?? "";

  if (!rewrittenText) {
    return {
      ok: false,
      error: "Gemini returned an empty rewrite result.",
    };
  }

  return { ok: true, rewrittenText };
}
