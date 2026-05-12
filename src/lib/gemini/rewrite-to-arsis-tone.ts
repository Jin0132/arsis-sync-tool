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

type GeminiAttemptOutcome =
  | { kind: "success"; text: string }
  | { kind: "retryable"; status: number; detail: string }
  | { kind: "fatal"; status: number; detail: string };

const ARSIS_REWRITE_INSTRUCTION =
  "以下のメモを、Arsis公式のトーン（客観的、論理的、一人称の排除）に合わせてリライトしてください。" +
  "『マスターガイド』に掲載する品質の文章にしてください。" +
  "出力はMarkdown形式のみとし、前置きや説明文は付けないでください。";

const FALLBACK_MODELS = [
  "gemini-2.5-flash",
  "gemini-2.5-flash-lite",
  "gemini-2.0-flash",
];

const RETRYABLE_STATUSES = new Set([429, 500, 502, 503, 504]);
const MAX_RETRIES_PER_MODEL = 2;

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function buildModelOrder(): string[] {
  const configured = process.env.GEMINI_MODEL;
  const order = [...FALLBACK_MODELS];
  if (configured && !order.includes(configured)) {
    order.unshift(configured);
  } else if (configured) {
    const index = order.indexOf(configured);
    if (index > 0) {
      order.splice(index, 1);
      order.unshift(configured);
    }
  }
  return order;
}

async function callGemini(
  model: string,
  apiKey: string,
  prompt: string,
): Promise<GeminiAttemptOutcome> {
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
    const detail = await response.text();
    if (RETRYABLE_STATUSES.has(response.status)) {
      return { kind: "retryable", status: response.status, detail };
    }
    return { kind: "fatal", status: response.status, detail };
  }

  const data = (await response.json()) as GeminiGenerateContentResponse;
  const text =
    data.candidates?.[0]?.content?.parts
      ?.map((part) => part.text ?? "")
      .join("")
      .trim() ?? "";

  if (!text) {
    return {
      kind: "retryable",
      status: 200,
      detail: "Gemini returned an empty rewrite result.",
    };
  }

  return { kind: "success", text };
}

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

  const prompt = `${ARSIS_REWRITE_INSTRUCTION}\n\n---\n${trimmed}\n---`;
  const models = buildModelOrder();
  let lastFailure: GeminiAttemptOutcome | null = null;

  for (const model of models) {
    for (let attempt = 0; attempt <= MAX_RETRIES_PER_MODEL; attempt += 1) {
      const outcome = await callGemini(model, apiKey, prompt);

      if (outcome.kind === "success") {
        return { ok: true, rewrittenText: outcome.text };
      }

      lastFailure = outcome;

      if (outcome.kind === "fatal") {
        break;
      }

      if (attempt < MAX_RETRIES_PER_MODEL) {
        const backoffMs = 600 * 2 ** attempt + Math.floor(Math.random() * 200);
        await sleep(backoffMs);
      }
    }
  }

  if (lastFailure?.kind === "retryable" && lastFailure.status === 503) {
    return {
      ok: false,
      error:
        "Gemini が現在混雑しています（503 UNAVAILABLE）。少し時間をおいてから再度お試しください。",
    };
  }

  if (lastFailure?.kind === "retryable" && lastFailure.status === 429) {
    return {
      ok: false,
      error:
        "Gemini のレート制限に達しました（429）。少し時間をおいてから再度お試しください。",
    };
  }

  if (lastFailure) {
    return {
      ok: false,
      error: `Gemini rewrite failed: ${lastFailure.status} ${lastFailure.detail}`,
    };
  }

  return { ok: false, error: "Gemini rewrite failed with unknown reason." };
}
