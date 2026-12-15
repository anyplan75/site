# Anyplan 공개 사이트 (anyplan.me)

Phase 1 홍보 랜딩입니다. Next.js App Router + Tailwind로 구성했고, Vercel 배포를 기준으로 합니다.

라이선스: 사내 전용(`LICENSE`). 오픈소스 고지·jszip MIT 사용 선언은 `NOTICE`. 에이전트 보호 규칙은 `AGENTS.md` 「전역 앱 보호 및 아키텍처 절대 규칙」.

## 로컬 실행

```bash
npm install
npm run dev
```

브라우저에서 `http://localhost:3000` 을 엽니다.

## 배포 (Vercel)

1. [Vercel](https://vercel.com)에 GitHub 저장소 `anyplan75/site`를 연결합니다.
2. Framework Preset은 **Next.js** 그대로 둡니다.
3. 배포가 끝나면 Vercel 프로젝트 → **Settings → Domains**에서 `anyplan.me`, `www.anyplan.me`를 추가합니다.
4. Vercel이 보여 주는 **정확한 DNS 값**을 가비아에 넣습니다. (값을 추측하지 마세요.)

### 가비아 DNS (네임서버 유지)

가비아 로그인 → **anyplan.me** 도메인 관리 → DNS 설정:

| 호스트 | 타입 | 값 (예시 — Vercel 화면 값으로 교체) |
|--------|------|--------------------------------------|
| `@` (루트) | **A** | Vercel이 안내하는 IP (보통 `76.76.21.21`) |
| `www` | **CNAME** | Vercel이 안내하는 호스트명 (예: `cname.vercel-dns.com`) |

- 네임서버는 **가비아 그대로 유지**합니다.
- 반영은 수분~최대 하루 걸릴 수 있습니다.
- SSL(https 자물쇠)은 Vercel이 발급합니다.

회사 메일(`@anyplan.me`, Google Workspace) MX/TXT는 Phase 1 UI와 별개이며, Workspace 설정 화면의 값을 나중에 추가하면 됩니다.

## Phase 1 범위

- 공개 랜딩: 브랜드 히어로, 서비스 소개, 미디어·영상 자리, 문의(CTA)
- 로고: `public/brand/anyplan-logo-{light,dark}.png` + `anyplan-mark-dark.png` + `BrandMark` (파비콘 `src/app/favicon.ico`)
- 멤버 허브·AI·역할 권한은 **포함하지 않음** (Phase 2/3)

문의 메일: **anyplan@me.com**
