import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { performance } from 'node:perf_hooks'

// Run the recovered v111 scoring function and the replacement with identical inputs.
const original = readFileSync('.perf/v111.js', 'utf8')
const tables = ['G3e','oCe'].map(name =>
  original.match(new RegExp('const '+name+' = .*?(?=\\nfunction )','s'))[0]).join('\n')
const reference = Function(tables + ';return {Hs,lCe,dCe}')()
const chunk = readFileSync('sw.js','utf8').match(/\.\/assets\/essays-[\da-f]+\.js/)[0]
const actual = await import('../'+chunk.slice(2))
assert.equal(actual.Hs.length,130)
assert.deepEqual(actual.Hs,reference.Hs)
for (const {id} of reference.Hs) {
  assert.deepEqual(actual.lCe(id),reference.lCe(id))
  assert.deepEqual(actual.dCe(id),reference.dCe(id))
}
console.log('Essay content and exercises identical for all',actual.Hs.length,'essays')
const shared = original.match(/function ci\([\s\S]*?\n\}/)[0] + '\n' +
  original.match(/let eg = null;\nfunction are\([\s\S]*?\n\}/)[0]
const v111 = Function(shared + '\n' + original.match(/function mH\([\s\S]*?\n\}/)[0] + ';return mH')()
const idle = []
const next = Function('requestIdleCallback', shared + '\n' + readFileSync('tools/search.mjs','utf8')
  .replace('export function','function') + ';return mH')(fn => idle.push(fn))
const lex = JSON.parse(readFileSync('lexicon.json'))
assert.equal(lex.words.length,21430)
const catalogs = [...new Set(lex.words.flatMap(w => w.ct))]
const typical = ['apple','书','study','book','苹果']
const typing = ['a','ap','app','appl','apple','b','bo','boo','book','书']
const sample = Array.from({length:200}, (_,i) => lex.words[(i*137+41)%lex.words.length].w)
let checks=0
function check(query, options) {
  const expected = v111(lex,query,options)
  const result = next(lex,query,options)
  // Check identity, not just spelling. Case variants and equal scores must stay ordered.
  assert(result.length === expected.length && result.every((w,i)=>w===expected[i]),JSON.stringify({query,options}))
  checks++
}
const t0 = performance.now()
const first = next(lex,'apple')
const initial = performance.now()-t0
assert.deepEqual(first,v111(lex,'apple'))
for (const q of typical) check(q,{limit:60})
const t1 = performance.now()
while (idle.length) idle.shift()()
console.log('First query incl. first slice, remaining build CPU (ms)',initial.toFixed(2),(performance.now()-t1).toFixed(2))
for(const q of [...typical,...typing,...sample,'',' ',' I ','aN','...', 'go to','字','；','n. ','💡','no such word 234']) {
  check(q,{limit:60})
  check(q,{limit:25000})
  check(q,{dfLo:4,dfHi:8,wordsOnly:true,maxDifficulty:7,limit:120})
}
for(const catalog of catalogs) {
  for(const q of ['','a','e','the','人']) check(q,{catalog,limit:60})
}
check('',{})
check('book',{limit:0})
check('a',{limit:1})
check('a',{limit:-1})
console.log('Ordered results OK',checks,'cases,',catalogs.length,'catalogs')
if (process.argv.includes('--bench')) for(const queries of [typical,typing,sample]) {
  const cycles = 200 / queries.length
  function run(search) {
    const start = performance.now()
    let count=0
    for(let i=0;i<cycles;i++) for(const query of queries) count+=search(lex,query,{limit:60}).length
    assert(count>0)
    return (performance.now()-start)*1000/200
  }
  const med = xs => xs.slice(2).sort((a,b)=>a-b)[5]
  const a=[], b=[]
  for(let i=0;i<13;i++) {
    if(i%2===0) {a.push(run(v111)); b.push(run(next))}
    else {b.push(run(next)); a.push(run(v111))}
  }
  console.log(queries.length, 'terms, us/query', med(a).toFixed(2), med(b).toFixed(2), 'speedup', (med(a)/med(b)).toFixed(2))
}
