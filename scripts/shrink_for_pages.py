"""Shrink public/image so a GitHub Pages deploy stays under 1 GB.

GitHub Pages rejects sites larger than 1 GB, and this repo's scans are about
4 GB. The script runs in CI only: it drops images the site never opens, then
rewrites the rest to WebP and points the data files at those files. The
committed originals stay as they are, so local `npm run dev` is unchanged.
"""

from __future__ import annotations

import json
import os
import re
import sys
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

from PIL import Image, ImageOps

ROOT = Path(__file__).resolve().parents[1]
IMAGE_ROOT = ROOT / "public" / "image"
DATA_ROOT = ROOT / "src" / "data"
MAX_EDGE = 1000
QUALITY = 55
# Stay under GitHub's 1 GB (decimal) cap with room for the JS bundle.
SIZE_LIMIT = 900 * 1024 * 1024
PATH_EXT = re.compile(r"(/image/[^\"']+?)\.(?:jpe?g|png)\b", re.IGNORECASE)
BARE_EXT = re.compile(r"(?<=[\"'])\.(?:jpe?g|png)(?=[\"'])", re.IGNORECASE)
QUOTED_IMAGE = re.compile(r"""["'](/image/[^"']+\.(?:jpe?g|png|webp))["']""", re.I)
# 正文里的 Markdown 图片 ![](/image/...) 不会被引号包住，单独认一遍，否则会被当成未引用图片删掉
MARKDOWN_IMAGE = re.compile(r"""\((/image/[^)"'\s]+\.(?:jpe?g|png|webp))\)""", re.I)
PAGE_URL = re.compile(r"^(.*)/(\d+)(\.[^.]+)$")


def convert(path_str: str) -> int:
    src = Path(path_str)
    dest = src.with_suffix(".webp")
    if dest.exists() and dest != src:
        raise RuntimeError(f"同名冲突：{dest}")
    with Image.open(src) as image:
        image = ImageOps.exif_transpose(image)
        if image.mode == "P":
            image = image.convert("RGBA" if "transparency" in image.info else "RGB")
        elif image.mode == "CMYK":
            image = image.convert("RGB")
        width, height = image.size
        long_edge = max(width, height)
        if long_edge > MAX_EDGE:
            scale = MAX_EDGE / long_edge
            image = image.resize(
                (max(1, round(width * scale)), max(1, round(height * scale))),
                Image.Resampling.LANCZOS,
            )
        image.save(dest, "WEBP", quality=QUALITY, method=4)
    size = dest.stat().st_size
    if dest != src:
        src.unlink()
    return size


def rewrite_sources() -> int:
    changed = 0
    for path in DATA_ROOT.rglob("*"):
        if not path.is_file() or path.suffix.lower() not in {".json", ".ts"}:
            continue
        if "__tests__" in path.parts:
            continue
        text = path.read_text(encoding="utf-8")
        updated = PATH_EXT.sub(lambda match: f"{match.group(1)}.webp", text)
        if path.name == "volume-page-ext.json":
            updated = BARE_EXT.sub(".webp", updated)
        if updated != text:
            path.write_text(updated, encoding="utf-8")
            changed += 1
    return changed


def parse_page(url: str) -> tuple[str, int, str] | None:
    match = PAGE_URL.match(url)
    if not match:
        return None
    return match.group(1), int(match.group(2)), match.group(3)


