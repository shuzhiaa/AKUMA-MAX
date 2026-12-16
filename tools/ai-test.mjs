import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'

// Test the actual v111 request functions after applying the release fixes.
const code = readFileSync('.perf/review.js','utf8')
const ai = code.slice(code.indexOf('class Zt extends Error'),code.indexOf('function an('))
const cfg = {baseUrl:'https://example.invalid', model:'stub', apiKey:'test'}
let calls = 0
const stream = text => 'data: ' + JSON.stringify({choices:[{delta:{content:text}}]})
let respond
const {kr,lu} = Function('window','fetch',ai+
  '\nti.backoffMs=[0];ti.idleTimeoutMs=30;return {kr,lu}')(globalThis,async (_,options)=>{
    calls++
    return respond(options)
  })
for (const mode of [kr,lu]) {
  calls = 0
  respond = () => {
    if (calls === 1) throw new TypeError('Failed to fetch')
    return mode === kr ? new Response(stream('one')+'\r\n'+stream('二')) :
      Response.json({choices:[{message:{content:'one二'}}]})
  }
  let text = ''
  const result = mode === kr ? await kr(cfg,[],s=>text+=s) : await lu(cfg,[])
  assert.equal(calls,2)
  assert.equal(result,'one二')
  if (mode === kr) assert.equal(text,result)
}
calls=0
let text=''
respond = ({signal})=>new Response(new ReadableStream({
  start(controller) {
    controller.enqueue(new TextEncoder().encode(stream('Hello ')+'\n'))
    signal.addEventListener('abort',()=>controller.error(signal.reason))
  }
}))
await assert.rejects(kr(cfg,[],s=>text+=s),{kind:'timeout'})
assert.equal(text,'Hello ')
assert.equal(calls,1)
console.log('AI network retry, unterminated SSE and stall after partial output OK')
