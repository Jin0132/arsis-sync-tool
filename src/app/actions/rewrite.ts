"use server";

import { rewriteMemoToArsisTone } from "@/lib/gemini/rewrite-to-arsis-tone";
import type { RewriteToMasterGuideResponse } from "@/types/google-docs";

export async function rewriteMemoToArsisOfficialTone(
  text: string,
): Promise<RewriteToMasterGuideResponse> {
  return rewriteMemoToArsisTone(text);
}
