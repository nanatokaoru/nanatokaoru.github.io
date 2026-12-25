#!/usr/bin/env python3
"""为列表位生成缩略图，并补齐两张映射表。

背景：`public/thumbs/i`（360px）与 `thumbs/g`（720px）原本是 `f0a76de` 一次性
Pillow 脚本的产物，脚本没入库。结果是新加一话之后 `image-thumbs.json` 里没有
对应 key，`thumb()` 静默回落到整页扫描图——篇章页变慢，而且不报错。

命名规则（从存量 709 + 479 条反推确认）：`md5(url)[:10]`，url 是数据里的原始
`/image/...` 路径。所以本脚本算出的文件名与既有文件一致，不会重复生成。

分工：
- 360px → `thumbs/i/`，用于小图位（篇章卡、卷封面、双页并排、续读条）
- 720px → `thumbs/g/`，用于大图位（画廊里的封面图与彩图）
- 双页图在画廊里是并排小卡，走 360px，映射仍写进 gallery-thumbs.json

**只在本地跑，且要在压图之前**（数据里还是 .jpg/.png 时）。CI 的
shrink_for_pages.py 会把 src/data 里的图片路径改写成 .webp，那时哈希会变，
本脚本检测到这种状态会直接退出。

用法：
    python scripts/make_thumbs.py           # 补齐缺失的缩略图与映射
    python scripts/make_thumbs.py --check   # 只比对，不写文件（存量应 0 新增）
    python scripts/make_thumbs.py --hero    # 强制按 Vol.1 封面重出首页主图 hero.webp
"""

from __future__ import annotations

import hashlib
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
IMAGE_ROOT = ROOT / "public" / "image"
DATA_ROOT = ROOT / "src" / "data"
I_DIR = ROOT / "public" / "thumbs" / "i"
G_DIR = ROOT / "public" / "thumbs" / "g"
IMAGE_MAP = DATA_ROOT / "image-thumbs.json"
GALLERY_MAP = DATA_ROOT / "gallery-thumbs.json"
HERO = ROOT / "public" / "thumbs" / "hero.webp"

SMALL_EDGE = 360
LARGE_EDGE = 720
HERO_WIDTH = 828
QUALITY = 55
# 首页主图是 LCP 大图，压太狠会糊；72 比旧版（约 q78、87KB）小 15KB 且看不出差别
HERO_QUALITY = 72
PARTS = (1, 2, 3)
SOURCE_EXTS = (".jpg", ".jpeg", ".png", ".webp")


def hash_name(url: str) -> str:
    """与存量缩略图同名：md5(原始 /image/ 路径)[:10]。"""
    return hashlib.md5(url.encode("utf-8")).hexdigest()[:10]


def load_list(name: str) -> list[dict]:
    path = DATA_ROOT / name
    if not path.exists():
        return []
    return json.loads(path.read_text(encoding="utf-8"))


def gallery_lists() -> tuple[list[str], list[str], list[str]]:
    """返回 (封面图, 彩图, 双页图) 三组 url；前两组走大图位。"""
    covers: list[str] = []
    pictures: list[str] = []
    dual: list[str] = []
    for part in PARTS:
        covers += [i["leftImageUrl"] for i in load_list(f"book{part}-covers.json") if i.get("leftImageUrl")]
        pictures += [
            i["leftImageUrl"] for i in load_list(f"book{part}-pictures.json") if i.get("leftImageUrl")
        ]
        for item in load_list(f"book{part}-dual-pictures.json"):
            for key in ("leftImageUrl", "rightImageUrl"):
                if item.get(key):
                    dual.append(item[key])
    return covers, pictures, dual


def expected_maps() -> tuple[dict[str, str], dict[str, str]]:
    """算出两张映射表应有的内容（只看能用 thumb() 打开的位置）。"""
    chapter_urls: list[str] = []
    for part in PARTS:
        chapter_urls += [
            i["leftImageUrl"] for i in load_list(f"book{part}-chapters.json") if i.get("leftImageUrl")
        ]
    covers, pictures, dual = gallery_lists()

    small = {u for u in chapter_urls + covers + pictures + dual}
    large = {u for u in covers + pictures}

    image_map = {u: f"/thumbs/i/{hash_name(u)}.webp" for u in sorted(small)}
    gallery_map: dict[str, str] = {}
    for u in sorted(large):
        gallery_map[u] = f"/thumbs/g/{hash_name(u)}.webp"
    for u in sorted(set(dual)):
        gallery_map[u] = f"/thumbs/i/{hash_name(u)}.webp"
    return image_map, gallery_map


def source_of(url: str) -> Path | None:
    rel = url[len("/image/") :]
    base = IMAGE_ROOT.joinpath(*rel.split("/"))
    if base.exists():
        return base
    for ext in SOURCE_EXTS:
        candidate = base.with_suffix(ext)
        if candidate.exists():
            return candidate
    return None


def make_one(src: Path, dst: Path, edge: int) -> bool:
    if dst.exists():
        return False
    from PIL import Image  # --check 模式不装 Pillow 也能跑

    dst.parent.mkdir(parents=True, exist_ok=True)
    with Image.open(src) as image:
        image = image.convert("RGB")
        long_edge = max(image.size)
        if long_edge > edge:
            scale = edge / long_edge
            image = image.resize(
                (max(1, round(image.width * scale)), max(1, round(image.height * scale))),
                Image.LANCZOS,
            )
        image.save(dst, "WEBP", quality=QUALITY, method=4)
    return True


