"""
Keepclip free media resolver (Python).
Deploy on Railway / Render / Fly — NOT as a Vercel background process.

GET /resolve?url=...
Returns same shape Keepclip expects from /api/social/resolve.
"""

from __future__ import annotations

import html
import re
from typing import Any
from urllib.parse import urlparse

import httpx
from fastapi import FastAPI, Query
from fastapi.middleware.cors import CORSMiddleware

app = FastAPI(title="Keepclip Python Resolve", version="1.0.0")
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

UA = (
    "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) "
    "AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1"
)


def decode_entities(s: str) -> str:
    if not s:
        return ""
    s = html.unescape(s)
    s = s.replace("\\u0026", "&").replace("\\/", "/")
    return s.strip()


def meta(page: str, prop: str) -> str | None:
    patterns = [
        rf'<meta[^>]+property=["\']{re.escape(prop)}["\'][^>]+content=["\']([^"\']+)["\']',
        rf'<meta[^>]+content=["\']([^"\']+)["\'][^>]+property=["\']{re.escape(prop)}["\']',
    ]
    for p in patterns:
        m = re.search(p, page, re.I)
        if m:
            return decode_entities(m.group(1))
    return None


def is_post_image(u: str) -> bool:
    if not u.startswith("http"):
        return False
    low = u.lower()
    if any(x in low for x in ("s150x150", "s240x240", "favicon", "profile_pic", "rsrc.php")):
        return False
    if "/v/t51." in low and "-19/" in low:
        return False
    return any(x in low for x in ("cdninstagram", "scontent", "fbcdn", "cdn.threads"))


def cache_key(u: str) -> str:
    m = re.search(r"ig_cache_key=([^&]+)", u)
    return m.group(1) if m else u.split("?", 1)[0]


def collect_images(page: str) -> list[str]:
    found: list[str] = []

    def push(raw: str | None) -> None:
        if not raw:
            return
        u = decode_entities(raw).replace("&", "&")
        if is_post_image(u):
            found.append(u)

    for block in re.finditer(r'"edge_sidecar_to_children"[\s\S]{0,50000}', page):
        for m in re.finditer(r'"display_url"\s*:\s*"(https:[^"\\]+(?:\\u0026[^"\\]*)*)"', block.group(0)):
            push(m.group(1))
    for block in re.finditer(r'"carousel_media"[\s\S]{0,80000}', page):
        for m in re.finditer(r'"display_url"\s*:\s*"(https:[^"\\]+(?:\\u0026[^"\\]*)*)"', block.group(0)):
            push(m.group(1))
    for m in re.finditer(r'<img[^>]+src=["\'](https://scontent[^"\']+)["\']', page, re.I):
        if re.search(r"/v/t51\.[\d.]+-15/", m.group(1)):
            push(m.group(1))
    for m in re.finditer(r'"display_url"\s*:\s*"(https:[^"\\]+(?:\\u0026[^"\\]*)*)"', page):
        push(m.group(1))
    if not found:
        push(meta(page, "og:image"))

    unique: list[str] = []
    seen: set[str] = set()
    for u in found:
        k = cache_key(u)
        if k in seen:
            continue
        seen.add(k)
        unique.append(u)
    return unique[:20]


def collect_video(page: str) -> str | None:
    v = meta(page, "og:video") or meta(page, "og:video:secure_url")
    if v:
        return v
    m = re.search(r'"video_url"\s*:\s*"(https:[^"\\]+(?:\\u0026[^"\\]*)*)"', page)
    return decode_entities(m.group(1)) if m else None


def parse_platform(url: str) -> str:
    host = urlparse(url).hostname or ""
    host = host.replace("www.", "").lower()
    if "threads" in host:
        return "threads"
    if "instagram" in host or "instagr.am" in host:
        return "instagram"
    return "unknown"


def ig_shortcode(url: str) -> str | None:
    m = re.search(r"/(?:p|reel|reels|tv|share)/([A-Za-z0-9_-]+)", url)
    return m.group(1) if m else None


async function_fetch(url: str) -> str:
    async with httpx.AsyncClient(follow_redirects=True, timeout=25.0) as client:
        r = await client.get(
            url,
            headers={
                "User-Agent": UA,
                "Accept": "text/html,application/xhtml+xml",
                "Accept-Language": "en-US,en;q=0.9",
            },
        )
        return r.text


