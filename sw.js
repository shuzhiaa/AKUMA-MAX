/* Akuma Max Service Worker —— 离线外壳 + 词库缓存 */
/*
   版本变更即换缓存名：activate 时自动清除旧缓存。

   ★ 这个数字必须每次发版都改。改之前踩过的坑：
     CACHE 一直停在 v29，而站内资源走的是「缓存优先 + 后台更新」，
     于是浏览器永远先返回缓存里的旧 JS 包，用户看到的还是几天前的页面。
     表现就是「你说修好了，但我这儿完全没变」——不是没修，是没发出去。
   v30：暴力提升（测评 / 排期 / 训练链 / 每题独立计时）；success/warning 配色修复。
   v31：逐题独立超时（不再全局共享）；翻译/写作作答格式提示；抽题轮换；
        分批内容生成（3 天/批，带条数校验）；结果页加 95% 置信区间；
        暴力提升独立三段式骨架。
   v36：选词填空改为整篇 10 空共享 15 词池（词直接填入句子）；
        单选选中锁定/再点取消、不自动跳题；匹配一段一句；
        错因扩到 10 类（解码 6 + 解释 4）；同卷重测不计进步。
   v32：交卷不再设门槛（原「至少答一题客观题」会让只做主观题的用户永远交不了卷）。
   v94：isHashed 正则放宽 hash 长度（6–12 位）——
        原来写死 {8} 位，而 Vite 的 base64 hash 有 8 位也有 9 位，
        结尾还可能是 _ 或 -。实测 index-CXc6iddy.js（9 位）被判成非 hashed，
        于是走错缓存分支，离线时构建产物进不去 → 白屏。
   v93：缓存写入加 waitUntil ——
        之前 caches.open(...).then(c => c.put(...)) 是悬空 Promise，
        SW 可能在写入完成前被终止：实测访问一次后缓存里只剩 4 个外壳文件，
        assets/*.js 与 lexicon.json 都没进去 → 离线打开白屏。
   v92：离线导航修复（同步 PR #1）——
        1) 导航请求成功后把页面本身写入缓存，离线时先按原 URL 取回，
           找不到才退回 index.html。此前 mobile.html 离线会被换成完整版首页，
           若没开过完整版（JS 未缓存）就是白屏。
        2) activate 时把当前已打开的页面补进缓存：首次访问时页面不经过 SW，
           不补的话第一次断网仍然打不开。
        3) 只清理本应用（akuma-max-）的旧缓存。Cache Storage 按 origin 共享，
           同一 github.io 域名下其他项目的缓存不能被误删。
   v95：不再向本机回环端口发探活请求（侧车地址只认用户配置）。
   v96：阅读器三版改造（划词卡片：译文走双语对照那套翻译、短解释独立成一次请求、
        译文按句单元缓存、点词查词、点外部即收起）。
   v97：全站英语单词可点（统一 ClickableText）+ 所有浮层可拖动（统一 useDragPanel）。
   v98：换掉 60 篇范文里的真超纲词（连六级真题都没考过的 171 → 14；
        剩余 12 个是词库归档问题，不是难度问题）。
   v99：4 篇抽象词密度超阈值的范文逐句改写，句式审计 60/60 全过。
   v100：范文例题数据同步改写后的正文（240 条 locate 逐字对齐）；
        词库定级加 df≤3 基础词下限 + 所有格词形还原，消掉归档噪声。
   v101：词汇闸门收紧到「超纲=0」（真题里考过的不算、专名不算）；
        例题 locate 闸门接进 npm run build 预检；3 处偏难抽象词换成朴素说法。
   v102：范文扩充到 125 篇（新增 65 篇 2021-2025 动漫/科技/文化题材，成为主体）；
        AI 缓存 TTL/去重/片段复用、追问落库+IME 修复、照搬版朗读/本句义/自动短语、
        例题题干去模板化、范文续读。
   v103：通用滚动位置恢复（切换板块再回来不回到顶部）。
   v107：本地网关（Magpie/码道 DeepSeek V4.1 Flash）翻译请求加 reasoning_effort=minimal，
        避免思考烧光 max_tokens 后 content 为空导致「AI 返回了空内容」翻译失败。
v108：AI 范文板块重做——105 篇阅读范文核心词密度对齐四级真题（每百词 11+）；
        短语引擎按句段/标点切分，禁止跨句拼假短语，点短语内任意词显示整条释义；
        每篇阅读范文增加「短词填空 / 长篇阅读理解」可切换融合题；
        新增翻译 15 篇（中国文化 10 + 高频题材 5）与作文 10 篇（10 种公式结构）。
   v109：范文正文按段落切分（45 篇单段长文拆为 3–5 段），双语对照逐段对齐；
        短语弹窗在旧缓存下不显示的问题随新资源一并刷新。
   v110：照搬版（clone）阅读器也把整条短语传进词弹窗——此前只有自用版/融合版
        显示「关联短语」，照搬版点 green 词只出单词卡。
   v111：105 篇阅读范文词汇难度整体上调：长度≥8 的词占比 9.5%→14.7%，
        每篇不同长词 56→76；重点词表扩到 24 个/篇。
*/
const CACHE = "akuma-max-v111";
const CACHE_PREFIX = "akuma-max-";
const SHELL = ["./", "./index.html", "./manifest.webmanifest", "./icon.svg"];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)));
  self.skipWaiting();
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(
        keys
          .filter((k) => k.startsWith(CACHE_PREFIX) && k !== CACHE)
          .map((k) => caches.delete(k)),
      );
      // 补缓存当前已打开、且在本 SW 作用域内的页面。
      // 首次访问时页面不经过 SW，不补的话「第一次断网」仍然打不开。
      try {
        const cache = await caches.open(CACHE);
        const wins = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
        await Promise.all(
          wins.map((c) => {
            const u = new URL(c.url);
            u.hash = "";
            if (!u.href.startsWith(self.registration.scope)) return null;
            return cache.match(u.href, { ignoreSearch: true }).then((hit) =>
              hit ? null : cache.add(u.href).catch(() => {}),
            );
          }),
        );
      } catch (_) {}
    })(),
  );
  self.clients.claim();
});

