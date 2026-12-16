// Stage the static site separately from the repository and its test fixtures.
import {cpSync, mkdirSync, readFileSync, readdirSync, statSync} from 'node:fs'
import assert from 'node:assert/strict'
import {basename} from 'node:path'

const out = '.perf/site'
const root = [
  '.nojekyll','404.html','index.html','mobile.html','sw.js','manifest.webmanifest','icon.svg',
  'brute-words.json','confused-plus.json','confused.json','essay-samples.json','exam-baseline.json',
  'lexicon.json','phrases.json','scenes.json','sentence-baseline.json','sentence-patterns.json',
  'sentences.json','writing-baseline.json','demo','dict','exams','icons','listening'
]
const worker = readFileSync('sw.js','utf8')
const assets = new Set([...worker.matchAll(/"\.\/assets\/([^"]+)"/g)].map(m=>m[1]))
assert(assets.size >= 5 && worker.includes('akuma-max-v114-'))
// Keep the old entry points and lazy dependencies for open tabs.
for (const file of ['index-BzoLKf3i.js','index-3b5942945430.js','features-3b5942945430.js',
                    'essays-fe84866e8d2b.js','lexicon-bf15a4cf02d6.json']) assets.add(file)
const index = 'audio/words-index.json'
const {words} = JSON.parse(readFileSync(index))
const audio = new Set(Object.values(words).flatMap(item=>Object.values(item)))
mkdirSync(out+'/audio/words',{recursive:true})
mkdirSync(out+'/assets',{recursive:true})
for (const name of [...root,index]) cpSync(name,out+'/'+name,{recursive:true})
for (const name of assets) cpSync('assets/'+name,out+'/assets/'+name)
for (const name of audio) {
  assert.equal(basename(name),name)
  cpSync('audio/words/'+name,out+'/audio/words/'+name)
}
assert.deepEqual(new Set(readdirSync(out)),new Set([...root,'assets','audio']))
assert.deepEqual(new Set(readdirSync(out+'/assets')),assets)
assert.deepEqual(new Set(readdirSync(out+'/audio/words')),audio)
const omitted = readdirSync('audio/words').filter(name=>!audio.has(name))
console.log(out, audio.size,'indexed recordings, excluded',omitted.length,
  'unreferenced files,',omitted.reduce((n,file)=>n+statSync('audio/words/'+file).size,0),'bytes')
