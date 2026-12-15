<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

## 전역 앱 보호 및 아키텍처 절대 규칙

상업 배포·허브 보안을 위해 아래를 **항상** 지킨다. 위반 코드를 새로 넣지 말고, 발견하면 서버 쪽으로 옮긴다.

1. **클라이언트 금지**  
   브라우저·`"use client"`·Capacitor 웹뷰 번들에 넣지 않는다:  
   AI 시스템/도구 프롬프트, 업무 범위 가드 전문, 수집 프리셋·전략 상수, API 비밀키, Secret env 이름 목록·미설정 힌트, 서비스 롤 로직.  
   허용: `NEXT_PUBLIC_*` 공개 키·사이트 URL, UI 라벨/타입, RLS로 보호되는 사용자 데이터 표시.

2. **서버 경계**  
   민감 로직은 `import "server-only"` 모듈, Route Handler, `"use server"` 액션에만 둔다.  
   클라가 필요한 값은 **짧은 API/페이지 props**로만 내리고, 프롬프트 전문은 HTTP로 노출하지 않는다.

3. **비밀값**  
   키·토큰은 코드·채팅·문서·커밋에 넣지 않는다. Vercel / Cursor Secrets / `.env.local`만.  
   `.env*`는 gitignore (`.env.example`만 이름 예시).

4. **배포 빌드**  
   프로덕션 브라우저 소스맵 비활성, 최소화 유지, 디버그 `console` 제거(또는 error만), 로컬 민감 경로·assembler 설정을 산출물에 넣지 않는다.

5. **라이선스·저작권**  
   GPL-only 직접 의존을 추가하지 않는다. 이중 라이선스(예: jszip)는 MIT 등 허용 조건을 문서에 명시한다. LGPL 전이 의존은 NOTICE에 고지한다.

6. **오프라인**  
   허브 앱은 원격 WebView가 기본이다. 완전 오프라인은 비목표. 프리셋 등은 짧은 TTL 캐시 폴백만 허용하고, 수집·AI·비밀 작업은 온라인·서버에서만 한다.

상세 감사·플랜: 프로젝트 Library의 `docs/app-protection-audit.md`, `plans/app-protection-refactor.plan.md`.