self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);

  // 页面导航：网络优先并写入缓存；离线时先按原 URL 取回
  // （mobile.html / demo/ 各回各的），找不到才退回完整版 index.html。
  if (req.mode === "navigate") {
    e.respondWith(
      fetch(req)
        .then((res) => {
          if (res && res.ok && url.origin === self.location.origin) {
            const copy = res.clone();
            const saving = caches.open(CACHE).then((c) => c.put(req, copy)).catch(() => {});
            // 写缓存失败不能影响已拿到的网络响应
            try {
              e.waitUntil(saving);
            } catch (_) {}
          }
          return res;
        })
        .catch(() =>
          caches
            .match(req, { ignoreSearch: true })
            .then((r) => r || caches.match("./index.html"))
            .then((r) => r || caches.match("./")),
        ),
    );
    return;
  }

  // 站内静态资源
  if (url.origin === self.location.origin) {
    // 带内容 hash 的构建产物（assets/index-XXXX.js）：
    // 文件名本身就变了，缓存优先只会让「新版本永远发不出去」。
    // 这里走网络优先，失败回退缓存（离线仍可用）。
    // hash 长度不固定：Vite 的 base64 hash 会出现 8 位、9 位，结尾还可能是 _ 或 -
    // （实测 index-CXc6iddy.js 是 9 位、index-CH--vQoX.js 是 7 位含两个 -）。
    // 原来写死 {8} 会把这些文件误判成「非 hashed」，结果离线缓存里进不去 → 白屏。
    const isHashed = /\/assets\/.+-[A-Za-z0-9_-]{6,12}\.(js|css|woff2?|png|svg)$/.test(url.pathname);
    if (isHashed) {
      e.respondWith(
        fetch(req)
          .then((res) => {
            if (res && res.ok) {
              const copy = res.clone();
              // 必须 waitUntil：否则 SW 可能在 put 完成前被终止，
              // 结果就是「访问过但没缓存」，离线打开白屏（实测复现过）。
              e.waitUntil(caches.open(CACHE).then((c) => c.put(req, copy)).catch(() => {}));
            }
            return res;
          })
          .catch(() => caches.match(req)),
      );
      return;
    }

    // 词库 / 例句 / 真题 JSON 这类大文件：缓存优先 + 后台更新
    // （它们不带 hash，体积大，重复下载代价高）
    e.respondWith(
      caches.match(req).then((cached) => {
        const network = fetch(req)
          .then((res) => {
            if (res && res.ok) {
              const copy = res.clone();
              // 同上：后台更新也必须 waitUntil，否则大 JSON（词库 4MB）写不进去。
              e.waitUntil(caches.open(CACHE).then((c) => c.put(req, copy)).catch(() => {}));
            }
            return res;
          })
          .catch(() => cached);
        return cached || network;
      }),
    );
  }
  // 跨域（Wikimedia 图片/音频）：直接网络，不缓存
});
