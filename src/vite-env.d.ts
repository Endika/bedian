/// <reference types="vite/client" />

declare const __APP_VERSION__: string;

interface ImportMetaEnv {
  readonly VITE_SUPABASE_URL?: string;
  readonly VITE_SUPABASE_ANON_KEY?: string;
  readonly VITE_TURNSTILE_SITE_KEY?: string;
  readonly VITE_GOOGLE_AUTH?: string;
  readonly VITE_POSTHOG_KEY?: string;
  readonly VITE_GM?: string;
  readonly VITE_GM_BRIDGE_URL?: string;
}
