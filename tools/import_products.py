#!/usr/bin/env python3
"""원본 그랑기타 쇼핑몰(granguitar.co.kr/shop/shop) 상품을 정적 JSON으로 옮긴다.

사용법:
    python3 -I tools/import_products.py <작업폴더>

결과: <작업폴더>/products.json, 이미지 목록 <작업폴더>/product_images.tsv
(이미지는 import_boards.py의 --images 방식과 같게 download_images()로 받는다)

- 카테고리(10~50, 45 포함)와 악세서리 하위분류의 상품 목록을 모두 넘긴다.
- 상품마다 이름, 요약, 가격, 정보표, 선택옵션(연결된 옵션 트리, 추가금액, 재고),
  상품 이미지, 상세설명(허용 목록 HTML), 사용후기, 상품문의, 관련상품을 뽑는다.
"""
import html
import json
import os
import re
import sys
import time
import urllib.parse
import urllib.request

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from import_boards import Sanitizer, text_of, UA  # noqa: E402

SHOP = "http://www.granguitar.co.kr/shop/shop/"
CATEGORIES = ["10", "20", "30", "40", "45", "50"]
DELAY = 0.25


def fetch(url, data=None):
    body = urllib.parse.urlencode(data).encode() if data else None
    for i in range(3):
        try:
            req = urllib.request.Request(url, data=body, headers={"User-Agent": UA})
            with urllib.request.urlopen(req, timeout=30) as r:
                return r.read().decode("utf-8", errors="replace")
        except Exception:  # noqa: BLE001
            if i == 2:
                raise
            time.sleep(1 + 2 * i)
    return ""


def list_items(ca_id):
    """카테고리의 상품 id를 목록 순서대로"""
    ids, page = [], 1
    title = ""
    subcats = []
    while True:
        h = fetch(f"{SHOP}list.php?ca_id={ca_id}&page={page}")
        if page == 1:
            m = re.search(r"<title>([^|<]*)", h)
            title = (m.group(1) if m else "").replace("상품리스트", "").strip()
            for sid, label in re.findall(r'list\.php\?ca_id=(%s\w\w)"[^>]*>([^<]+)' % ca_id, h):
                name = re.sub(r"\s*\(\d+\)\s*$", "", label.strip())
                if (sid, name) not in subcats:
                    subcats.append((sid, name))
        body = h.split('<div id="container">', 1)[-1].split('<div id="footer">', 1)[0]
        new = [i for i in dict.fromkeys(re.findall(r"item\.php\?it_id=(\d+)", body)) if i not in ids]
        if not new:
            break
        ids += new
        page += 1
        time.sleep(DELAY)
    return title, ids, subcats


def option_tree(it_id, labels, first_values):
    """연결 옵션을 itemoption.php로 끝까지 펼친다 → [{path:[..], price, stock}]"""
    out = []
    n = len(labels)

    def walk(idx, path, values):
        for v in values:
            if idx + 1 == n:
                name, _, rest = v.partition(",")
                price, _, stock = rest.partition(",")
                out.append({"path": path + [html.unescape(name)],
                            "price": int(price or 0), "stock": int(stock or 0)})
            else:
                opt_id = "\x1e".join(path + [v])
                h = fetch(f"{SHOP}itemoption.php",
                          {"it_id": it_id, "opt_id": opt_id, "idx": idx, "sel_count": n})
                nxt = [html.unescape(x) for x in re.findall(r'<option value="([^"]+)"', h)]
                time.sleep(DELAY)
                walk(idx + 1, path + [v], nxt)

    walk(0, [], first_values)
    return out


