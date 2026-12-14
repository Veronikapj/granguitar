#!/usr/bin/env python3
"""원본 그랑기타 게시판(granguitar.co.kr/shop) 글을 정적 JSON으로 옮긴다.

사용법:
    python3 -I tools/import_boards.py <작업폴더> [게시판...]

- 목록 페이지를 끝까지 넘기며 글 번호와 목록 정보(공지, 조회수, 답글, 썸네일)를 모은다.
- 글마다 상세 페이지를 받아 제목, 작성자, 작성일, 본문, 첨부파일 이름, 댓글을 뽑는다.
- 본문 HTML은 허용 목록 방식으로 정리하고(스크립트, 인라인 스타일, 이벤트 속성 제거),
  이미지 주소는 images/boards/<게시판>/ 아래 로컬 경로로 바꾼다.
- 결과: <작업폴더>/boards/<게시판>.json, 이미지 목록 <작업폴더>/images.tsv
  (이미지는 download_images()가 받는다)

원본 첨부파일은 회원 로그인이 있어야 받을 수 있어 이름만 옮긴다.
"""
import html
import json
import os
import re
import sys
import time
import urllib.parse
import urllib.request
from html.parser import HTMLParser

BASE = "http://www.granguitar.co.kr/shop/bbs/"
UA = "Mozilla/5.0 (granguitar-archive-import)"
BOARDS = ["news", "notice", "concert", "review", "movie", "music", "as", "guitar", "qna"]
DELAY = 0.25


def fetch(url, retries=3):
    for i in range(retries):
        try:
            req = urllib.request.Request(url, headers={"User-Agent": UA})
            with urllib.request.urlopen(req, timeout=30) as r:
                return r.read().decode("utf-8", errors="replace")
        except Exception as e:  # noqa: BLE001
            if i == retries - 1:
                raise
            time.sleep(1 + i * 2)
    return ""


# ---------------------------------------------------------------------------
# 본문 정리 (허용 목록)
# ---------------------------------------------------------------------------
ALLOWED = {
    "p", "br", "img", "a", "strong", "b", "em", "i", "u", "ul", "ol", "li",
    "table", "thead", "tbody", "tr", "td", "th", "blockquote", "h1", "h2",
    "h3", "h4", "h5", "h6", "div", "iframe", "hr", "pre",
}
VOID = {"br", "img", "hr"}
DROP_CONTENT = {"script", "style", "noscript", "object", "embed", "form", "button", "select", "textarea"}
YT = re.compile(r"^(?:https?:)?//(?:www\.)?youtube(?:-nocookie)?\.com/embed/([\w-]{6,20})")


class Sanitizer(HTMLParser):
    def __init__(self, img_cb):
        super().__init__(convert_charrefs=True)
        self.out = []
        self.stack = []
        self.drop = 0
        self.img_cb = img_cb

    def handle_starttag(self, tag, attrs):
        if tag in DROP_CONTENT:
            self.drop += 1
            return
        if self.drop or tag not in ALLOWED:
            return
        a = dict(attrs)
        if tag in ("h1", "h2", "h3", "h5", "h6"):
            tag = "h4"
        if tag == "img":
            src = self.img_cb(a.get("src") or "")
            if src:
                alt = html.escape(a.get("alt") or "", quote=True)
                self.out.append(f'<img src="{html.escape(src, quote=True)}" alt="{alt}" loading="lazy">')
            return
        if tag == "iframe":
            m = YT.match(a.get("src") or "")
            if m:
                self.out.append(
                    f'<div class="post-video"><iframe src="https://www.youtube.com/embed/{m.group(1)}" '
                    'title="YouTube video" allowfullscreen loading="lazy"></iframe></div>')
            self.drop += 1  # iframe 내부 텍스트는 버린다
            self.stack.append("__iframe")
            return
        if tag == "a":
            href = (a.get("href") or "").strip()
            if href.startswith(("http://", "https://")):
                self.out.append(f'<a href="{html.escape(href, quote=True)}" target="_blank" rel="noopener noreferrer">')
            else:
                self.out.append("<a>")
        elif tag in ("td", "th"):
            extra = "".join(f' {k}="{int(a[k])}"' for k in ("colspan", "rowspan") if (a.get(k) or "").isdigit())
            self.out.append(f"<{tag}{extra}>")
        elif tag in VOID:
            self.out.append(f"<{tag}>")
            return
        else:
            self.out.append(f"<{tag}>")
        self.stack.append(tag)

    def handle_endtag(self, tag):
        if tag in DROP_CONTENT:
            self.drop = max(0, self.drop - 1)
            return
        if tag == "iframe" and "__iframe" in self.stack:
            while self.stack:
                t = self.stack.pop()
                if t == "__iframe":
                    break
            self.drop = max(0, self.drop - 1)
            return
        if self.drop:
            return
        if tag in ("h1", "h2", "h3", "h5", "h6"):
            tag = "h4"
        if tag in self.stack:
            while self.stack:
                t = self.stack.pop()
                self.out.append(f"</{t}>")
                if t == tag:
                    break

    def handle_data(self, data):
        if not self.drop:
            self.out.append(html.escape(data, quote=False))

    def result(self):
        while self.stack:
            t = self.stack.pop()
            if t != "__iframe":
                self.out.append(f"</{t}>")
        s = "".join(self.out).replace("\xa0", " ")
        # 빈 문단/연속 줄바꿈 정리
        s = re.sub(r"<p>\s*(<br>\s*)*</p>", "", s)
        s = re.sub(r"(<br>\s*){3,}", "<br><br>", s)
        return s.strip()


