#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""나라장터 입찰 — 로컬 제출 폴더 조립기.

허브 패키지(JSON 또는 텍스트 번들) + 로컬 FIXED_DOCS_DIR 만 사용합니다.
사업자등록증·통장 등 민감 서류는 서버에 올리지 말고 이 폴더에서만 복사합니다.
"""

from __future__ import annotations

import argparse
import json
import os
import re
import shutil
import sys
import urllib.error
import urllib.request
from pathlib import Path
from typing import Any


ROOT = Path(__file__).resolve().parent


def load_dotenv(path: Path) -> None:
    if not path.is_file():
        return
    for line in path.read_text(encoding="utf-8").splitlines():
        s = line.strip()
        if not s or s.startswith("#") or "=" not in s:
            continue
        key, val = s.split("=", 1)
        key = key.strip()
        val = val.strip().strip('"').strip("'")
        if key and key not in os.environ:
            os.environ[key] = val


def load_config(path: Path) -> dict[str, Any]:
    if not path.is_file():
        raise SystemExit(
            f"설정 파일이 없습니다: {path}\n"
            "local_config.example.json 을 복사해 local_config.json 을 만드세요."
        )
    return json.loads(path.read_text(encoding="utf-8"))


def safe_folder_name(deadline: str, title: str) -> str:
    m = re.search(r"(\d{4})\D+(\d{1,2})\D+(\d{1,2})", deadline or "")
    if m:
        day = f"{m.group(1)}-{int(m.group(2)):02d}-{int(m.group(3)):02d}"
    else:
        day = re.sub(r"[^0-9\-]", "", (deadline or "")[:10]) or "마감미정"
    raw = re.sub(r'[\\/:*?"<>|\n\r\t]+', "_", title or "공고")
    raw = re.sub(r"\s+", " ", raw).strip()[:60] or "공고"
    return f"{day}_{raw}"


def parse_text_bundle(text: str) -> dict[str, Any]:
    """허브 '패키지 다운로드' txt 번들 파서."""
    marker = "\n===== FILE:"
    if marker not in text:
        # 순수 JSON 패키지
        return json.loads(text)
    header, body = text.split(marker, 1)
    meta = json.loads(header.strip())
    files: list[dict[str, str]] = []
    # body 앞에 마커를 다시 붙여 동일 패턴으로 분할
    chunks = ("===== FILE:" + body).split("===== FILE:")
    for chunk in chunks:
        chunk = chunk.strip()
        if not chunk:
            continue
        # " path =====\ncontent" 또는 " path =====content"
        m = re.match(r"\s*(.+?)\s*=====\s*\n?(.*)$", chunk, re.DOTALL)
        if not m:
            continue
        path = m.group(1).strip()
        content = m.group(2)
        if path:
            files.append({"path": path, "content": content})
    return {
        "version": meta.get("version", 1),
        "generatedAt": meta.get("generatedAt"),
        "notice": meta.get("notice", {}),
        "analysis": meta.get("analysis", {}),
        "files": files,
    }


def fetch_package_from_hub(base_url: str, token: str) -> dict[str, Any]:
    import urllib.parse as up

    url = base_url.rstrip("/") + "/api/hub/bidding/export?token=" + up.quote(token)
    req = urllib.request.Request(url, headers={"Accept": "application/json"})
    try:
        with urllib.request.urlopen(req, timeout=60) as res:
            data = json.loads(res.read().decode("utf-8"))
    except urllib.error.HTTPError as e:
        raise SystemExit(f"허브 export HTTP {e.code}: {e.reason}") from e
    except urllib.error.URLError as e:
        raise SystemExit(f"허브 export 연결 실패: {e}") from e
    if not data.get("ok") or "package" not in data:
        raise SystemExit(f"허브 export 실패: {data.get('error') or data}")
    return data["package"]


def load_package(config: dict[str, Any]) -> dict[str, Any]:
    package_file = (config.get("PACKAGE_FILE") or "").strip()
    if package_file:
        path = Path(package_file).expanduser()
        if not path.is_file():
            raise SystemExit(f"PACKAGE_FILE 없음: {path}")
        text = path.read_text(encoding="utf-8")
        if text.lstrip().startswith("{"):
            # JSON package or text bundle starting with JSON header
            if "\n===== FILE:" in text:
                return parse_text_bundle(text)
            raw = json.loads(text)
            if "package" in raw:
                return raw["package"]
            return raw
        return parse_text_bundle(text)

    token = os.environ.get("BID_EXPORT_TOKEN", "").strip()
    base = (config.get("HUB_EXPORT_BASE_URL") or "").strip()
    if token and base:
        return fetch_package_from_hub(base, token)

    raise SystemExit(
        "패키지 입력이 없습니다.\n"
        "- local_config.json 의 PACKAGE_FILE 에 허브에서 받은 txt/json 경로를 넣거나\n"
        "- .env 에 BID_EXPORT_TOKEN 과 HUB_EXPORT_BASE_URL 을 설정하세요."
    )


def match_fixed_docs(fixed_dir: Path, hints: list[dict[str, Any]]) -> list[tuple[str, Path]]:
    if not fixed_dir.is_dir():
        print(f"[경고] FIXED_DOCS_DIR 없음: {fixed_dir}", file=sys.stderr)
        return []

    files = [p for p in fixed_dir.rglob("*") if p.is_file()]
    matched: list[tuple[str, Path]] = []
    used: set[Path] = set()

    for item in hints:
        name = str(item.get("name") or "고정서류")
        hint = str(item.get("matchHint") or item.get("match_hint") or name).lower()
        keywords = [k for k in re.split(r"[\s,;/]+", hint) if k]
        if not keywords:
            keywords = [name.lower()]
        found = None
        for p in files:
            if p in used:
                continue
            low = p.name.lower()
            if all(k in low for k in keywords) or any(k in low for k in keywords):
                found = p
                break
        if found:
            used.add(found)
            matched.append((name, found))
        else:
            print(f"[안내] 로컬 매칭 실패: {name} (힌트: {hint})", file=sys.stderr)
    return matched


def assemble(pkg: dict[str, Any], config: dict[str, Any]) -> Path:
    notice = pkg.get("notice") or {}
    analysis = pkg.get("analysis") or {}
    files = pkg.get("files") or []

    out_base = Path(str(config.get("OUTPUT_BASE_DIR") or "")).expanduser()
    if not out_base:
        raise SystemExit("OUTPUT_BASE_DIR 가 비어 있습니다.")
    out_base.mkdir(parents=True, exist_ok=True)

    folder = safe_folder_name(str(notice.get("deadline") or ""), str(notice.get("title") or ""))
    dest = out_base / folder
    dest.mkdir(parents=True, exist_ok=True)

    (dest / "01_초안").mkdir(exist_ok=True)
    (dest / "02_고정서류").mkdir(exist_ok=True)
    (dest / "99_원본").mkdir(exist_ok=True)

    # 패키지 파일 배치
    for f in files:
        rel = str(f.get("path") or "").strip()
        content = str(f.get("content") or "")
        if not rel:
            continue
        if rel.startswith("03_") or "제안" in rel:
            target = dest / "01_초안" / Path(rel).name
        elif rel.startswith("99_") or "원본" in rel:
            target = dest / "99_원본" / Path(rel).name
        elif "점검" in rel or rel.startswith("01_"):
            target = dest / Path(rel).name
        else:
            target = dest / Path(rel).name
        target.write_text(content, encoding="utf-8")

    # 메타
    (dest / "00_package.json").write_text(
        json.dumps(
            {
                "notice": notice,
                "analysis": {
                    k: analysis.get(k)
                    for k in (
                        "status",
                        "qualifyOk",
                        "qualifySummary",
                        "taskSummary",
                        "scheduleSummary",
                        "docsChecklist",
                        "extractNote",
                    )
                },
            },
            ensure_ascii=False,
            indent=2,
        ),
        encoding="utf-8",
    )

    docs = analysis.get("docsChecklist") or {}
    fixed_hints = docs.get("fixed") if isinstance(docs, dict) else []
    if not isinstance(fixed_hints, list):
        fixed_hints = []

    fixed_dir = Path(str(config.get("FIXED_DOCS_DIR") or "")).expanduser()
    matched = match_fixed_docs(fixed_dir, fixed_hints)
    for label, src in matched:
        ext = src.suffix
        safe = re.sub(r'[\\/:*?"<>|]+', "_", label) + ext
        shutil.copy2(src, dest / "02_고정서류" / safe)

    # 점검표에 매칭 결과 메모
    note_lines = ["# 로컬 조립 결과", "", f"- 출력: `{dest}`", ""]
    note_lines.append("## 고정서류 매칭")
    if matched:
        for label, src in matched:
            note_lines.append(f"- [x] {label} ← `{src.name}`")
    else:
        note_lines.append("- (매칭된 파일 없음 — FIXED_DOCS_DIR·힌트 확인)")
    note_lines.append("")
    note_lines.append("민감 서류는 이 로컬 폴더에만 있습니다. 허브에 업로드하지 마세요.")
    (dest / "00_조립결과.md").write_text("\n".join(note_lines) + "\n", encoding="utf-8")

    return dest


def main() -> None:
    parser = argparse.ArgumentParser(description="나라장터 입찰 로컬 조립기")
    parser.add_argument(
        "--config",
        default=str(ROOT / "local_config.json"),
        help="local_config.json 경로",
    )
    args = parser.parse_args()

    load_dotenv(ROOT / ".env")
    config = load_config(Path(args.config))
    pkg = load_package(config)
    dest = assemble(pkg, config)
    print(f"조립 완료: {dest}")


if __name__ == "__main__":
    main()