# fix invalid syntax - use proper async def
async def fetch_html(url: str) -> tuple[str, str]:
    async with httpx.AsyncClient(follow_redirects=True, timeout=25.0) as client:
        r = await client.get(
            url,
            headers={
                "User-Agent": UA,
                "Accept": "text/html,application/xhtml+xml",
                "Accept-Language": "en-US,en;q=0.9",
            },
        )
        return str(r.url), r.text


@app.get("/health")
def health() -> dict[str, Any]:
    return {"ok": True, "service": "keepclip-python-resolve"}


@app.get("/resolve")
async def resolve(url: str = Query(..., min_length=8)) -> dict[str, Any]:
    platform = parse_platform(url)
    if platform == "unknown":
        return {"ok": False, "error": "Unsupported URL", "code": "unsupported_url"}

    final_url, page = await fetch_html(url)
    images = collect_images(page)
    play = collect_video(page)
    caption = decode_entities(
        meta(page, "og:description") or meta(page, "og:title") or ""
    )
    username = "instagram" if platform == "instagram" else "threads"

    if platform == "instagram":
        code = ig_shortcode(url) or ig_shortcode(final_url)
        if code:
            try:
                _, emb = await fetch_html(f"https://www.instagram.com/p/{code}/embed/captioned/")
                for u in collect_images(emb):
                    if cache_key(u) not in {cache_key(x) for x in images}:
                        images.append(u)
                if not play:
                    play = collect_video(emb)
            except Exception:
                pass
            # oembed handle
            try:
                async with httpx.AsyncClient(timeout=12.0) as client:
                    oe = await client.get(
                        "https://api.instagram.com/oembed/",
                        params={"url": f"https://www.instagram.com/p/{code}/", "omitscript": "true"},
                        headers={"User-Agent": UA},
                    )
                    if oe.is_success:
                        title = decode_entities(oe.json().get("title") or "")
                        hm = re.match(r"^([A-Za-z0-9._]+)\s+on\s+", title)
                        if hm:
                            username = hm.group(1)
                        cm = re.match(
                            r"^[A-Za-z0-9._]+\s+on\s+[A-Za-z]+\s+\d{1,2},\s+\d{4}:\s*[\"“]?([\s\S]*?)[\"”]?\.?\s*$",
                            title,
                        )
                        if cm:
                            caption = cm.group(1).strip().strip('"“”')
            except Exception:
                pass
            video_id = code
            link = f"https://www.instagram.com/p/{code}/"
        else:
            video_id = "ig_unknown"
            link = final_url
    else:
        m = re.search(r"/@([^/]+)/post/([A-Za-z0-9_-]+)", final_url)
        if m:
            username, video_id = m.group(1), m.group(2)
            link = f"https://www.threads.net/@{username}/post/{video_id}"
        else:
            video_id = "th_unknown"
            link = final_url

    if not images and not play:
        return {
            "ok": False,
            "error": "Media unavailable from public page (private, deleted, or blocked).",
            "code": "media_unavailable",
        }

    pure_video = bool(play) and not images and ("/reel" in url.lower())
    note = None
    status = "ok"
    if images and len(images) < 5 and platform == "instagram":
        status = "partial"
        note = (
            "Public free extract often returns only a subset of carousel slides. "
            "All publicly accessible images were kept."
        )

    return {
        "ok": True,
        "extraction_status": status,
        "extraction_note": note,
        "media_count": 1 if pure_video else len(images) or (1 if play else 0),
        "source": "python_worker",
        "video": {
            "videoId": video_id,
            "link": link.split("?")[0],
            "caption": (caption or f"{platform} post")[:500],
            "username": username,
            "authorName": username,
            "publishedAt": "",
            "duration": 1 if pure_video else 0,
            "hue": 280 if platform == "instagram" else 220,
            "views": 0,
            "mediaType": "video" if pure_video else "library",
            "platform": platform,
            "images": [] if pure_video else images,
            "playUrl": play if pure_video else (None if images else play),
            "coverUrl": (images[0] if images else None),
            "downloadUrl": play if pure_video else None,
            "source": "python_worker",
        },
    }