def referenced_image_urls() -> set[str]:
    """Every /image/... path the built site can open from catalog or language data."""
    refs: set[str] = set()
    for path in DATA_ROOT.rglob("*"):
        if not path.is_file() or path.suffix.lower() not in {".json", ".ts"}:
            continue
        if "__tests__" in path.parts:
            continue
        text = path.read_text(encoding="utf-8")
        refs.update(QUOTED_IMAGE.findall(text))
        refs.update(MARKDOWN_IMAGE.findall(text))

    max_pages = json.loads((DATA_ROOT / "volume-max-pages.json").read_text(encoding="utf-8"))
    overrides_all = json.loads((DATA_ROOT / "volume-page-ext.json").read_text(encoding="utf-8"))

    for name in ("book1-chapters.json", "book2-chapters.json", "book3-chapters.json"):
        chapters = json.loads((DATA_ROOT / name).read_text(encoding="utf-8"))
        for index, chapter in enumerate(chapters):
            pages = chapter.get("pages") or []
            if pages:
                refs.update(pages)
                continue
            current = chapter.get("leftImageUrl") or ""
            if current:
                refs.add(current)
            start = parse_page(current)
            if not start:
                continue
            end_exclusive = None
            for nxt in chapters[index + 1 :]:
                parsed = parse_page(nxt.get("leftImageUrl") or "")
                if not parsed:
                    continue
                if parsed[0] != start[0]:
                    break
                if parsed[1] <= start[1]:
                    continue
                end_exclusive = parsed[1]
                break
            if end_exclusive is None:
                mx = max_pages.get(start[0])
                if mx is not None and mx >= start[1]:
                    end_exclusive = mx + 1
            if end_exclusive is None or end_exclusive <= start[1]:
                continue
            overrides = overrides_all.get(start[0], {})
            for page in range(start[1], end_exclusive):
                ext = overrides.get(str(page), start[2])
                refs.add(f"{start[0]}/{page}{ext}")
    return refs


def drop_unreferenced(refs: set[str]) -> tuple[int, int]:
    """Remove workspace copies the site never opens. Saves CI disk and Pages size."""
    removed = 0
    bytes_removed = 0
    for path in list(IMAGE_ROOT.rglob("*")):
        if not path.is_file() or path.suffix.lower() not in {".jpg", ".jpeg", ".png", ".webp"}:
            continue
        url = "/image/" + path.relative_to(IMAGE_ROOT).as_posix()
        if url in refs:
            continue
        bytes_removed += path.stat().st_size
        path.unlink()
        removed += 1
    # Drop empty folders left behind.
    for path in sorted(IMAGE_ROOT.rglob("*"), reverse=True):
        if path.is_dir() and not any(path.iterdir()):
            path.rmdir()
    return removed, bytes_removed


def main() -> None:
    refs = referenced_image_urls()
    removed, bytes_removed = drop_unreferenced(refs)
    print(
        f"去掉未引用图片 {removed} 张（约 {bytes_removed / 1024 / 1024:.0f} MB 原图）",
        flush=True,
    )

    sources = [
        path
        for path in IMAGE_ROOT.rglob("*")
        if path.is_file() and path.suffix.lower() in {".jpg", ".jpeg", ".png"}
    ]
    if not sources:
        print("没有需要压缩的 jpg/png", file=sys.stderr)
        sys.exit(1)

    workers = min(4, os.cpu_count() or 2)
    total = 0
    done = 0
    with ProcessPoolExecutor(max_workers=workers) as pool:
        for size in pool.map(convert, (str(path) for path in sources), chunksize=8):
            total += size
            done += 1
            if done % 500 == 0 or done == len(sources):
                print(f"{done}/{len(sources)}  {total / 1024 / 1024:.0f} MB", flush=True)

    leftover = [
        path
        for path in IMAGE_ROOT.rglob("*")
        if path.is_file() and path.suffix.lower() in {".jpg", ".jpeg", ".png"}
    ]
    if leftover:
        raise SystemExit(f"仍有 {len(leftover)} 张 jpg/png 没转成 webp")

    files = rewrite_sources()
    print(f"改写了 {files} 个数据文件，图片合计 {total / 1024 / 1024:.0f} MB")
    if total > SIZE_LIMIT:
        raise SystemExit(
            f"压缩后仍有 {total / 1024 / 1024:.0f} MB，超过 Pages 可用的 900 MB"
        )


if __name__ == "__main__":
    main()
