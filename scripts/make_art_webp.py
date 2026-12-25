"""角色立绘与三视图压成 WebP。

原图（1536×1024 左右的平涂插画）是 PNG，一张 1.3–1.7MB；页面里点开一个
角色会同时拉主图加一整排视图缩略图，实测一次 11MB。转成 WebP q82 后只剩 5%。

用法：npm run art:webp（可反复跑）
- 源图放 art/characters/（不进部署目录），产物写 public/characters/*.webp
- 若 public/characters 里还留着 png/jpg 的立绘或视图，会先移进 art/characters
- 顺手把 src/data/world-cast.json 里指向旧 png/jpg 的路径改成 webp
- `-card.jpg` 是列表卡用的小图，维持原样不动
"""

from __future__ import annotations

import json
import re
import shutil
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
ART = ROOT / "art" / "characters"
OUT = ROOT / "public" / "characters"
CAST = ROOT / "src" / "data" / "world-cast.json"

QUALITY = 82
METHOD = 6
MAX_EDGE = 1920
SRC_EXTS = {".png", ".jpg", ".jpeg"}


def is_card(path: Path) -> bool:
    return path.stem.endswith("-card")


def is_art(path: Path) -> bool:
    return path.suffix.lower() in SRC_EXTS or path.suffix.lower() == ".webp"


def encode(src: Path, dest: Path) -> tuple[int, int]:
    image = Image.open(src)
    image.load()
    has_alpha = image.mode in ("RGBA", "LA") or (
        image.mode == "P" and "transparency" in image.info
    )
    image = image.convert("RGBA" if has_alpha else "RGB")
    if max(image.size) > MAX_EDGE:
        scale = MAX_EDGE / max(image.size)
        image = image.resize(
            (round(image.width * scale), round(image.height * scale)), Image.LANCZOS
        )
    dest.parent.mkdir(parents=True, exist_ok=True)
    image.save(dest, "WEBP", quality=QUALITY, method=METHOD)
    return src.stat().st_size, dest.stat().st_size


def consolidate() -> None:
    """public 里残留的 png/jpg 立绘搬去 art/characters，别再跟着部署。"""
    OUT.mkdir(parents=True, exist_ok=True)
    ART.mkdir(parents=True, exist_ok=True)
    for path in sorted(OUT.iterdir()):
        if not path.is_file() or is_card(path) or path.suffix.lower() not in SRC_EXTS:
            continue
        target = ART / path.name
        if target.exists() and target.stat().st_size == path.stat().st_size:
            path.unlink()
            continue
        shutil.move(str(path), str(target))
        print(f"  搬走源图 {path.name} → art/characters/")


def convert_all() -> list[tuple[str, int, int]]:
    rows = []
    if not ART.is_dir():
        print("art/characters 是空的，没有要转换的源图")
        return rows
    for src in sorted(ART.iterdir()):
        if not src.is_file() or not is_art(src) or is_card(src):
            continue
        dest = OUT / f"{src.stem}.webp"
        before, after = encode(src, dest)
        rows.append((src.name, before, after))
    return rows


def rewrite_cast() -> int:
    if not CAST.is_file():
        return 0
    text = CAST.read_text(encoding="utf-8")
    changed = 0

    def swap(match: re.Match[str]) -> str:
        nonlocal changed
        stem, ext = match.group(1), match.group(2)
        if ext.lower() == "webp":
            return match.group(0)
        if (OUT / f"{stem}.webp").is_file():
            changed += 1
            return f'"/characters/{stem}.webp"'
        return match.group(0)

    updated = re.sub(r'"/characters/([^"/]+)\.(png|jpg|jpeg)"', swap, text)
    if changed:
        json.loads(updated)  # 改坏了就抛，别写下去
        CAST.write_text(updated, encoding="utf-8")
    return changed


def main() -> None:
    consolidate()
    rows = convert_all()
    total_before = sum(before for _, before, _ in rows)
    total_after = sum(after for _, _, after in rows)
    for name, before, after in rows:
        print(f"  {name:<24}{before/1024:>7.0f}K →{after/1024:>6.0f}K")
    if rows:
        print(
            f"共 {len(rows)} 张：{total_before/1e6:.1f}MB → {total_after/1e6:.1f}MB"
            f"（{total_after/total_before*100:.0f}%）"
        )
    changed = rewrite_cast()
    print(f"world-cast.json 改写 {changed} 处图片路径")


if __name__ == "__main__":
    main()
