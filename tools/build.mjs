import {applyReview} from './review.mjs'
import {pack,unpack} from './lexicon.mjs'
import {inlineData} from './mobile.mjs'
import {split} from './split.mjs'
import { execFileSync } from 'node:child_process'
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { transformSync } from 'esbuild'
import { restore } from './restore.mjs'
import assert from 'node:assert/strict'

const original = path => execFileSync('git', ['show', '635dc22ebc104f68a6096ca5e4f14a9781e08cd1:' + path],
  {encoding:'utf8', maxBuffer:32*1024*1024})
const read = path => readFileSync(path,'utf8').replaceAll('\r\n','\n')
const hash = s => createHash('sha256').update(s).digest('hex').slice(0,12)
const compile = (source, minify = true) => {
  const result = transformSync(source, { charset: 'utf8', minifySyntax: true, minify, target:'esnext',
    supported: minify ? {'template-literal':false} : {} })
  assert.equal(result.warnings.length,0)
  return result.code
}
const old = 'index-BzoLKf3i.js'
// Never replace a later upstream release with the pinned v111 hotfix.
const current = read('index.html')
assert(current.includes('assets/'+old) || current.includes('assets/index-3b5942945430.js') ||
  read('sw.js').includes('akuma-max-v114-'+hash(current)+'"'),
  'Unknown release. Port the v111 changes to the upstream source before rebuilding.')
const script = original('assets/' + old)
const restored = compile(restore(script), false)
mkdirSync('.perf',{recursive:true})
writeFileSync('.perf/v111.js',restored)

let code = restored
// Match only once. A changed release must never silently skip a transformation.
function replace(pattern, replacement) {
  const hits = [...code.matchAll(new RegExp(pattern, 'g'))]
  assert.equal(hits.length,1,String(pattern))
  code = code.replace(pattern, () => replacement)
}
const search = read('tools/search.mjs').replace('export function mH','function mH')
replace(/function mH\([\s\S]*?\n\}/,search)
replace(/\[_0x1576ca, _0x5ea3a8\] = v.useState\(""\)/, '_0x1576ca = _0x297094')
replace(/  v\.useEffect\(\(\) => \{\n    const _0x51f711 = window\.setTimeout[\s\S]*?\}, \[_0x297094\]\);/,
  `  const savedWords = v.useMemo(() => new Set(_0xa57c0d.map(card => card.word)), [_0xa57c0d])
  v.useEffect(() => {
    if (!_0x3ad6b6 || !window.requestIdleCallback) return
    const task = window.requestIdleCallback(() => prepareSearch(_0x3ad6b6))
    return () => window.cancelIdleCallback(task)
  }, [_0x3ad6b6]);`)
