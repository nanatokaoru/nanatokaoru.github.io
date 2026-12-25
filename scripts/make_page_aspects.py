#!/usr/bin/env python3
"""把每页图的宽高比离线算出来，写成 src/data/page-aspects.json。

阅读器给每一页预留宽度时要先知道宽高比（否则翻页、摆位都会歪）。原来这个数只能
靠把整话的图都下载一遍拿 naturalWidth/naturalHeight —— 一话四十多张、十几 MB。
现在改成构建前扫一遍图片头，运行时查表：

    {"<目录>": {"<文件名主干>": 千分比, ...}}

0.708 → 708。卷内既有「119.jpg」这种纯数字页，也有中文版的「第 1 頁.jpg」
「封面.jpg」「THE END.png」，所以按文件名主干建索引，两种都查得到。
gzip 之后整个文件二十来 KB。

EXIF 里的方向要算进去：浏览器显示时会自动转正，Pillow 的 size 不会。
"""

from __future__ import annotations

import json
import sys
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
IMAGE_ROOT = ROOT / 'public' / 'image'
OUT = ROOT / 'src' / 'data' / 'page-aspects.json'

EXTS = {'.jpg', '.jpeg', '.png', '.webp'}


def page_ratio(path: Path) -> int | None:
    try:
        with Image.open(path) as img:
            width, height = img.size
            orientation = img.getexif().get(0x0112, 1)
    except Exception:
        return None
    # 5–8 表示带 90° 旋转，显示时宽高互换
    if orientation in (5, 6, 7, 8):
        width, height = height, width
    if not width or not height:
        return None
    return max(1, round(width / height * 1000))


def main() -> int:
    if not IMAGE_ROOT.is_dir():
        print(f'缺少图片目录：{IMAGE_ROOT}', file=sys.stderr)
        return 1

    out: dict[str, dict[str, int]] = {}
    pages = 0
    for folder in sorted(p for p in IMAGE_ROOT.rglob('*') if p.is_dir()):
        ratios: dict[str, int] = {}
        for file in sorted(folder.iterdir()):
            if not file.is_file() or file.suffix.lower() not in EXTS:
                continue
            ratio = page_ratio(file)
            if ratio is None:
                continue
            ratios[file.stem] = ratio
        if not ratios:
            continue
        rel = '/' + folder.relative_to(ROOT / 'public').as_posix()
        out[rel] = dict(sorted(ratios.items()))
        pages += len(ratios)

    OUT.write_text(
        json.dumps(out, ensure_ascii=False, separators=(',', ':')) + '\n',
        encoding='utf-8',
    )
    print(
        f'已写 {OUT.relative_to(ROOT)}：{len(out)} 个目录 / {pages} 页，'
        f'{OUT.stat().st_size / 1024:.1f} KB'
    )
    return 0


if __name__ == '__main__':
    raise SystemExit(main())
