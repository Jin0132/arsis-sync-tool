import { createSign } from "node:crypto";

import type {
  AppendGoogleDocTextRequest,
  GoogleDocsApiDocument,
  GoogleServiceAccountCredentials,
} from "@/types/google-docs";

const GOOGLE_DOCS_SCOPE = "https://www.googleapis.com/auth/documents";
const GOOGLE_DOCS_API_BASE = "https://docs.googleapis.com/v1/documents";

type OAuthTokenResponse = {
  access_token: string;
  token_type: string;
  expires_in: number;
};

function base64UrlEncode(value: string): string {
  return Buffer.from(value)
    .toString("base64")
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/g, "");
}

function createSignedJwt(credentials: GoogleServiceAccountCredentials): string {
  const nowSeconds = Math.floor(Date.now() / 1000);

  const header = {
    alg: "RS256",
    typ: "JWT",
  } as const;

  const claimSet = {
    iss: credentials.client_email,
    scope: GOOGLE_DOCS_SCOPE,
    aud: credentials.token_uri,
    exp: nowSeconds + 3600,
    iat: nowSeconds,
  } as const;

  const encodedHeader = base64UrlEncode(JSON.stringify(header));
  const encodedClaimSet = base64UrlEncode(JSON.stringify(claimSet));
  const signingInput = `${encodedHeader}.${encodedClaimSet}`;

  const signer = createSign("RSA-SHA256");
  signer.update(signingInput);
  signer.end();

  const signature = signer
    .sign(credentials.private_key, "base64")
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/g, "");

  return `${signingInput}.${signature}`;
}

async function getAccessToken(
  credentials: GoogleServiceAccountCredentials,
): Promise<string> {
  const assertion = createSignedJwt(credentials);

  const body = new URLSearchParams({
    grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
    assertion,
  });

  const response = await fetch(credentials.token_uri, {
    method: "POST",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: body.toString(),
  });

  if (!response.ok) {
    const detail = await response.text();
    throw new Error(`OAuth token request failed: ${response.status} ${detail}`);
  }

  const tokenData = (await response.json()) as OAuthTokenResponse;
  return tokenData.access_token;
}

function parseCredentialsFromEnv():
  | GoogleServiceAccountCredentials
  | null {
  const json = process.env.GOOGLE_SERVICE_ACCOUNT_JSON;
  if (!json || json.trim().length === 0) {
    return null;
  }

  try {
    const parsed = JSON.parse(json) as GoogleServiceAccountCredentials;
    return {
      ...parsed,
      private_key: parsed.private_key.replace(/\\n/g, "\n"),
    };
  } catch {
    throw new Error("GOOGLE_SERVICE_ACCOUNT_JSON is not valid JSON.");
  }
}

async function loadCredentials(): Promise<GoogleServiceAccountCredentials> {
  const envCredentials = parseCredentialsFromEnv();
  if (envCredentials) {
    if (envCredentials.type !== "service_account") {
      throw new Error(
        "GOOGLE_SERVICE_ACCOUNT_JSON must contain a service account key.",
      );
    }

    return envCredentials;
  }

  throw new Error(
    "GOOGLE_SERVICE_ACCOUNT_JSON is not set. Configure it in .env.local.",
  );
}

async function getDocumentEndIndex(
  documentId: string,
  accessToken: string,
): Promise<number> {
  const response = await fetch(
    `${GOOGLE_DOCS_API_BASE}/${encodeURIComponent(documentId)}`,
    {
      method: "GET",
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
      cache: "no-store",
    },
  );

  if (!response.ok) {
    const detail = await response.text();
    throw new Error(`Failed to fetch document: ${response.status} ${detail}`);
  }

  const document = (await response.json()) as GoogleDocsApiDocument;
  const content = document.body?.content ?? [];
  const lastContent = content[content.length - 1];
  const endIndex = lastContent?.endIndex;

  if (typeof endIndex !== "number" || endIndex <= 1) {
    throw new Error("Could not determine document end index.");
  }

  return endIndex - 1;
}

export async function appendTextToGoogleDoc(
  input: AppendGoogleDocTextRequest,
): Promise<{ insertedAtIndex: number }> {
  if (!input.documentId.trim()) {
    throw new Error("documentId is required.");
  }

  if (!input.text) {
    throw new Error("text is required.");
  }

  const credentials = await loadCredentials();
  const accessToken = await getAccessToken(credentials);
  const index = await getDocumentEndIndex(input.documentId, accessToken);

  const response = await fetch(
    `${GOOGLE_DOCS_API_BASE}/${encodeURIComponent(input.documentId)}:batchUpdate`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        requests: [
          {
            insertText: {
              location: {
                index,
              },
              text: input.text,
            },
          },
        ],
      }),
      cache: "no-store",
    },
  );

  if (!response.ok) {
    const detail = await response.text();
    throw new Error(`Failed to append text: ${response.status} ${detail}`);
  }

  return { insertedAtIndex: index };
}
