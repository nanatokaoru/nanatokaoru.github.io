#!/usr/bin/env python3
"""为阅读器生成「垫底图」：把每张漫画页缩到 32px 宽的 WebP。

阅读器整页看图走原图（一页几十到几百 KB），大图解码完之前那一格是近黑的底色，
快速翻页时会闪一下黑。这里生成同画面的极低清版（约 0.5–1KB），
阅读器先铺它当背景，真图 `load` 之后再淡出。

命名规则刻意保持「路径镜像」：`public/image/a/b/6.jpg` → `public/thumbs/lqip/a/b/6.webp`，
前端只要把 `/image/` 换成 `/thumbs/lqip/`、扩展名换成 `.webp` 就能取到，
不需要额外的映射表，CI 把数据里的 `.jpg` 改写成 `.webp` 之后也不会失配。

可重复运行：已存在的输出直接跳过，只补新图。
"""

from __future__ import annotations

import sys
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
SRC_DIR = ROOT / "public" / "image"
OUT_DIR = ROOT / "public" / "thumbs" / "lqip"
EXTS = {".jpg", ".jpeg", ".png", ".webp"}
WIDTH = 32
QUALITY = 45


def make_one(src: Path, dst: Path) -> bool:
    if dst.exists():
        return False
    dst.parent.mkdir(parents=True, exist_ok=True)
    with Image.open(src) as img:
        img.draft("RGB", (WIDTH * 2, WIDTH * 2))
        img = img.convert("RGB")
        ratio = WIDTH / max(1, img.width)
        size = (WIDTH, max(1, round(img.height * ratio)))
        img = img.resize(size, Image.LANCZOS)
        img.save(dst, "WEBP", quality=QUALITY, method=4)
    return True


def main() -> int:
    if not SRC_DIR.exists():
        print(f"源目录不存在：{SRC_DIR}")
        return 1

    made = skipped = failed = 0
    for src in SRC_DIR.rglob("*"):
        if src.suffix.lower() not in EXTS or not src.is_file():
            continue
        dst = OUT_DIR / src.relative_to(SRC_DIR).with_suffix(".webp")
        try:
            if make_one(src, dst):
                made += 1
            else:
                skipped += 1
        except Exception as error:  # noqa: BLE001 - 单张失败不该中断全量
            failed += 1
            print(f"跳过 {src.relative_to(SRC_DIR)}: {error}")
        if (made + skipped) % 2000 == 0 and made:
            print(f"…已处理 {made + skipped} 张")

    total = sum(1 for _ in OUT_DIR.rglob("*.webp")) if OUT_DIR.exists() else 0
    size_mb = (
        sum(p.stat().st_size for p in OUT_DIR.rglob("*.webp")) / 1024 / 1024
        if OUT_DIR.exists()
        else 0
    )
    print(f"新生成 {made}，已存在跳过 {skipped}，失败 {failed}；目录共 {total} 张 / {size_mb:.1f}MB")
    return 0 if failed == 0 else 2


if __name__ == "__main__":
    sys.exit(main())
