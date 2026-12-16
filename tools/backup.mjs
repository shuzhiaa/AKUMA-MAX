// Only these stores travel between devices. Keep AI call logs and meta local.
const backupStores = [
  "cards","reviews","essays","aiExamples","explanations","writings","aiTopics",
  "assessments","sentenceMarks","cloneCards","exams","aiPapers","annotations",
  "brute","aiSaves","essayExamAnswers"
]

async function snapshot(settings, includeKeys = false) {
  const rows = await Promise.all(backupStores.map(name => Re.getAll(name)))
  const data = Object.fromEntries(backupStores.map((name,i) => [name,rows[i]]))
  data.cards = data.cards.map(QM)
  const memos = Object.fromEntries(Object.keys(localStorage)
    .filter(key => key.startsWith("memo:")).map(key => [key,localStorage.getItem(key)]))
  const prefs = structuredClone(settings)
  if (!includeKeys) {
    delete prefs.ttsKey
    if (prefs.doubao) delete prefs.doubao.apiKey
  }
  return {app:"Akuma Max", version:9, exportedAt:Date.now(), ...data, settings:prefs, memos}
}

function downloadBackup(data, name) {
  const a = document.createElement("a")
  a.href = URL.createObjectURL(new Blob([JSON.stringify(data)],{type:"application/json"}))
  a.download = "akuma-max-" + name + "-" + ss(data.exportedAt) + ".json"
  a.click()
  URL.revokeObjectURL(a.href)
}

function parseBackup(text) {
  const data = JSON.parse(text)
  if (!Array.isArray(data?.cards) || (data.app && data.app !== "Akuma Max")) throw Error()
  data.reviews ??= []
  for (const key of backupStores) {
    if (key in data && !Array.isArray(data[key])) throw Error()
  }
  const words = new Set()
  for (const card of data.cards) {
    if (typeof card?.word !== "string" || !card.word.trim() || words.has(card.word) ||
        typeof card.due !== "string" || !Number.isFinite(Date.parse(card.due))) throw Error()
    words.add(card.word)
    // v111 also reads legacy stability-based schedules.
    if (!("fm" in card) && Number.isFinite(card.stability)) Object.assign(card, QM(card))
    if (card.fm !== Mt && !(Number.isInteger(card.fm) && card.fm >= 1 && card.fm <= 10)) throw Error()
  }
  for (const row of data.reviews) {
    if (typeof row?.word !== "string" || !row.word.trim() || !Number.isFinite(row.ts) ||
        ("id" in row && !Number.isSafeInteger(row.id))) throw Error()
  }
  // Keep the original importer's record checks, before any destructive write.
  const valid = {
    essays: row => row.id && row.content,
    aiExamples: row => row.word && Array.isArray(row.list),
    explanations: row => row.key && row.body,
    aiTopics: row => row.id && row.prompt,
    assessments: row => row.id && Number.isFinite(row.size),
    writings: row => row.id && row.content,
    sentenceMarks: row => row.id && row.docKey && Array.isArray(row.ids),
    cloneCards: row => row.id && row.docKey && Number.isFinite(row.start)
  }
  for (const [name,check] of Object.entries(valid)) {
    if (data[name] && !data[name].every(check)) throw Error()
  }
  data.memos ??= {}
  if (typeof data.memos !== "object" || Array.isArray(data.memos) ||
      Object.entries(data.memos).some(([key,value]) => !key.startsWith("memo:") || typeof value !== "string")) throw Error()
  const prefs = data.settings ?? {}
  if (typeof prefs !== "object" || Array.isArray(prefs)) throw Error()
  for (const [key,value] of Object.entries(prefs)) {
    if (Object.hasOwn(Gh,key) && Gh[key] !== null &&
        (value === null || Array.isArray(value) || typeof value !== typeof Gh[key])) throw Error()
  }
  if (prefs.doubao != null && (typeof prefs.doubao.model !== "string" ||
      typeof prefs.doubao.baseUrl !== "string" || typeof (prefs.doubao.apiKey ?? "") !== "string" ||
      !Array.isArray(prefs.doubao.customModels ?? []))) throw Error()
  if ([...Object.values(prefs.profile ?? {}), ...Object.values(prefs.hotkeys ?? {}),
      ...(prefs.doubao?.customModels ?? [])].some(value => typeof value !== "string")) throw Error()
  return data
}

