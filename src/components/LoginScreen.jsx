import React, { useState } from "react";
import { supabase } from "../lib/supabaseClient";

const COLOR = { ink: "#111111", sub: "#8F8F8F", line: "#EEEEEE", red: "#D8302A" };

export default function LoginScreen() {
  const [mode, setMode] = useState("signin"); // 'signin' | 'signup'
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const submit = async (e) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError("");
    setNotice("");

    if (mode === "signin") {
      const { error: err } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });
      setBusy(false);
      if (err) setError(err.message === "Invalid login credentials" ? "이메일 또는 비밀번호가 올바르지 않아요." : err.message);
      // 성공하면 App.jsx의 onAuthStateChange가 감지해서 자동으로 화면 전환돼요.
    } else {
      const { data, error: err } = await supabase.auth.signUp({
        email: email.trim(),
        password,
      });
      setBusy(false);
      if (err) {
        setError(err.message);
        return;
      }
      if (data.session) {
        // 이메일 확인이 꺼져있으면 가입과 동시에 로그인됨 — 별도 처리 불필요.
        return;
      }
      setNotice("가입 확인 메일을 보냈어요. 메일함에서 확인 후 다시 로그인해주세요.");
      setMode("signin");
    }
  };

  return (
    <div
      style={{
        width: "100%",
        maxWidth: 430,
        margin: "0 auto",
        height: "100dvh",
        display: "flex",
        flexDirection: "column",
        justifyContent: "center",
        padding: "0 28px",
        boxSizing: "border-box",
        fontFamily: "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Noto Sans KR', sans-serif",
      }}
    >
      <div style={{ fontSize: 22, fontWeight: 800, color: COLOR.ink, marginBottom: 6 }}>WEEKLY PLANNER</div>
      <div style={{ fontSize: 13, color: COLOR.sub, marginBottom: 28 }}>
        {mode === "signin" ? "이메일과 비밀번호로 로그인해주세요." : "이메일과 비밀번호로 계정을 만들어주세요."}
      </div>

      <form onSubmit={submit} style={{ display: "flex", flexDirection: "column", gap: 12 }}>
        <input
          type="email"
          required
          autoFocus
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="you@example.com"
          autoComplete="email"
          style={inputStyle}
        />
        <input
          type="password"
          required
          minLength={6}
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          placeholder="비밀번호 (6자 이상)"
          autoComplete={mode === "signin" ? "current-password" : "new-password"}
          style={inputStyle}
        />

        {error && <div style={{ fontSize: 12, color: COLOR.red }}>{error}</div>}
        {notice && <div style={{ fontSize: 12, color: COLOR.ink }}>{notice}</div>}

        <button
          type="submit"
          disabled={busy}
          style={{
            background: COLOR.ink,
            color: "#fff",
            border: "none",
            borderRadius: 10,
            padding: "13px 0",
            fontSize: 14,
            fontWeight: 700,
            opacity: busy ? 0.6 : 1,
          }}
        >
          {busy ? "처리 중..." : mode === "signin" ? "로그인" : "회원가입"}
        </button>
      </form>

      <button
        onClick={() => {
          setMode((m) => (m === "signin" ? "signup" : "signin"));
          setError("");
          setNotice("");
        }}
        style={{
          marginTop: 18,
          background: "transparent",
          border: "none",
          fontSize: 13,
          color: COLOR.sub,
          alignSelf: "center",
        }}
      >
        {mode === "signin" ? "계정이 없으신가요? 회원가입" : "이미 계정이 있으신가요? 로그인"}
      </button>
    </div>
  );
}

const inputStyle = {
  width: "100%",
  boxSizing: "border-box",
  border: `1px solid ${COLOR.line}`,
  borderRadius: 8,
  padding: "12px 14px",
  fontSize: 15,
  color: COLOR.ink,
};