def text_of(fragment):
    t = re.sub(r"<br\s*/?>", "\n", fragment, flags=re.I)
    t = re.sub(r"<[^>]+>", "", t)
    t = html.unescape(t).replace("\xa0", " ")
    return re.sub(r"[ \t]+", " ", t).strip()


# ---------------------------------------------------------------------------
# 목록 페이지
# ---------------------------------------------------------------------------
WR = re.compile(r"bo_table=(\w+)&(?:amp;)?wr_id=(\d+)")


def parse_list(page_html, board):
    """목록 한 페이지 → [{id, notice, views, reply, thumb, list_date}]"""
    body = page_html.split('<div id="container">', 1)[-1].split('<div id="footer">', 1)[0]
    blocks = re.split(r"(?=<tr[\s>])|(?=<dl[\s>])", body)
    rows = []
    for b in blocks:
        ids = [m.group(2) for m in WR.finditer(b) if m.group(1) == board]
        if not ids:
            continue
        wid = ids[0]
        cells = re.findall(r"<td[^>]*>(.*?)</td>", b, flags=re.S)
        views = None
        if cells:
            last = text_of(cells[-1])
            if last.replace(",", "").isdigit():
                views = int(last.replace(",", ""))
        thumb = None
        for src in re.findall(r'<img[^>]+src="([^"]+)"', b):
            if "/data/" in src:
                thumb = src
                break
        yt = re.search(r'youtube\.com/embed/([\w-]{6,20})', b)
        date = re.search(r"(\d{4}-\d{2}-\d{2})", text_of(b))
        title = ""
        for m in re.finditer(r'<a[^>]+wr_id=%s[^>]*>(.*?)</a>' % wid, b, flags=re.S):
            t = text_of(re.sub(r'<span class="(?:sound_only|cnt_cmt)">.*?</span>', "", m.group(1), flags=re.S))
            if t:
                title = t
                break
        rows.append({
            "list_title": title,
            "secret": "icon_secret" in b or 'alt="비밀글"' in b,
            "id": wid,
            "notice": bool(re.search(r">\s*공지\s*<|\[공지\]|class=\"notice", b)),
            "views": views,
            "reply": "icon_reply" in b or 'alt="답변글"' in b,
            "thumb": thumb,
            "youtube": yt.group(1) if yt else None,
            "list_date": date.group(1) if date else None,
        })
    return rows


def collect_ids(board, log):
    seen, order = {}, []
    page = 1
    while True:
        url = f"{BASE}board.php?bo_table={board}&page={page}"
        rows = parse_list(fetch(url), board)
        new = [r for r in rows if r["id"] not in seen]
        for r in rows:
            if r["id"] in seen:
                # 공지는 페이지마다 반복된다: 빠진 정보만 채운다
                for k, v in r.items():
                    if seen[r["id"]].get(k) in (None, False) and v:
                        seen[r["id"]][k] = v
                continue
            seen[r["id"]] = r
            order.append(r["id"])
        log(f"  {board} p{page}: {len(rows)}행, 새 글 {len(new)}")
        if not new:
            break
        page += 1
        time.sleep(DELAY)
    return [seen[i] for i in order]