replace(/_0xa57c0d\.some\(\(_0xe5c013\) => _0xe5c013\.word === _0x3f6f11\.w\)/, 'savedWords.has(_0x3f6f11.w)')
// Opt out only on the list. Keep player, accent, recording and TTS fallback paths intact.
replace(/function wa\(\{ word:/, 'function wa({ prefetch = true, word:')
replace(/_0x265ef7 && iN\(/,'prefetch && _0x265ef7 && iN(')
replace(/\[_0x265ef7, _0x4deb2f\]/,'[_0x265ef7, _0x4deb2f, prefetch]')
replace(/r\.jsx\(wa, \{ word: _0x3f6f11\.w \}\)/,'r.jsx(wa, {word:_0x3f6f11.w, prefetch:false})')
replace(/await \(await fetch\("\.\/lexicon\.json"\)\)\.json\(\)/, 'await nre()')
// Offscreen rows have a fixed two-line content box. Borders and padding are extra.
replace(/className: "flex w-full items-center gap-3 rounded-xl border border-border bg-card px-4 py-3 text-left transition-colors hover:border-primary\/40 hover:bg-primary\/\[0\.03\]"/,
  'style:{contentVisibility:"auto",containIntrinsicBlockSize:"auto 2.625rem"},className: "flex w-full items-center gap-3 rounded-xl border border-border bg-card px-4 py-3 text-left transition-colors hover:border-primary/40 hover:bg-primary/[0.03]"')
replace(/"data-testid": "essay-" \+ _0x27b187.id/,
  'style:{contentVisibility:"auto",containIntrinsicBlockSize:"auto 2.4375rem"},"data-testid": "essay-" + _0x27b187.id')


// Generate the previous single-file reference from the same pinned input.
const mobile = original('mobile.html')
assert(mobile.includes(script))
const r1Entry = 'index-3607ebfae9ce.js'
const r1Main = read('benchmarks/'+r1Entry)
assert.equal(hash(r1Main),'3607ebfae9ce')
const r1Mobile = mobile.replace(script, () => compile(code).trimEnd())
assert.equal(hash(r1Mobile),'96d0722dd99e')
mkdirSync('.perf/round1',{recursive:true})

writeFileSync('.perf/round1/mobile.html',r1Mobile)
writeFileSync('.perf/round1/index.html',original('index.html').replace(old,r1Entry))

// Round 2. Overlap the first IndexedDB reads with the initial React render.
replace(/function ss\(_0x19bab0\)/, 'let initialRecords = Promise.all([Oa.all(), po.all()]);\nfunction ss(_0x19bab0)')
replace(/const \[_0x201451, _0x47d574\] = await Promise.all\(\[Oa.all\(\), po.all\(\)\]\);/,
  'const pending = initialRecords ?? Promise.all([Oa.all(), po.all()]); initialRecords = null; const [_0x201451, _0x47d574] = await pending;')
replace(/Tae, \{ defaultOpen: !1,/, 'Tae, { defaultOpen: window.matchMedia("(min-width: 1280px)").matches,')
replace(/function rre\(/,read('tools/learning.mjs')+'\nfunction rre(')
// Keep the original rating calculation and log fields. A discontinuous ID
// means another write intervened, so read the complete ordered history.
replace(/return await Oa.put\(_0x47bbef\), await po.add\(/,
  'const saved = await commitReview(_0x47bbef, ')
replace(/\), await _0x475800\(\), _0x47bbef;\n  \}, \[_0x369e6e, _0x475800, _0x243bb8.memoryDirection\]/,
  `);
    const last = _0x2fc38b[_0x2fc38b.length - 1]?.id ?? 0
    const history = saved.review.id === last + 1 ? _0x2fc38b.concat(saved.review) : await po.all()
    _0x22bd04(saved.cards)
    _0x1a1655(history)
    return _0x47bbef
  }, [_0x369e6e, _0x2fc38b, _0x243bb8.memoryDirection]`)
replace(/loading: _0x5c0aac \} = Ra\(\)/, 'loading: _0x5c0aac, reviews: history } = Ra()')
replace(/\[_0xcaca4d, _0x207e34\] = v.useState\(\{ ratings: \[\] \}\)[\s\S]*?\n  \}, \[\]\);/,
  `_0x25da3b = !_0x5c0aac,
  _0xcaca4d = v.useMemo(() => ({
    ratings: history.slice(-60).filter(row=>row.mode !== "quiz").map(row=>row.rating).reverse(),
    lastAt: history[history.length - 1]?.ts
  }), [history]);`)
replace(/    const _0x429acf = \[\.\.\.new Set[\s\S]*?return _0x2c9906\.length && await _0x475800\(\), _0x2c9906\.length;/,
  `    const words = new Set(_0x32f79f.map(word => word.trim()).filter(Boolean))
    const {added,rows} = await insertWords(words, _0x369e6e, _0x243bb8.memoryDirection)
    if (added) _0x22bd04(rows.map(QM).sort((a,b)=>a.word < b.word ? -1 : a.word > b.word ? 1 : 0))
    return added`)
// Card-only mutations do not change the review history.
replace(/await Oa\.remove\(_0x15bafd\), await _0x475800\(\)/,
  'await Oa.remove(_0x15bafd), _0x22bd04(await Oa.all())')
replace(/await _0x475800\(\)\);\n  \}, \[_0x369e6e, _0x475800, _0x243bb8\.memoryDirection\]\), _0x4e55dc/,
  '_0x22bd04(await Oa.all()));\n  }, [_0x369e6e, _0x243bb8.memoryDirection]), _0x4e55dc')
