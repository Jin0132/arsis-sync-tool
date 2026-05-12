"use client";

import { useMemo, useState } from "react";

import type {
  AppendGoogleDocTextResponse,
  RewriteToMasterGuideResponse,
} from "@/types/google-docs";

export default function Home() {
  const [text, setText] = useState("");
  const [previewText, setPreviewText] = useState<string | null>(null);
  const [isRewriting, setIsRewriting] = useState(false);
  const [isSyncing, setIsSyncing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [summary, setSummary] = useState<string | null>(null);

  const isAiPolishDisabled = useMemo(() => {
    return isRewriting || isSyncing || text.trim().length === 0;
  }, [isRewriting, isSyncing, text]);

  const isConfirmDisabled = useMemo(() => {
    return isRewriting || isSyncing || !previewText?.trim();
  }, [isRewriting, isSyncing, previewText]);

  async function handleAiPolish() {
    setError(null);
    setSummary(null);
    setPreviewText(null);
    setIsRewriting(true);

    try {
      const response = await fetch("/api/rewrite", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ text }),
      });

      const payload = (await response.json()) as RewriteToMasterGuideResponse;

      if (!response.ok || !payload.ok) {
        const message = payload.ok
          ? "AI整形に失敗しました。"
          : payload.error;
        throw new Error(message);
      }

      setPreviewText(payload.rewrittenText);
    } catch (submitError) {
      const message =
        submitError instanceof Error
          ? submitError.message
          : "予期しないエラーが発生しました。";
      setError(message);
    } finally {
      setIsRewriting(false);
    }
  }

  async function handleConfirmSync() {
    if (!previewText?.trim()) {
      return;
    }

    setError(null);
    setSummary(null);
    setIsSyncing(true);

    try {
      const response = await fetch("/api/google-docs/append", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          text: previewText,
        }),
      });

      const payload = (await response.json()) as AppendGoogleDocTextResponse;
      if (!response.ok || !payload.ok) {
        const message = payload.ok
          ? "ドキュメント更新に失敗しました。"
          : payload.error;
        throw new Error(message);
      }

      setSummary(payload.summary);
      setText("");
      setPreviewText(null);
    } catch (syncError) {
      const message =
        syncError instanceof Error
          ? syncError.message
          : "予期しないエラーが発生しました。";
      setError(message);
    } finally {
      setIsSyncing(false);
    }
  }

  return (
    <main className="mx-auto flex min-h-screen w-full max-w-3xl items-center px-6 py-12">
      <section className="w-full rounded-2xl border border-white/20 bg-white/5 p-6 shadow-[0_0_40px_rgba(255,255,255,0.04)] backdrop-blur">
        <header className="mb-8 space-y-2">
          <p className="text-xs uppercase tracking-[0.24em] text-red">ARSIS</p>
          <h1 className="text-3xl font-semibold">Arsis Sync Dashboard</h1>
          <p className="text-sm text-white/70">
            メモを入力し、AIで整形してからマスターガイドへ同期します。
          </p>
        </header>

        <div className="space-y-5">
          <label className="block space-y-2">
            <span className="text-sm text-white/80">追記内容（下書き）</span>
            <textarea
              value={text}
              onChange={(event) => setText(event.target.value)}
              rows={10}
              placeholder="ここに追記したいメモを入力"
              className="w-full resize-y rounded-xl border border-white/25 bg-black px-4 py-3 text-sm text-white outline-none transition focus:border-red"
            />
          </label>

          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              onClick={handleAiPolish}
              disabled={isAiPolishDisabled}
              className="inline-flex h-11 items-center justify-center gap-2 rounded-xl border border-white/30 bg-black px-5 text-sm font-medium text-white transition duration-300 hover:border-red hover:text-white hover:shadow-[0_0_20px_rgba(255,36,0,0.35)] disabled:cursor-not-allowed disabled:border-white/15 disabled:text-white/40 disabled:hover:shadow-none"
            >
              {isRewriting ? (
                <>
                  <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/50 border-t-white" />
                  AI整形中...
                </>
              ) : (
                "AIで文章を整える"
              )}
            </button>
          </div>
        </div>

        {previewText ? (
          <div
            className="mt-6 rounded-xl border border-red bg-black/80 px-4 py-4 shadow-[0_0_24px_rgba(255,36,0,0.22)] ring-1 ring-red/40"
            aria-live="polite"
          >
            <p className="text-xs uppercase tracking-[0.2em] text-red/90">
              AIによる提案（プレビュー）
            </p>
            <p className="mt-1 text-xs text-white/55">
              内容を確認し、必要に応じてその場で編集できます。
            </p>
            <textarea
              value={previewText}
              onChange={(event) => setPreviewText(event.target.value)}
              rows={10}
              className="mt-3 w-full resize-y rounded-lg border border-red/60 bg-white/[0.04] px-3 py-2 text-sm text-white outline-none transition focus:border-red focus:shadow-[0_0_16px_rgba(255,36,0,0.2)]"
            />
            <div className="mt-4">
              <button
                type="button"
                onClick={handleConfirmSync}
                disabled={isConfirmDisabled}
                className="inline-flex h-11 items-center justify-center gap-2 rounded-xl border border-red bg-black px-5 text-sm font-medium text-white transition duration-300 hover:bg-red hover:shadow-[0_0_28px_rgba(255,36,0,0.6)] disabled:cursor-not-allowed disabled:border-white/20 disabled:text-white/50 disabled:hover:bg-black disabled:hover:shadow-none"
              >
                {isSyncing ? (
                  <>
                    <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/50 border-t-white" />
                    同期中...
                  </>
                ) : (
                  "この内容で同期する"
                )}
              </button>
            </div>
          </div>
        ) : null}

        {error ? (
          <p className="mt-5 rounded-lg border border-red bg-red/15 px-4 py-3 text-sm text-red">
            {error}
          </p>
        ) : null}

        {summary ? (
          <div className="mt-5 rounded-xl border border-white/25 bg-black/80 px-4 py-4">
            <p className="text-xs uppercase tracking-[0.2em] text-white/60">
              変更履歴（Diff）
            </p>
            <p className="mt-2 text-sm text-white">
              同期が完了しました。マスターガイド v4.0 に以下の項目が追加されました：
            </p>
            <p className="mt-2 rounded-md border border-white/20 bg-white/5 px-3 py-2 text-sm text-white">
              {summary}
            </p>
          </div>
        ) : null}
      </section>
    </main>
  );
}