def make_hero(force: bool = False) -> bool:
    """首页主图：Vol.1 封面按宽 828 出一张（`--hero` 强制重出）。"""
    if HERO.exists() and not force:
        return False
    covers, _, _ = gallery_lists()
    if not covers:
        return False
    src = source_of(covers[0])
    if src is None:
        return False
    from PIL import Image

    HERO.parent.mkdir(parents=True, exist_ok=True)
    with Image.open(src) as image:
        image = image.convert("RGB")
        if image.width != HERO_WIDTH:
            scale = HERO_WIDTH / image.width
            image = image.resize(
                (HERO_WIDTH, max(1, round(image.height * scale))),
                Image.LANCZOS,
            )
        image.save(HERO, "WEBP", quality=HERO_QUALITY, method=4)
    return True


def write_map(path: Path, mapping: dict[str, str]) -> bool:
    """保持入库文件的单行紧凑风格与原有键序（新键追加在末尾）。

    存量文件是单行、无末尾换行、LF；照这个写，存量仓库跑一遍应当 0 字节 diff。
    """
    data = json.dumps(mapping, ensure_ascii=False).encode("utf-8")
    if path.exists() and path.read_bytes() == data:
        return False
    path.write_bytes(data)
    return True


def main() -> int:
    check = "--check" in sys.argv

    probes = load_list("book1-chapters.json") + load_list("book1-covers.json")
    if any((item.get("leftImageUrl") or "").lower().endswith(".webp") for item in probes):
        print(
            "数据里的图片路径已被改写成 .webp（本地跑过 shrink_for_pages.py？）。\n"
            "先 `git checkout -- src/data` 再跑本脚本，否则算出的哈希与存量缩略图不一致。",
            file=sys.stderr,
        )
        return 1

    image_map_expect, gallery_map_expect = expected_maps()
    image_map_now = json.loads(IMAGE_MAP.read_text(encoding="utf-8"))
    gallery_map_now = json.loads(GALLERY_MAP.read_text(encoding="utf-8"))

    missing_i = [u for u in image_map_expect if u not in image_map_now]
    missing_g = [u for u in gallery_map_expect if u not in gallery_map_now]
    wrong = [u for u in image_map_expect if image_map_now.get(u) not in (None, image_map_expect[u])]

    def files_missing(mapping: dict[str, str], prefix: str) -> list[Path]:
        out = []
        for dest in mapping.values():
            if not dest.startswith(prefix):
                continue
            path = ROOT / "public" / dest.lstrip("/")
            if not path.exists():
                out.append(path)
        return out

    need_i = files_missing(image_map_expect, "/thumbs/i/")
    need_g = files_missing(gallery_map_expect, "/thumbs/g/")

    print(
        f"应有映射：小图 {len(image_map_expect)} 条、画廊 {len(gallery_map_expect)} 条；"
        f"缺 key {len(missing_i)} / {len(missing_g)}；值不一致 {len(wrong)}；"
        f"缺文件 i={len(need_i)} g={len(need_g)}；首页主图 {'有' if HERO.exists() else '缺'}"
    )

    if check:
        for label, items in (("缺 image key", missing_i), ("缺 gallery key", missing_g)):
            for url in items[:10]:
                print(f"  {label}: {url}")
        missing_hero = not HERO.exists()
        return 0 if not (missing_i or missing_g or wrong or need_i or need_g or missing_hero) else 2

    made_i = made_g = failed = 0
    for url, dest in sorted(image_map_expect.items()):
        src = source_of(url)
        if src is None:
            print(f"跳过（原图不在）：{url}")
            continue
        try:
            if make_one(src, ROOT / "public" / dest.lstrip("/"), SMALL_EDGE):
                made_i += 1
        except Exception as error:  # noqa: BLE001 - 单张失败不该中断全量
            failed += 1
            print(f"跳过 {url}: {error}")

    for url, dest in sorted(gallery_map_expect.items()):
        if "/thumbs/g/" not in dest:
            continue
        src = source_of(url)
        if src is None:
            continue
        try:
            if make_one(src, ROOT / "public" / dest.lstrip("/"), LARGE_EDGE):
                made_g += 1
        except Exception as error:  # noqa: BLE001
            failed += 1
            print(f"跳过 {url}: {error}")

    # 只追加缺失项，保留原有键序，避免整文件重排
    image_map_now.update({k: v for k, v in sorted(image_map_expect.items()) if k not in image_map_now})
    gallery_map_now.update({k: v for k, v in sorted(gallery_map_expect.items()) if k not in gallery_map_now})
    wrote_i = write_map(IMAGE_MAP, image_map_now)
    wrote_g = write_map(GALLERY_MAP, gallery_map_now)
    made_hero = make_hero(force="--hero" in sys.argv)

    size_i = sum(p.stat().st_size for p in I_DIR.rglob("*.webp")) / 1024 / 1024
    size_g = sum(p.stat().st_size for p in G_DIR.rglob("*.webp")) / 1024 / 1024
    print(
        f"新生成 360px {made_i} 张、720px {made_g} 张、首页主图 {'1 张' if made_hero else '跳过'}，失败 {failed}；"
        f"映射共 {len(image_map_now)} / {len(gallery_map_now)} 条"
        f"（{'已写' if wrote_i else '无变化'} / {'已写' if wrote_g else '无变化'}）；"
        f"目录 {size_i:.1f}MB / {size_g:.1f}MB"
    )
    return 0 if failed == 0 else 2


if __name__ == "__main__":
    sys.exit(main())