replace(/addWord: _0x157e73/, 'addWord: _0x157e73, addWords: addChapter')
replace(/for \(const _0x3fcff3 of _0x157ba7\) await _0x157e73\(_0x3fcff3.w\);/,
  'await addChapter(_0x157ba7.map(word => word.w));')
replace(/_0x27988e = v.useMemo\(\(\) => _0x5122d4 \?[\s\S]*?(?=, _0x2943af = _0x27988e.find)/,
  `catalogs = v.useMemo(() => _0x5122d4 ? catalogGroups(_0x5122d4) : [], [_0x5122d4]),
  _0x27988e = v.useMemo(() => withProgress(catalogs, _0x4d87ae), [catalogs, _0x4d87ae])`)
// The daily totals have no sub-day dependencies. Leave due and upcoming time-sensitive.
replace(/\[_0x2fc38b, _0x5d17e5\]/, '[_0x2fc38b, ss(_0x5d17e5)]')
replace(/stats: ese\(_0x2fc38b, 30\), streak: tse\(_0x2fc38b\)/,
  'stats: v.useMemo(()=>ese(_0x2fc38b,30),[_0x2fc38b,ss(_0x5d17e5)]), streak: v.useMemo(()=>tse(_0x2fc38b),[_0x2fc38b,ss(_0x5d17e5)])')

applyReview(replace, read('tools/backup.mjs'))
writeFileSync('.perf/review.js', code)
const single = compile(code)
assert(!/<\/script/i.test(single))
const motion = '<style>\n' + read('tools/motion.css') + '</style>\n'
const mobileOutput = inlineData(mobile.replace(script, () => single.trimEnd()))
  .replace('</head>',motion+'</head>')

// Web payload only. The source lexicon remains available and unchanged.
const words = JSON.parse(read('lexicon.json')).words
const packed = JSON.stringify(pack(words))
assert.deepEqual(unpack(JSON.parse(packed)).words, words)
const lexFile = 'lexicon-' + hash(packed) + '.json'
replace(/fetch\("\.\/lexicon\.json"\)/, 'fetch("./assets/'+lexFile+'")')
replace(/return _0x4e6e38.json\(\);/, 'return _0x4e6e38.json().then(unpack);')
code += '\n' + unpack.toString()
// Move the self-contained essay and exercise tables behind the essay route.
let tables = ''
for (const name of ['G3e','oCe']) {
  const pattern = new RegExp('const '+name+' = \\[.*?(?=\\nfunction )','s')
  const match = code.match(pattern)
  assert(match && match[0].length > 300000)
  tables += match[0]+'\n'
  code = code.replace(pattern,'')
}
const essays = compile(tables + 'export { Hs, lCe, dCe }')
const chunk = 'essays-' + hash(essays) + '.js'
replace(/to: _0x17c35a.to, onClick: _0x26aaa7/,
  'to: _0x17c35a.to, onPointerEnter: _0x17c35a.to === "/ai-essays" ? warmEssays : undefined, onClick: _0x26aaa7')
replace(/function xCe\(\) \{/, `let Hs, lCe, dCe
async function loadEssays() {
  const data = await import("./${chunk}")
  Hs = data.Hs
  lCe = data.lCe
  dCe = data.dCe
}
function warmEssays() {
  if (!Hs) loadEssays().catch(() => {})
}
function EssayRoute() {
  const [state, setState] = v.useState(Hs ? "ready" : "loading")
  v.useEffect(() => {
    if (state !== "loading") return
    loadEssays().then(() => setState("ready"), () => setState("error"))
  }, [state])
  if (state === "ready") return r.jsx(xCe, {})
  if (state === "error") return r.jsx("button", {onClick:()=>setState("loading"), children:"范文加载失败，点此重试"})
  return r.jsx("p",{role:"status",children:"正在加载范文…"})
}
function xCe() {`)
replace(/element: r\.jsx\(xCe, \{\}\)/,'element: r.jsx(EssayRoute, {})')
const parts = split(code)
let routes = parts.main
const paths = []
for (const name of parts.pages) {
  const pattern = new RegExp('path: "([^"]+)", element: r.jsx\\('+name+', \\{\\}\\)')
  const path = routes.match(pattern)?.[1]
  assert(path, name)
  paths.push(path)
  routes = routes.replace(pattern, 'path: "'+path+'", element: r.jsx(FeaturePage, {name:"'+name+'"}, "'+path+'")')
}
routes = routes.replace('warmEssays : undefined, onClick: _0x26aaa7',
  'warmEssays : featurePaths.has(_0x17c35a.to) ? warmFeatures : undefined, onClick: _0x26aaa7')
const loader = `
const featurePaths = new Set(${JSON.stringify(paths)})
let features
async function loadFeatures() {
  features = await import("./features-BUILD_ID.js")
}
function warmFeatures() {
  if (!features) loadFeatures().catch(() => {})
}
function FeaturePage({name}) {
  const [state, set] = v.useState(features ? "ready" : "loading")
  v.useEffect(() => {
    if (state === "loading") loadFeatures().then(()=>set("ready"),()=>set("error"))
  }, [state])
  if (state === "error") return r.jsx("button",{onClick:()=>set("loading"), children:"页面加载失败，点此重试"})
  return state === "ready" ? r.jsx(features[name],{}) : r.jsx("p",{role:"status",children:"正在加载…"})
}
if (featurePaths.has(location.hash.slice(1))) warmFeatures()
`
// The pair refers to each other by URL. Invalidate both whenever either changes.
const mainSource = compile(loader+routes+'\nexport {'+parts.imports+'}')
const featureSource = compile('import {'+parts.imports+'} from "./index-BUILD_ID.js";\n'+parts.extra+'export {'+parts.pages+'}')
const version = hash(mainSource + featureSource)
const main = mainSource.replace('features-BUILD_ID.js','features-'+version+'.js')
const entry = 'index-' + version + '.js'
const features = 'features-' + version + '.js'
writeFileSync('assets/'+features,featureSource.replace('index-BUILD_ID.js',entry))
const html = original('index.html').replace(old,entry).replace('</head>',motion+'</head>')
  .replace('</head>', `<script>
    if (['#/library','#/gallery','#/study'].includes(location.hash)) {
      const link = document.createElement('link')
      link.rel = 'preload'
      link.as = 'fetch'
      link.crossOrigin = 'anonymous'
      link.href = './assets/${lexFile}'
      document.head.append(link)
    }
  </script></head>`)
const precache = [entry,features,lexFile,'index-BXmtWu1K.css'].map(f=>'./assets/'+f)
const worker = read('sw.js')
  .replace(/^const OPTIONAL = .*;$/m,'const OPTIONAL = '+JSON.stringify(["./assets/"+chunk,"./audio/words-index.json"])+';')
  .replace(/^const ASSETS = .*;$/m,'const ASSETS = '+JSON.stringify(precache)+';')
  .replace(/^const CACHE = .*;$/m, 'const CACHE = "akuma-max-v114-'+hash(html)+'";')
assert(worker.includes(entry))
writeFileSync('assets/'+lexFile,packed)
writeFileSync('assets/'+chunk,essays)
writeFileSync('assets/'+entry,main)
writeFileSync('mobile.html',mobileOutput)
writeFileSync('index.html',html)
writeFileSync('sw.js',worker)
console.log(entry,chunk,Buffer.byteLength(main),Buffer.byteLength(essays))
