"""Run from the project root. Serve both versions under identical Pages-style paths."""

import gzip
import json
import re
import sys
from functools import lru_cache
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from statistics import median
from subprocess import check_output
from threading import Thread
from urllib.parse import unquote, urlsplit

from playwright.sync_api import sync_playwright

ROOT = Path(".perf/site").resolve() if "--site" in sys.argv else Path.cwd()
BASE = "635dc22ebc104f68a6096ca5e4f14a9781e08cd1"
PREFIX = "/AKUMA-MAX/"
TYPES = {
    ".html": "text/html; charset=utf-8",
    ".js": "text/javascript",
    ".css": "text/css",
    ".json": "application/json",
    ".webmanifest": "application/manifest+json",
    ".svg": "image/svg+xml",
    ".ogg": "audio/ogg",
    ".png": "image/png",
}
ORIGINAL = {
    f: check_output(["git", "show", f"{BASE}:{f}"])
    for f in ("index.html", "mobile.html", "sw.js", "assets/index-BzoLKf3i.js")
}
ROUND1 = {
    f: Path(".perf/round1", f).read_bytes() for f in ("index.html", "mobile.html")
}
ROUND1["assets/index-3607ebfae9ce.js"] = Path(
    "benchmarks/index-3607ebfae9ce.js"
).read_bytes()
ROUND1["sw.js"] = Path("benchmarks/round1-sw.js").read_bytes()
VERSIONS = ("v111", "round1", "optimized")
TITLE = "Spirited Away: A Girl Learns to Be Brave"


@lru_cache(None)
def data(version, name):
    reference = {"v111": ORIGINAL, "round1": ROUND1}.get(version, {})
    raw = reference[name] if name in reference else (ROOT / name).read_bytes()
    if name.endswith((".js", ".html", ".css", ".json", ".svg", ".webmanifest")):
        return gzip.compress(raw, 6, mtime=0)
    return raw


