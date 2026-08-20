import { createClient } from "@supabase/supabase-js";

const url = import.meta.env.VITE_SUPABASE_URL;
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

export const isSupabaseConfigured = Boolean(url && anonKey && !url.includes("placeholder") && !url.includes("xxxx"));

if (!isSupabaseConfigured) {
  // eslint-disable-next-line no-console
  console.warn(
    "[supabase] VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY가 설정되지 않았어요. .env.example을 .env로 복사해서 값을 채워주세요."
  );
}

// A dummy but well-formed URL keeps createClient from throwing at import time
// when env vars are missing, so the app can render a helpful setup screen
// instead of a blank white page.
export const supabase = createClient(url || "https://placeholder.supabase.co", anonKey || "placeholder-anon-key", {
  auth: {
    persistSession: true, // keeps the session in localStorage — 새로고침/재방문해도 로그인 유지
    autoRefreshToken: true, // 토큰이 만료되기 전에 자동으로 갱신
    detectSessionInUrl: false, // 매직링크를 안 쓰므로 URL 파싱은 꺼둠
  },
});