# ---------------------------------------------------------------------------
# 상세 페이지
# ---------------------------------------------------------------------------
def parse_view(page_html, img_cb):
    def grab(pattern):
        m = re.search(pattern, page_html, flags=re.S)
        return m.group(1) if m else ""

    title = text_of(grab(r'<p class="viewTitle">(.*?)</p>'))
    top = grab(r'<ul class="viewTop">(.*?)</ul>')
    lis = re.findall(r"<li[^>]*>(.*?)</li>", top, flags=re.S)
    meta = text_of(lis[-1]) if lis else ""
    author, _, when = meta.partition("|")
    files = [text_of(f) for f in re.findall(r'class="view_file_download".*?<strong>(.*?)</strong>', top, flags=re.S)]

    imgs = grab(r'<div id="bo_v_img">(.*?)</div>')
    con = grab(r'<div id="bo_v_con">(.*?)<!-- } 본문 내용 끝 -->')
    con = re.sub(r"</div>\s*$", "", con.strip())
    san = Sanitizer(img_cb)
    san.feed(imgs + con)
    san.close()

    comments = []
    cblock = page_html.split('<div class="comment">', 1)[-1]
    for cid, ul in re.findall(r'<ul id="c_(\d+)">(.*?)</ul>', cblock, flags=re.S):
        name = re.search(r'<li class="commName">(.*?)</li>', ul, flags=re.S)
        body = re.search(r'<li class="commCon">(.*?)</li>', ul, flags=re.S)
        spans = re.findall(r"<span[^>]*>(.*?)</span>", name.group(1) if name else "", flags=re.S)
        comments.append({
            "id": cid,
            "author": text_of(spans[0]) if spans else "",
            "date": text_of(spans[1]) if len(spans) > 1 else "",
            "content": text_of(body.group(1)) if body else "",
        })

    when = when.strip()
    m = re.match(r"(\d{2})-(\d{2})-(\d{2})(?:\s+(\d{2}:\d{2}))?", when)
    date = f"20{m.group(1)}-{m.group(2)}-{m.group(3)}" if m else ""
    return {
        "title": title,
        "author": author.strip(),
        "date": date,
        "time": (m.group(4) if m and m.group(4) else ""),
        "content": san.result(),
        "files": files,
        "comments": comments,
    }


def make_img_cb(board, images):
    def cb(src):
        src = html.unescape(src.strip())
        if not src:
            return None
        url = urllib.parse.urljoin(BASE, src)
        p = urllib.parse.urlparse(url)
        if "granguitar.co.kr" not in p.netloc:
            return url if p.scheme == "https" else None  # 외부 http 이미지는 혼합 콘텐츠라 버림
        if "/data/" not in p.path:
            return None  # 스킨 아이콘 등
        name = os.path.basename(p.path)
        local = f"images/boards/{board}/{name}"
        images[url] = local
        return local
    return cb


def import_board(board, outdir, log):
    images = {}
    cb = make_img_cb(board, images)
    rows = collect_ids(board, log)
    posts = []
    for i, r in enumerate(rows, 1):
        v = parse_view(fetch(f"{BASE}board.php?bo_table={board}&wr_id={r['id']}"), cb)
        thumb = cb(r["thumb"]) if r["thumb"] else None
        secret = r["secret"] or not v["title"]
        posts.append({
            "id": f"{board}-{r['id']}",
            "wrId": int(r["id"]),
            "board": board,
            "notice": r["notice"],
            "reply": r["reply"],
            "views": r["views"],
            "secret": secret,
            "title": v["title"] or r["list_title"],
            "author": v["author"] or "그랑기타",
            "date": v["date"] or r["list_date"] or "",
            "time": v["time"],
            "thumb": thumb,
            "youtube": r["youtube"],
            "content": "" if secret else v["content"],
            "files": v["files"],
            "comments": v["comments"],
        })
        if i % 25 == 0:
            log(f"  {board}: 상세 {i}/{len(rows)}")
        time.sleep(DELAY)
    os.makedirs(os.path.join(outdir, "boards"), exist_ok=True)
    with open(os.path.join(outdir, "boards", f"{board}.json"), "w", encoding="utf-8") as f:
        json.dump({"board": board, "source": f"{BASE}board.php?bo_table={board}",
                   "posts": posts}, f, ensure_ascii=False, indent=1)
    with open(os.path.join(outdir, "images.tsv"), "a", encoding="utf-8") as f:
        for url, local in images.items():
            f.write(f"{url}\t{local}\n")
    log(f"{board}: 글 {len(posts)}개, 이미지 {len(images)}개")


def download_images(outdir, repo, log):
    seen = set()
    with open(os.path.join(outdir, "images.tsv"), encoding="utf-8") as f:
        pairs = [l.rstrip("\n").split("\t") for l in f if l.strip()]
    ok = fail = 0
    for url, local in pairs:
        if local in seen:
            continue
        seen.add(local)
        dest = os.path.join(repo, local)
        if os.path.exists(dest):
            continue
        os.makedirs(os.path.dirname(dest), exist_ok=True)
        try:
            req = urllib.request.Request(url, headers={"User-Agent": UA})
            with urllib.request.urlopen(req, timeout=60) as r:
                data = r.read()
            with open(dest, "wb") as out:
                out.write(data)
            ok += 1
        except Exception as e:  # noqa: BLE001
            fail += 1
            log(f"  이미지 실패 {url}: {e}")
        time.sleep(0.1)
    log(f"이미지 받음 {ok}, 실패 {fail}")


if __name__ == "__main__":
    outdir = sys.argv[1]
    args = sys.argv[2:]
    log = lambda m: print(m, flush=True)  # noqa: E731
    if args and args[0] == "--images":
        download_images(outdir, args[1], log)
    else:
        for b in (args or BOARDS):
            import_board(b, outdir, log)