def parse_item(it_id, img_cb):
    h = fetch(f"{SHOP}item.php?it_id={it_id}")
    grab = lambda p: (re.search(p, h, flags=re.S) or [None, ""])[1]  # noqa: E731

    info_block = grab(r'<div class="detailInfo">(.*?)<!-- 선택옵션 시작')
    name = text_of(grab(r'<div class="detailInfo">\s*<p>(.*?)</p>'))
    subtitle = text_of(grab(r'<div class="detailInfo">\s*<p>.*?</p>\s*<span>(.*?)</span>'))
    price = int(grab(r'id="it_price" value="(\d+)"') or 0)
    info = {}
    for dt, dd in re.findall(r"<dt>(.*?)</dt>\s*<dd[^>]*>(.*?)</dd>", info_block, flags=re.S):
        k, v = text_of(dt), text_of(re.sub(r"<input[^>]*>", "", dd))
        if k and k != "판매가격":
            info[k] = v
    buy_area = grab(r'<div class="detailInfo">(.*?)naverPayButton')
    soldout = 'id="sit_ov_soldout"' in buy_area

    # 선택옵션
    labels = [text_of(x) for x in re.findall(r'<label for="it_option_\d+">(.*?)</label>', h)]
    first = re.search(r'<select id="it_option_1"[^>]*>(.*?)</select>', h, flags=re.S)
    first_values = [html.unescape(v) for v in re.findall(r'<option value="([^"]+)"', first.group(1))] if first else []
    options = option_tree(it_id, labels, first_values) if labels else []

    # 추가옵션 (supply)
    supplies = []
    for sid, sel in re.findall(r'<select id="it_supply_(\d+)"[^>]*>(.*?)</select>', h, flags=re.S):
        lab = text_of(grab(r'<label for="it_supply_%s">(.*?)</label>' % sid))
        vals = []
        for v in re.findall(r'<option value="([^"]+)"', sel):
            nm, _, rest = html.unescape(v).partition(",")
            pr, _, st = rest.partition(",")
            vals.append({"name": nm, "price": int(pr or 0), "stock": int(st or 0)})
        supplies.append({"label": lab, "values": vals})

    # 상품 이미지 (큰 이미지 페이지에서 원본 주소)
    images = []
    for no in dict.fromkeys(re.findall(r"largeimage\.php\?it_id=%s&(?:amp;)?no=(\d+)" % it_id, h)):
        lh = fetch(f"{SHOP}largeimage.php?it_id={it_id}&no={no}")
        m = re.search(r'<img[^>]+src="([^"]*data/item/[^"]+)"', lh)
        if m:
            local = img_cb(m.group(1))
            if local:
                images.append(local)
        time.sleep(DELAY)

    # 상세설명
    desc_html = grab(r"<!--detail_content-->\s*<div class=\"detailCon\">(.*?)<!--product_spec-->")
    desc_html = re.sub(r"</div>\s*$", "", desc_html.strip())
    san = Sanitizer(img_cb)
    san.feed(desc_html)
    san.close()
    has_spec = "title_spec.gif" in h

    # 사용후기
    reviews = []
    use_block = grab(r'id="sit_use"(.*?)id="sit_qa"') or grab(r'<!-- 사용후기 목록 시작 \{ -->(.*?)<!-- \} 사용후기 목록 끝 -->')
    for row in re.findall(r"<tr>(.*?)</tr>", use_block, flags=re.S):
        tds = [text_of(x) for x in re.findall(r"<td[^>]*>(.*?)</td>", row, flags=re.S)]
        if len(tds) >= 4 and "없습니다" not in tds[0]:
            reviews.append({"author": tds[0], "content": tds[1], "date": tds[2], "score": tds[3]})

    # 상품문의 (itemqa.php로 모든 페이지)
    qa = []
    page = 1
    while True:
        qh = h if page == 1 else fetch(f"{SHOP}itemqa.php?it_id={it_id}&page={page}")
        block = (re.search(r'<ol id="sit_qa_ol">(.*?)</ol>', qh, flags=re.S) or [None, ""])[1] \
            or (re.search(r'<!-- 상품문의 목록 시작 \{ -->(.*?)<!-- \} 상품문의 목록 끝 -->', qh, flags=re.S) or [None, qh])[1]
        found = 0
        for num, title, author, date, status in re.findall(
                r'<tr>\s*<td><b>(\d+)</b></td>\s*<td>(.*?)</td>\s*<td>(.*?)</td>\s*<td>(.*?)</td>\s*<td[^>]*>(.*?)</td>', block, flags=re.S):
            found += 1
            secret = "icon_secret" in title
            q = re.search(r'id="sit_qa_li_title1_%s"[^>]*>.*?<td[^>]*>(.*?)</td>' % num, block, flags=re.S)
            a = re.search(r'id="sit_qa_li_title2_%s"[^>]*>.*?<td[^>]*>(.*?)</td>' % num, block, flags=re.S)
            qa.append({
                "num": int(num),
                "title": text_of(re.sub(r"<img[^>]*>", "", title)),
                "secret": secret,
                "author": text_of(author),
                "date": "20" + text_of(date) if re.match(r"\d{2}-\d{2}-\d{2}$", text_of(date)) else text_of(date),
                "status": text_of(status),
                # 비밀글은 질문·답변 모두 옮기지 않는다
                "question": "" if secret else (text_of(re.sub(r"</p>", "\n", q.group(1))) if q else ""),
                "answer": "" if secret else (text_of(re.sub(r"</p>", "\n", a.group(1))) if a else ""),
            })
        if not found or f"page={page + 1}" not in qh:
            break
        page += 1
        time.sleep(DELAY)

    related = list(dict.fromkeys(re.findall(r"item\.php\?it_id=(\d+)", grab(r"<!--relation_product-->(.*?)<!-- \} 상품진열"))))
    related = [r for r in related if r != it_id]

    dvr = [text_of(x) for x in re.findall(r"<li>(.*?)</li>", grab(r"<!--delivery-->(.*?)</ul>"), flags=re.S)]
    ex = [text_of(x) for x in re.findall(r"<li>(.*?)</li>", grab(r"<!--exchange-->(.*?)</ul>"), flags=re.S)]

    return {
        "id": it_id,
        "name": name,
        "subtitle": subtitle,
        "price": price,
        "soldout": soldout,
        "info": info,
        "optionLabels": labels,
        "options": options,
        "supplies": supplies,
        "images": images,
        "description": san.result(),
        "hasSpecChart": has_spec,
        "reviews": reviews,
        "qa": qa,
        "related": related,
        "_dvr": dvr,
        "_ex": ex,
    }


