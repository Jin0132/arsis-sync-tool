export type GoogleServiceAccountCredentials = {
  type: "service_account";
  project_id: string;
  private_key_id: string;
  private_key: string;
  client_email: string;
  client_id: string;
  auth_uri: string;
  token_uri: string;
  auth_provider_x509_cert_url: string;
  client_x509_cert_url: string;
  universe_domain?: string;
};

export type AppendGoogleDocTextRequest = {
  documentId?: string;
  text: string;
};

export type AppendGoogleDocTextSuccessResponse = {
  ok: true;
  documentId: string;
  insertedTextLength: number;
  insertedAtIndex: number;
  summary: string;
};

export type AppendGoogleDocTextErrorResponse = {
  ok: false;
  error: string;
};

export type AppendGoogleDocTextResponse =
  | AppendGoogleDocTextSuccessResponse
  | AppendGoogleDocTextErrorResponse;

export type RewriteToMasterGuideRequest = {
  text: string;
};

export type RewriteToMasterGuideSuccessResponse = {
  ok: true;
  rewrittenText: string;
};

export type RewriteToMasterGuideErrorResponse = {
  ok: false;
  error: string;
};

export type RewriteToMasterGuideResponse =
  | RewriteToMasterGuideSuccessResponse
  | RewriteToMasterGuideErrorResponse;

export type GoogleDocsApiDocument = {
  body?: {
    content?: Array<{
      endIndex?: number;
    }>;
  };
};
