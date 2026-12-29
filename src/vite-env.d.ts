/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_SUPABASE_URL: string;
  readonly VITE_SUPABASE_ANON_KEY: string;
  readonly VITE_COLLEGE_CODE: string;
  readonly VITE_COLLEGE_NAME: string;
  readonly VITE_APP_ENV: "development" | "staging" | "production";
  readonly VITE_ENABLE_DEMO_LOGINS: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
