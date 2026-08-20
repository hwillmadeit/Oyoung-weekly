# Weekly Planner — Supabase 연동 버전

지난 단계까지 만든 UI(3일 스와이프 뷰, 롱프레스 편집, 드래그 리스케줄 등)는 그대로고,
mock data 대신 실제 Supabase DB + 로그인이 붙어 있습니다.

## 1. Supabase 프로젝트 만들기

1. [supabase.com](https://supabase.com) → New project
2. 프로젝트 생성 후 **SQL Editor**로 이동해서 `supabase/schema.sql` 내용을 통째로 붙여넣고 실행
   → `schedules`, `todos`, `memos` 테이블 + RLS 정책이 한 번에 세팅됩니다.
3. **Authentication → Providers → Email**에서 "Confirm email"을 꺼두면, 회원가입 즉시 로그인되고
   확인 메일을 기다릴 필요가 없어요 (개인용이면 꺼두는 걸 추천). 켜두면 가입 후 메일 인증을 해야
   로그인이 가능해요.
4. **Settings → API**에서 `Project URL`과 `anon public` 키를 복사해두세요.

## 2. 로컬 실행

```bash
npm install
cp .env.example .env
# .env를 열어 방금 복사한 URL / anon key를 채워넣기
npm run dev
```

브라우저에서 `http://localhost:5173` 접속 → 이메일 입력 → 메일함에서 로그인 링크 클릭.

## 3. 폴더 구조

```
src/
  main.jsx              앱 진입점
  App.jsx                로그인 여부 확인 → 로그인 화면 또는 Planner 렌더
  Planner.jsx             기존 UI 전체 (Week/Plan/Memo/Me) + Supabase 연동
  components/
    LoginScreen.jsx       이메일+비밀번호 로그인/회원가입 화면
  lib/
    supabaseClient.js     Supabase 클라이언트 생성
    api.js                모든 CRUD 함수 (일정/할일/메모)
supabase/
  schema.sql              테이블 + RLS 정책
```

## 4. 배포 (Vercel 기준)

1. 이 폴더를 GitHub 레포로 올리기
2. [vercel.com](https://vercel.com) → New Project → 레포 선택
3. Framework Preset: **Vite** 자동 인식
4. **Environment Variables**에 `.env`에 넣었던 `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` 그대로 등록
5. Deploy

Netlify를 쓴다면 빌드 커맨드 `npm run build`, 퍼블리시 디렉터리 `dist`로 동일하게 설정하면 됩니다.

## 5. 다음 단계 (아직 안 한 것)

- **PWA 매니페스트** — `public/manifest.json` + 아이콘 세트를 추가하고 `index.html`에 `<link rel="manifest">`를 연결하면 "홈 화면에 추가"가 가능해져요.
- **로딩/오프라인 처리** — 지금은 최초 fetch가 끝나기 전엔 빈 화면이 보여요. 스켈레톤이나 스피너를 추가하면 좋아요.
- **실기기 테스트** — 스와이프·롱프레스·드래그 제스처는 iOS Safari / Android Chrome에서 직접 한 번씩 확인해보세요.
- **넓은 날짜 범위** — 지금은 오늘 기준 -30일~+60일만 불러와요. 그 밖의 날짜로 이동하면 비어 보이니, 필요하면 `Planner.jsx`의 `fetchRangeAsDataMap` 호출 범위를 넓히거나 windowStart가 바뀔 때마다 필요한 구간만 추가로 fetch하도록 바꿔주세요.

## 보안 체크리스트

- ✅ `schema.sql`에 RLS가 걸려 있어서 로그인한 유저는 자기 데이터만 보고 씁니다.
- ✅ `.env`는 `.gitignore`에 포함되어 있어 커밋되지 않아요.
- ⚠️ `anon key`는 브라우저에 노출되는 게 정상입니다 (RLS가 실제 방어선). 반대로 **service_role key는 절대 프론트엔드 코드/커밋에 넣지 마세요.**
- ⚠️ 이메일+비밀번호 로그인만 쓰므로 Redirect URL 설정은 필요 없어요. 나중에 매직링크나 소셜 로그인을 추가하면 그때 Authentication → URL Configuration에서 배포 도메인을 등록해주세요.
- ✅ 로그인 세션은 브라우저 localStorage에 저장돼서(`persistSession: true`), 새로고침하거나 앱을 다시 열어도 로그인이 유지돼요. 토큰도 자동으로 갱신됩니다.
