# 나라장터 입찰 — 로컬 조립기 (`local-assembler`)

허브에서 받은 **분석 패키지**(점검표·제안 초안·원문 링크)와, 맥에만 두는 **고정서류 폴더**를 합쳐 제출용 폴더를 만듭니다.

사업자등록증·통장사본·확인서 등 민감 서류는 **절대 허브에 올리지 마세요.** 이 프로그램만 로컬에서 복사합니다.

## 준비

1. `local_config.example.json` → `local_config.json` 으로 복사
2. (선택) `.env.example` → `.env` 으로 복사 후 토큰 입력
3. `FIXED_DOCS_DIR` 에 고정서류 파일을 모아 둡니다 (파일명에 `사업자등록`, `통장` 등 힌트 단어 포함 권장)
4. `OUTPUT_BASE_DIR` 은 조립 결과가 쌓일 폴더입니다

`local_config.json` · `.env` 는 git에 올리지 않습니다.

## 패키지 넣는 방법 (둘 중 하나)

### A) 파일

1. 허브 `/hub/bidding/[공고]` → **로컬 조립용 패키지 다운로드**
2. `local_config.json` 의 `PACKAGE_FILE` 에 그 파일 경로를 적습니다

### B) 토큰 API

1. 허브에서 **토큰 API 발급**
2. `.env` 에 `BID_EXPORT_TOKEN=…`
3. `HUB_EXPORT_BASE_URL` 예: `https://hub.anyplan.me`

## 실행

```bash
cd local-assembler
chmod +x run_assembler.sh
./run_assembler.sh
# 또는
python3 assembler.py
```

## 결과 폴더 구조

`OUTPUT_BASE_DIR/{마감일}_{공고명}/`

| 경로 | 내용 |
| --- | --- |
| `00_package.json` · `00_조립결과.md` | 메타·매칭 결과 |
| `01_점검표.*` | 서류 점검표 |
| `01_초안/` | 제안서 목차·초안 |
| `02_고정서류/` | 로컬 고정서류 매칭 복사본 |
| `99_원본/` | 나라장터 원문 링크 등 |

추가 의존성 패키지는 없습니다 (Python 3 표준 라이브러리만).