def main(outdir):
    images = {}

    def img_cb(src):
        src = html.unescape((src or "").strip())
        if not src:
            return None
        url = urllib.parse.urljoin(SHOP, src)
        p = urllib.parse.urlparse(url)
        if "granguitar.co.kr" not in p.netloc:
            return url if p.scheme == "https" else None
        if "/data/" not in p.path:
            return None
        name = os.path.basename(p.path)
        sub = "item" if "/data/item/" in p.path else "editor"
        local = f"images/products/{sub}/{name}"
        images[url] = local
        return local

    categories, items, order = [], {}, []
    for ca in CATEGORIES:
        title, ids, subcats = list_items(ca)
        print(f"카테고리 {ca} {title}: {len(ids)}개, 하위분류 {len(subcats)}", flush=True)
        cat = {"id": ca, "title": title, "items": ids, "subcategories": []}
        for sid, sname in subcats:
            _, sids, _ = list_items(sid)
            cat["subcategories"].append({"id": sid, "title": sname, "items": sids})
            print(f"  하위 {sid} {sname}: {len(sids)}개", flush=True)
        categories.append(cat)
        for i in ids:
            if i not in order:
                order.append(i)

    for n, it in enumerate(order, 1):
        items[it] = parse_item(it, img_cb)
        if n % 10 == 0:
            print(f"  상품 {n}/{len(order)}", flush=True)
        time.sleep(DELAY)

    # 배송/교환 안내는 모든 상품이 같다: 하나만 남긴다
    first = next(iter(items.values()), {})
    shipping = {"delivery": first.get("_dvr", []), "exchange": first.get("_ex", [])}
    for v in items.values():
        v.pop("_dvr", None)
        v.pop("_ex", None)

    os.makedirs(outdir, exist_ok=True)
    with open(os.path.join(outdir, "products.json"), "w", encoding="utf-8") as f:
        json.dump({"source": SHOP, "categories": categories, "items": items, "shipping": shipping},
                  f, ensure_ascii=False, indent=1)
    with open(os.path.join(outdir, "product_images.tsv"), "w", encoding="utf-8") as f:
        for url, local in images.items():
            f.write(f"{url}\t{local}\n")
    print(f"상품 {len(items)}개, 이미지 {len(images)}개")


if __name__ == "__main__":
    main(sys.argv[1])
