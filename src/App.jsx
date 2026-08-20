import React, { useEffect, useState } from "react";
import { supabase, isSupabaseConfigured } from "./lib/supabaseClient";
import LoginScreen from "./components/LoginScreen.jsx";
import Planner from "./Planner.jsx";

function SetupNeededScreen() {
  return (
    <div
      style={{
        maxWidth: 430,
        margin: "0 auto",
        height: "100dvh",
        display: "flex",
        flexDirection: "column",
        justifyContent: "center",
        padding: "0 28px",
        boxSizing: "border-box",
        fontFamily: "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif",
        color: "#111111",
      }}
    >
      <div style={{ fontSize: 18, fontWeight: 800, marginBottom: 10 }}>환경변수가 아직 설정 안 됐어요</div>
      <div style={{ fontSize: 13.5, color: "#555", lineHeight: 1.7 }}>
        프로젝트 루트에 <code>.env</code> 파일이 없거나 값이 비어있어요.
        <br />
        <br />
        1. <code>.env.example</code>을 복사해서 <code>.env</code>로 만들기
        <br />
        2. Supabase 대시보드 → Settings → API 에서 URL / anon key 복사해서 채우기
        <br />
        3. 터미널에서 <code>npm run dev</code> 다시 시작 (Vite는 .env 변경 후 재시작해야 반영돼요)
      </div>
    </div>
  );
}

export default function App() {
  const [session, setSession] = useState(undefined); // undefined = loading, null = signed out

  useEffect(() => {
    if (!isSupabaseConfigured) return;
    supabase.auth.getSession().then(({ data }) => setSession(data.session));
    const { data: sub } = supabase.auth.onAuthStateChange((_event, newSession) => {
      setSession(newSession);
    });
    return () => sub.subscription.unsubscribe();
  }, []);

  if (!isSupabaseConfigured) return <SetupNeededScreen />;

  if (session === undefined) {
    return (
      <div
        style={{
          height: "100dvh",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          fontFamily: "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif",
          color: "#8F8F8F",
          fontSize: 13,
        }}
      >
        불러오는 중...
      </div>
    );
  }

  if (!session) return <LoginScreen />;

  return <Planner user={session.user} onSignOut={() => supabase.auth.signOut()} />;
}