class Handler(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"

    def log_message(self, *args):
        pass

    def do_GET(self):
        path = unquote(urlsplit(self.path).path)
        name = path.removeprefix(PREFIX)
        if not name or name.endswith("/"):
            name += "index.html"
        if name.startswith(self.server.fail):
            self.send_error(503)
            return
        file = (ROOT / name).resolve()
        if (
            not path.startswith(PREFIX)
            or not file.is_relative_to(ROOT)
            or name.startswith(".")
            or file.suffix not in TYPES
            or (
                not file.is_file()
                and not (self.server.version == "round1" and name in ROUND1)
            )
        ):
            self.send_error(404)
            return
        body = data(self.server.version, name)
        self.send_response(200)
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Content-Type", TYPES[file.suffix])
        if body[:2] == b"\x1f\x8b":
            self.send_header("Content-Encoding", "gzip")
        self.send_header("Cache-Control", "max-age=600")
        self.end_headers()
        self.wfile.write(body)


def open_page(browser, version, slow=False):
    server.version = version
    context = browser.new_context(
        viewport={"width": 1365, "height": 840}, locale="zh-CN"
    )
    page = context.new_page()
    page.set_default_timeout(8000)
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.on("request", lambda r: requests.append(r.url))
    requests.clear()
    if slow:
        cd = context.new_cdp_session(page)
        cd.send("Network.enable")
        cd.send(
            "Network.emulateNetworkConditions",
            {
                "offline": False,
                "latency": 80,
                "downloadThroughput": 1250000,
                "uploadThroughput": 500000,
                "connectionType": "cellular4g",
            },
        )
    page.add_init_script("""(()=>{
      const mo = new MutationObserver(()=>{
        const s=document.getElementById("root")?.textContent||"";
        const visible=location.hash==="#/library" ? s.includes("21,430") && s.includes("pron. 你；你们")
          : s.includes("学新词") && s.includes("开始复习");
        if(visible){
          mo.disconnect();
          requestAnimationFrame(()=>requestAnimationFrame(()=>window.readyAt=performance.now()));
        }
      });
      mo.observe(document,{childList:true,subtree:true,characterData:true});
    })()""")
    return page


def start(page, path=""):
    page.goto(url + path, wait_until="commit")
    return round(page.wait_for_function("window.readyAt").json_value(), 1)


def wait_sw(page):
    page.wait_for_function("!!navigator.serviceWorker.controller")
    page.evaluate("()=>navigator.serviceWorker.ready.then(()=>true)")
    page.wait_for_timeout(250)


def measure(page, selector, needle, query=None):
    page.evaluate(
        """([selector,needle,ev])=>{
      let start;
      window.elapsed=null;
      const mo=new MutationObserver(()=>{
        if(!document.body.textContent.includes(needle))return;
        mo.disconnect();
        requestAnimationFrame(()=>requestAnimationFrame(()=>window.elapsed=performance.now()-start));
      });
      document.querySelector(selector).addEventListener(ev,()=>{
        start=performance.now();
        mo.observe(document.body,{childList:true,subtree:true,characterData:true})
      },{capture:true,once:true})
    }""",
        [selector, needle, "input" if query is not None else "click"],
    )
    item = page.locator(selector).first
    if query is None:
        item.click()
    else:
        item.fill(query)
    return round(
        page.wait_for_function("window.elapsed", timeout=60000).json_value(), 1
    )


def route(page, key, needle):
    return measure(page, 'a[href="#/' + key + '"]', needle)


def bench(browser, version):
    row = {}
    page = open_page(browser, version)
    row["home"] = start(page)
    wait_sw(page)
    start(page)
    wait_sw(page)
    row["warm"] = start(page)
    wait_sw(page)
    page.context.close()

    page = open_page(browser, version)
    row["library"] = start(page, "#/library")
    page.wait_for_timeout(350)
    row["externalURLs"] = len({x for x in requests if x.startswith("https:")})
    page.context.close()

    page = open_page(browser, version)
    row["mobile"] = start(page, "mobile.html")
    page.context.close()

    page = open_page(browser, version)
    start(page)
    wait_sw(page)
    row["toLibrary"] = route(page, "library", "pron. 你；你们")
    page.wait_for_timeout(400)
    for query, needle, count in [
        ("apple", "n. 苹果", 5),
        ("书", "书籍封套", 60),
        ("study", "study skills", 6),
        ("book", "bookcase", 36),
        ("苹果", "苹果酒", 2),
    ]:
        row[query] = measure(page, "input", needle, query)
        assert page.locator("button.text-left span.font-semibold").count() == count
    for key, needle in [
        ("study", "8816"),
        ("exam", "35 套"),
        ("gallery", "4,498"),
        ("ai-essays", TITLE),
    ]:
        row["route-" + key] = route(page, key, needle)
    page.context.close()
    return row


def learning_records(page):
    return page.evaluate("""async()=>{
      const db=await new Promise(resolve=>{
        const request=indexedDB.open("akuma-max")
        request.onsuccess=()=>resolve(request.result)
      })
      const tx=db.transaction(["cards","reviews"])
      const rows=await Promise.all(["cards","reviews"].map(key=>new Promise(resolve=>{
        const request=tx.objectStore(key).getAll()
        request.onsuccess=()=>resolve(request.result)
      })))
      db.close()
      return rows
    }""")


def compare_ratings(browser):
    # Fixed clock and jitter only here, never in timed runs.
    records = []
    for version in ("v111", "optimized"):
        page = open_page(browser, version)
        page.clock.set_fixed_time("2026-12-16T04:00:00Z")
        page.goto(url + "#/settings")
        cards = [
            {
                "word": w,
                "due": "2026-12-15T00:00:00.000Z",
                "fm": 1,
                "difficulty": 5,
                "direction": 1,
                "reps": 0,
                "lapses": 0,
                "state": 0,
            }
            for w in ["apple", "book", "time", "you"]
        ]
        if version == "optimized":
            page.once("dialog", lambda dialog: dialog.accept())
        upload = page.locator("input[type=file]")
        upload.set_input_files(
            {
                "name": "ratings.json",
                "mimeType": "application/json",
                "buffer": json.dumps({"cards": cards, "reviews": []}).encode(),
            }
        )
        page.get_by_text("导入成功", exact=False).first.wait_for()
        route(page, "study", "学新词 4")
        page.get_by_text("学新词 4", exact=True).click()
        page.evaluate("Math.random = () => 0.4")
        for i, label in enumerate(["忘记", "模糊", "认识", "牢记", "认识"]):
            page.get_by_text("显示释义与例句", exact=True).first.click()
            page.get_by_text(label, exact=True).first.click()
            needle = "会话完成" if i == 4 else f"第 {i + 2} / 5 张"
            page.wait_for_function(
                "s=>document.body.textContent.includes(s)", arg=needle
            )
        rows = learning_records(page)
        assert [row["rating"] for row in rows[1]] == [1, 2, 3, 4, 3]
        records.append(rows)
        if version == "optimized":
            route(page, "settings", "学习者档案")
            upload.set_input_files(
                {
                    "name": "bad.json",
                    "mimeType": "application/json",
                    "buffer": b'{"cards":[{"word":"partial"}],"reviews":[{"id":{}}]}',
                }
            )
            page.get_by_text("导入失败", exact=False).first.wait_for()
            assert learning_records(page) == rows
        page.context.close()
    assert records[0] == records[1], records
    print("All four ratings, same-session relearning, due dates and rollback OK")


def journey(page):
    # Private synthetic history. Pick tail entries outside the first CET4 chapter.
    words = [
        w["w"] for w in json.loads(Path("lexicon.json").read_bytes())["words"][-500:]
    ]
    cards = [
        {
            "word": w,
            "due": "2032-01-01T00:00:00.000Z",
            "last_review": "2026-01-01T12:00:00.000Z",
            "fm": 5,
            "difficulty": 6,
            "direction": 1,
            "reps": 10,
            "lapses": 0,
            "state": 2,
        }
        for w in words
    ]
    reviews = [
        {
            "id": i + 1,
            "ts": 1735689600000 + 60000 * i,
            "word": words[i % len(words)],
            "rating": 3,
            "mode": "review",
            "interval": 5,
            "direction": 1,
            "fm": 5,
        }
        for i in range(5000)
    ]
    backup = json.dumps(
        {"app": "Akuma Max", "version": 8, "cards": cards, "reviews": reviews}
    ).encode()
    route(page, "settings", "学习者档案")
    page.evaluate("""()=>{
      document.querySelector('input[type=file]').addEventListener("change",()=>{
        const start=performance.now()
        const mo=new MutationObserver(()=>{
          if (document.body.textContent.includes("导入成功")) {
            mo.disconnect()
            requestAnimationFrame(()=>requestAnimationFrame(()=>window.restoredAt=performance.now()-start))
          }
        })
        mo.observe(document.body,{subtree:true,childList:true,characterData:true})
      },{once:true,capture:true})
    }""")
    if server.version == "optimized":
        page.once("dialog", lambda dialog: dialog.accept())
    page.locator("input[type=file]").set_input_files(
        {"name": "history.json", "mimeType": "application/json", "buffer": backup}
    )
    restore = page.wait_for_function("window.restoredAt", timeout=60000).json_value()
    gallery = route(page, "gallery", "4,498")
    page.locator("main button").filter(has_text="4,498").first.click()
    page.locator("main button").filter(has_text="第 1 章").first.click()
    page.get_by_text("整章加入（50）", exact=True).evaluate(
        'e=>e.dataset.bench="chapter"'
    )
    chapter = measure(page, "[data-bench=chapter]", "50 词 · 已加入 50")
    page.get_by_text("整章加入（0）", exact=True).wait_for()
    study = route(page, "study", "学新词 50")
    page.get_by_text("学新词 50", exact=True).first.click()
    page.get_by_text("显示释义与例句", exact=True).first.click()
    score = measure(page, 'main button[title^="顺利想起"]', "第 2 / 50 张")
    # Read back both stores independently of React state after timing.
    saved = learning_records(page)
    assert len(saved[0]) == 550 and len(saved[1]) == 5001
    by_word = {row["word"]: row for row in saved[0]}
    assert [by_word[word] for word in words] == cards and saved[1][:-1] == reviews
    latest = saved[1][-1]
    assert (
        latest["rating"] == 3
        and latest["id"] == 5001
        and by_word[latest["word"]]["reps"] == 1
    )
    return {
        "restore": round(restore, 1),
        "historyGallery": gallery,
        "chapter": chapter,
        "historyStudy": study,
        "score": score,
    }


def run_bench(browser):
    results = {v: [] for v in VERSIONS}
    for i in range(7):
        order = VERSIONS[i % 3 :] + VERSIONS[: i % 3]
        for version in order:
            row = bench(browser, version)
            if i < 5:
                for key, path in [("slowHome", ""), ("slowLibrary", "#/library")]:
                    page = open_page(browser, version, True)
                    row[key] = start(page, path)
                    page.wait_for_function(
                        "performance.getEntriesByType('resource').some(r=>r.name.includes('/lexicon') && r.name.endsWith('.json'))"
                    )
                    page.context.close()
                page = open_page(browser, version)
                start(page)
                wait_sw(page)
                row.update(journey(page))
                page.context.close()
            results[version].append(row)
            print(i + 1, version, row, flush=True)
            Path(".perf/round2-results.json").write_text(
                json.dumps(results, indent=2, ensure_ascii=False), encoding="utf8"
            )
            assert not errors, errors
    for key in results["v111"][0]:
        values = [
            median(row[key] for row in results[v] if key in row) for v in VERSIONS
        ]
        print(key, *values)


def verify(browser):
    original = ORIGINAL["mobile.html"].decode().split('<script type="module">')[0]
    inline = json.JSONDecoder().raw_decode(
        original.split("window.__LC_DATA__ = ", 1)[1]
    )[0]
    blocks = re.findall(
        r'<script type="application/json" data-file="([^"]+)">(.*?)</script>',
        Path("mobile.html").read_text(encoding="utf8"),
        re.DOTALL,
    )
    assert len(blocks) == 98 and {k: json.loads(v) for k, v in blocks} == inline
    assert len(inline) == 98 and len(inline["lexicon.json"]["words"]) == 21430
    assert (
        len([k for k in inline if k.startswith("exams/") and k != "exams/index.json"])
        == 68
    )
    print("98 inline datasets identical, 21430 words, 68 papers")

    for version in VERSIONS:
        page = open_page(browser, version)
        start(page)
        wait_sw(page)
        for key, needle in [
            ("assistant", "它替你盯着的事"),
            ("saves", "AI 生成的内容"),
            ("brute", "42 个判分单元"),
            ("quiz", "四选一词义"),
            ("grammar", "45 道练习"),
            ("confused", "312 条"),
            ("writing", "写作台"),
            ("test", "分层抽样"),
            ("coach", "自定义训练"),
            ("settings", "学习者档案"),
            ("gallery", "4,498"),
            ("exam", "35 套"),
            ("ai-essays", TITLE),
        ]:
            route(page, key, needle)
        assert page.locator('[data-testid="essay-list"] > button').count() == 105
        page.locator(
            '[data-testid="essay-list"] > button'
        ).last.scroll_into_view_if_needed()
        page.get_by_text(TITLE, exact=True).first.scroll_into_view_if_needed()
        page.get_by_text(TITLE, exact=True).first.click()
        page.get_by_text("双语对照", exact=True).first.wait_for()
        assert "命中 13 处短语" in page.locator("main").inner_text()
        page.get_by_text("长篇阅读理解", exact=True).first.click()
        page.get_by_text("短词填空", exact=True).first.click()
        requests.clear()
        route(page, "library", "pron. 你；你们")
        if version == "optimized":
            page.wait_for_timeout(350)
            assert not any(
                "dictvoice?" in u or "Special:FilePath/En-" in u for u in requests
            )
        measure(page, "input", "n. 苹果", "apple")
        rows = page.locator("button.text-left span.font-semibold")
        assert rows.all_inner_texts() == [
            "apple",
            "pineapple",
            "grapple",
            "dappled",
            "dapple",
        ]
        measure(page, "input", "书籍封套", "书")
        page.get_by_text("加载更多", exact=True).first.click()
        assert rows.count() == 94
        measure(page, "input", "pron. 你；你们", "")
        if version == "optimized":
            requests.clear()
            page.locator('button[title^="美音"]').first.click()
            page.wait_for_timeout(350)
            assert any("dictvoice?audio=you" in u for u in requests), requests
        page.get_by_text("you", exact=True).first.click()
        page.get_by_text("I miss you.", exact=True).first.wait_for(state="attached")
        page.get_by_text("加入学习", exact=True).first.click()
        page.get_by_text("该词已在学习列表中", exact=False).first.wait_for()
        page.keyboard.press("Escape")
        route(page, "study", "学新词 1")
        page.get_by_text("学新词 1", exact=True).first.click()
        page.get_by_text("显示释义与例句", exact=True).first.click()
        page.get_by_text("认识", exact=True).first.click()
        page.get_by_text("会话完成", exact=True).first.wait_for()
        page.reload()
        page.get_by_text("累计已学 1 词", exact=False).first.wait_for()
        if version != "optimized":
            # Keep this isolated profile and its learning data while upgrading the worker.
            wait_sw(page)
            page.evaluate(
                "()=>fetch('./index.html').then(r=>r.text()).then(t=>t.length)"
            )
            server.version = "optimized"
            page.evaluate("""async()=>{
              const reg=await navigator.serviceWorker.ready
              await caches.open("unrelated-test")
              await reg.update()
              const worker=reg.installing || reg.waiting || reg.active
              if (worker.state!=="activated") await new Promise((resolve,reject)=>{
                worker.onstatechange=()=>{
                  if(worker.state==="activated") resolve()
                  if(worker.state==="redundant") reject(Error("Upgrade failed"))
                }
              })
            }""")
            keys = page.evaluate("()=>caches.keys()")
            assert len(keys) == 2 and any(
                key.startswith("akuma-max-v114-") for key in keys
            ), keys
            assert page.evaluate("()=>caches.has('unrelated-test')")
            cd = page.context.new_cdp_session(page)
            cd.send("Network.enable")
            cd.send("Network.setCacheDisabled", {"cacheDisabled": True})
            page.context.set_offline(True)
            page.goto(url + "index.html#/study")
            page.get_by_text("累计已学 1 词", exact=False).first.wait_for()
            assert (
                re.search(
                    r"assets/index-[0-9a-f]+\.js",
                    Path("index.html").read_text(encoding="utf8"),
                )[0]
                in page.content()
            )
        page.context.close()
        print(version, "routes, search, detail, study, reload OK", flush=True)

    for version in VERSIONS:
        for visits in (1, 2):
            page = open_page(browser, version)
            for _ in range(visits):
                start(page)
                wait_sw(page)
            c = page.context
            page.close()
            page = c.new_page()
            cd = c.new_cdp_session(page)
            cd.send("Network.enable")
            cd.send("Network.setCacheDisabled", {"cacheDisabled": True})
            c.set_offline(True)
            page.goto(url + "#/library")
            expected = version != "v111" or visits == 2
            if expected:
                page.get_by_text("you", exact=True).first.wait_for()
                route(page, "ai-essays", TITLE)
                route(page, "grammar", "45 道练习")
            else:
                page.wait_for_timeout(1000)
                assert "21,430" not in page.locator("body").inner_text()
            print(version, visits, "offline library", expected)
            c.close()

    page = open_page(browser, "optimized")
    page.context.set_offline(True)
    page.goto((ROOT / "mobile.html").as_uri() + "#/library")
    page.get_by_text("you", exact=True).first.wait_for()
    route(page, "ai-essays", TITLE)
    route(page, "exam", "35 套")
    page.context.close()
    print("Offline file navigation OK")

    page = open_page(browser, "optimized")
    page.set_viewport_size({"width": 390, "height": 844})
    page.emulate_media(reduced_motion="reduce")
    start(page, "#/library")
    assert page.evaluate("document.documentElement.scrollWidth") == 390
    rows = page.locator("button.text-left span.font-semibold")
    assert rows.count() == 60
    rows.last.click()
    page.get_by_text("I read his book.", exact=True).first.wait_for(state="attached")
    assert page.locator('[data-slot="sheet-content"]').first.evaluate(
        "node => parseFloat(getComputedStyle(node).animationDuration) < 0.001"
    )
    page.context.close()

    page = open_page(browser, "optimized")
    page.goto(url + "#/placement")
    page.get_by_text("会一个个给你看单词", exact=False).first.wait_for()
    page.goto(url + "demo/")
    page.get_by_text("演示 · 示例数据", exact=True).first.wait_for()
    page.context.close()
    print("Narrow viewport, placement and demo OK")


def flows(browser, repeat=5):
    # Wall-clock time from navigation through visible confirmation. Include the
    # actual clicks, focus, typing, React transitions and all intervening work.
    results = {v: [] for v in VERSIONS}
    for i in range(repeat):
        for version in VERSIONS[i % 3 :] + VERSIONS[: i % 3]:
            page = open_page(browser, version)
            start(page)
            route(page, "library", "pron. 你；你们")
            measure(page, "input", "n. 苹果", "apple")
            page.locator("button.text-left").filter(has_text="n. 苹果").first.click()
            dialog = page.get_by_role("dialog")
            dialog.get_by_text("加入学习", exact=True).click()
            dialog.get_by_text("该词已在学习列表中", exact=False).first.wait_for()
            added = page.evaluate("performance.now()")
            page.keyboard.press("Escape")
            route(page, "study", "学新词 1")
            page.get_by_text("学新词 1", exact=True).first.click()
            page.get_by_text("显示释义与例句", exact=True).first.click()
            page.get_by_text("认识", exact=True).first.click()
            page.get_by_text("会话完成", exact=True).first.wait_for()
            elapsed = page.evaluate("performance.now()")
            page.reload()
            page.get_by_text("累计已学 1 词", exact=False).first.wait_for()
            page.context.close()
            row = {"add": round(added, 1), "complete": round(elapsed, 1)}
            results[version].append(row)
            print(version, row, flush=True)
    Path(".perf/flows.json").write_text(json.dumps(results, indent=2), encoding="utf8")


def verify_review(browser):
    page = open_page(browser, "optimized")
    page.goto(url + "#/settings")
    page.get_by_text("学习者档案", exact=True).first.wait_for()
    link = page.locator('a[href="#/library"]').first
    link.focus()
    for state in ("collapsed", "expanded"):
        page.keyboard.press("Control+b")
        page.locator(f'[data-state="{state}"]').first.wait_for(state="attached")
        assert link.evaluate("el=>el===document.activeElement")
    print("Ctrl+B keyboard focus OK")

    card = {
        "word": "apple",
        "due": "2030-01-01T00:00:00Z",
        "fm": 1,
        "reps": 0,
        "difficulty": 4,
        "lapses": 0,
        "direction": 1,
        "state": 0,
    }
    tables = [
        "exams",
        "aiPapers",
        "annotations",
        "brute",
        "aiSaves",
        "essayExamAnswers",
    ]
    page.evaluate(
        """async ([card,tables])=>{
        localStorage.setItem('memo:apple','note')
        localStorage.setItem('ai:cache2:test','example')
        localStorage.setItem('unrelated','untouched')
        const db=await new Promise(resolve=>{
          const req=indexedDB.open("akuma-max")
          req.onsuccess=()=>resolve(req.result)
        })
        const tx=db.transaction(db.objectStoreNames,'readwrite')
        tx.objectStore('meta').put({key:'settings',ttsKey:'test-voice',
            doubao:{apiKey:'test-model',model:'mock',baseUrl:'https://example.invalid'}})
        tx.objectStore('cards').put(card)
        for(const name of [...tables,'aiCalls']) tx.objectStore(name).put({id:'one',key:'one'})
        await new Promise(resolve=>tx.oncomplete=resolve)
        db.close()
    }""",
        [card, tables],
    )
    page.reload()
    page.locator("input[type=password]").filter(visible=True).last.wait_for()

    def download(label):
        with page.expect_download() as wait:
            page.get_by_role("button", name=label, exact=True).click()
        return json.loads(wait.value.path().read_bytes())

    def upload(data):
        page.locator("input[type=file]").set_input_files(
            {
                "name": "test.json",
                "mimeType": "application/json",
                "buffer": json.dumps(data).encode(),
            }
        )

    backup = download("导出")
    assert backup["cards"] == [card] and backup["memos"] == {"memo:apple": "note"}
    assert not any(
        key in json.dumps(backup) for key in ("test-model", "test-voice", "aiCalls")
    )
    assert all(len(backup[key]) == 1 for key in tables)
    page.get_by_label("包含明文密钥").check()
    page.once("dialog", lambda dialog: dialog.accept())
    private = download("导出")
    assert private["settings"]["ttsKey"] == "test-voice"
    assert private["settings"]["doubao"]["apiKey"] == "test-model"
    assert not page.get_by_label("包含明文密钥").is_checked()
    messages = []

    def cancel(dialog):
        messages.append(dialog.message)
        dialog.dismiss()

    with page.expect_event("dialog"):
        page.once("dialog", cancel)
        upload({"cards": []})
    assert "现有 1 张" in messages[0] and "替换为 0 张" in messages[0]
    assert learning_records(page)[0] == [card]
    upload({"cards": [], "memos": {"unrelated": "replaced"}})
    page.get_by_text("导入失败", exact=False).first.wait_for()
    assert page.evaluate("localStorage.unrelated") == "untouched"
    assert learning_records(page)[0] == [card]
    # A failure late in the transaction must roll back the clears and the snapshot.
    page.once("dialog", lambda d: d.accept())
    upload({"cards": [], "exams": [{}]})
    page.get_by_text("已保留原数据", exact=False).first.wait_for()
    assert learning_records(page)[0] == [card]
    page.once("dialog", lambda d: d.accept())
    upload({"cards": [], "settings": {"reviewLimit": 77, "dailyGoal": 33}})
    page.get_by_text("导入成功", exact=False).first.wait_for()
    assert page.get_by_label("单次复习上限").input_value() == "77"
    page.get_by_text("随机选词", exact=True).first.click()
    old = download("下载副本")
    assert old["cards"] == [card] and "test-model" not in json.dumps(old)
    page.reload()
    assert page.get_by_label("单次复习上限").input_value() == "77"
    assert download("导出")["settings"]["dailyGoal"] == 33

    for keep in (True, False):
        page.get_by_role("button", name="清空", exact=True).click()
        checkbox = page.get_by_label("保留设置、个人档案与密钥")
        if keep:
            checkbox.check()
        else:
            assert not checkbox.is_checked()
        with page.expect_navigation():
            page.get_by_role("button", name="确认清空", exact=True).click()
        page.get_by_text("学习者档案", exact=True).first.wait_for()
        assert page.evaluate("localStorage.unrelated") == "untouched"
        assert page.evaluate(
            "!localStorage['ai:cache2:test'] && !localStorage['memo:apple']"
        )
        stores = page.evaluate("""async()=>{
            const db=await new Promise(resolve=>{
                const req=indexedDB.open("akuma-max")
                req.onsuccess=()=>resolve(req.result)
            })
            const tx=db.transaction(db.objectStoreNames)
            const all={}
            for(const name of db.objectStoreNames) {
                const req=tx.objectStore(name).getAll()
                req.onsuccess=()=>all[name]=req.result
            }
            await new Promise(resolve=>tx.oncomplete=resolve)
            db.close()
            return all
        }""")
        assert all(not rows for key, rows in stores.items() if key != "meta")
        assert ("test-voice" in json.dumps(stores)) == keep
        assert "beforeImport" not in json.dumps(stores)
        if keep:
            page.once("dialog", lambda d: d.accept())
            upload(backup)
            page.get_by_text("导入成功", exact=False).first.wait_for()
            restored = download("导出")
            assert all(
                restored[key] == backup[key] for key in tables + ["cards", "memos"]
            )
    page.context.close()
    print(
        "Export, keys, recovery copy, cancel, rollback, settings, six stores and reset OK"
    )

    page = open_page(browser, "optimized")
    server.fail = ("assets/lexicon-",)
    page.goto(url + "#/library")
    retry = page.get_by_role("button", name="重试加载词库")
    retry.wait_for()
    assert "演示版不含" not in page.locator("body").inner_text()
    server.fail = ()
    retry.click()
    page.get_by_text("you", exact=True).first.wait_for()
    page.context.close()
    print("Lexicon failure and retry OK")

    page = open_page(browser, "optimized")
    server.fail = ("audio/words-index.json", "assets/essays-")
    start(page)
    wait_sw(page)
    server.fail = ()
    page.context.set_offline(True)
    page.goto(url + "index.html#/library")
    page.get_by_text("you", exact=True).first.wait_for()
    page.context.set_offline(False)
    route(page, "ai-essays", TITLE)
    page.context.close()
    print("Optional 503s, offline core and online essays recovery OK")

    for path, expected in [("a/b/c", ""), ("demo/a/b/c", "demo/")]:
        page = open_page(browser, "optimized")
        page.route(
            url + path,
            lambda route: route.fulfill(
                status=404, content_type="text/html", path=ROOT / "404.html"
            ),
        )
        page.goto(url + path, wait_until="commit")
        page.wait_for_url(url + expected + "#/a/b/c", wait_until="commit")
        page.wait_for_load_state("networkidle")
        page.context.close()
    print("Nested Pages redirects OK")

    page = open_page(browser, "optimized")
    start(page)
    wait_sw(page)
    print("500 cards and 5000 review records", journey(page))
    page.context.close()


def main():
    for version in VERSIONS:
        for f in [
            *ORIGINAL,
            "lexicon.json",
            "sentences.json",
            "audio/words-index.json",
            *(p.relative_to(ROOT).as_posix() for p in (ROOT / "assets").glob("*")),
        ]:
            data(version, f)
    with sync_playwright() as pw:
        browser = pw.chromium.launch(
            headless=True,
            args=[
                "--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE localhost",
                "--no-proxy-server",
            ],
        )
        print("Chromium", browser.version, flush=True)
        if "--review" in sys.argv:
            verify_review(browser)
        elif "--bench" in sys.argv:
            run_bench(browser)
        elif "--flows" in sys.argv:
            flows(browser)
        else:
            verify(browser)
            compare_ratings(browser)
            verify_review(browser)
        browser.close()
    assert not errors, errors


if __name__ == "__main__":
    errors = []
    requests = []
    server = ThreadingHTTPServer(("localhost", 0), Handler)
    server.fail = ()
    url = f"http://localhost:{server.server_port}{PREFIX}"
    Thread(target=server.serve_forever, daemon=True).start()
    main()
    server.shutdown()