async function importBackup(file, settings, acceptSettings, refresh, setTheme) {
  let data
  try {
    data = parseBackup(await file.text())
  } catch {
    De("导入失败，文件格式或记录无效。当前数据未改动。")
    return
  }
  const before = await snapshot(settings)
  if (!window.confirm("现有 " + before.cards.length + " 张卡片、" + before.reviews.length +
      " 条复习记录，将替换为 " + data.cards.length + " 张卡片、" + data.reviews.length +
      " 条复习记录。\n其他学习记录和助记按键合并，导入的设置将生效。仅导入可信备份。\n" +
      "本机仅保留最近一次导入前的副本（不含密钥）。确认导入？")) return
  const prefs = data.settings ?? {}
  const next = {...settings,...prefs,key:"settings",updatedAt:Date.now(),
    profile:{...settings.profile,...prefs.profile}, hotkeys:{...settings.hotkeys,...prefs.hotkeys}}
  const useKeys = (prefs.doubao?.apiKey || prefs.ttsKey) &&
    window.confirm("此备份含明文密钥。确认信任文件中的服务地址并导入密钥？取消将跳过文件中的密钥。")
  // Never pair an existing credential with an endpoint supplied by another device.
  if (prefs.doubao) {
    next.doubao = {...prefs.doubao, apiKey: (useKeys && prefs.doubao.apiKey) ||
      (settings.doubao?.baseUrl === prefs.doubao.baseUrl ? settings.doubao.apiKey : "")}
  } else if (settings.doubao?.apiKey) next.doubao = settings.doubao
  next.ttsKey = (useKeys && prefs.ttsKey) ||
    (next.ttsUrl === settings.ttsUrl && next.ttsLocalUrl === settings.ttsLocalUrl ? settings.ttsKey : "")
  const db = await LB()
  const names = backupStores.filter(name => name in data)
  const tx = db.transaction([...names,"meta"],"readwrite")
  const committed = new Promise((resolve,reject) => {
    tx.oncomplete = resolve
    tx.onabort = () => reject(tx.error)
  })
  try {
    const meta = tx.objectStore("meta")
    meta.put({key:"beforeImport",data:before})
    meta.put(next)
    for (const name of names) {
      const store = tx.objectStore(name)
      const replace = name === "cards" || name === "reviews"
      if (replace) store.clear()
      for (const row of data[name]) {
        if (replace) store.add(row)
        else store.put(row)
      }
    }
    for (const [key,value] of Object.entries(data.memos)) localStorage.setItem(key,value)
  } catch {
    tx.abort()
  }
  try {
    await committed
  } catch {
    for (const key of Object.keys(data.memos)) {
      if (key in before.memos) localStorage.setItem(key,before.memos[key])
      else localStorage.removeItem(key)
    }
    De("导入失败，记录无效或存储空间不足。已保留原数据。")
    return
  }
  acceptSettings(next)
  if (prefs.theme) setTheme(next.theme)
  localStorage.removeItem("study:session:v1")
  await refresh()
  De("导入成功，共 " + data.cards.length + " 张卡片、" + data.reviews.length + " 条复习记录")
}

async function clearLearning(keepSettings, settings) {
  const db = await LB()
  const tx = db.transaction(db.objectStoreNames,"readwrite")
  for (const name of db.objectStoreNames) tx.objectStore(name).clear()
  if (keepSettings) tx.objectStore("meta").put(settings)
  tx.onabort = () => De("清空失败，原数据已保留")
  tx.oncomplete = () => {
    const keys = ["study:session:v1","translate:cache:v1","grammar:aiquiz:v1","grammar:progress:v1",
      "grammar:openLesson:v1","coach:chat:v1","essay:recent:v1","writing:draft:v1","reading:essay:v1"]
    if (!keepSettings) keys.push("theme","akuma:marks-visible","explain:size","coach:tab:v1")
    for (const key of Object.keys(localStorage)) {
      if (keys.includes(key) || /^(memo|sensecard:v1|ai:cache2|ai:pin|aiask|insight:dismiss):/.test(key))
        localStorage.removeItem(key)
    }
    location.reload()
  }
}
