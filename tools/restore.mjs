// Compile the pinned release's pure string lookups once, preserving lexical bindings.
import { parse } from 'acorn'
import { simple } from 'acorn-walk'
import { analyze } from 'eslint-scope'
import { runInNewContext } from 'node:vm'
import assert from 'node:assert/strict'

export function restore(source) {
  const ast = parse(source, { ecmaVersion: 'latest', sourceType: 'module', ranges: true })
  const scopes = analyze(ast, { ecmaVersion: 2024, sourceType: 'module' })
  const bindings = new Map()
  for (const scope of scopes.scopes) {
    for (const ref of scope.references) bindings.set(ref.identifier, ref.resolved)
  }
  const top = scopes.scopes[1].set
  const decoder = top.get('_0x4193')
  const table = top.get('_0x3fd5')
  const init = [ast.body[0], table.defs[0].node, decoder.defs[0].node]
  const slice = n => source.slice(n.start, n.end)
  const strings = runInNewContext(init.map(slice).join('\n') +
    '\n_0x3fd5().map((_, i) => _0x4193(i + 0xd4))', Object.create(null), { timeout: 10000 })
  const number = n => n.type === 'Literal' ? n.value : n.operator === '-' ? -n.argument.value : NaN
  const lookups = new Map([[decoder, { arg: 0, offset: -0xd4 }]])
  const edits = init.map(n => [n.start, n.end, ''])
  const candidates = []
  for (const scope of scopes.scopes) {
    for (const v of scope.variables) {
      const fn = v.defs[0]?.node
      if (v.defs[0]?.type !== 'FunctionName' || fn?.type !== 'FunctionDeclaration' || fn.params.length !== 2 || fn.body.body.length !== 1) continue
      const call = fn.body.body[0].argument
      if (call?.type === 'CallExpression' && call.callee.type === 'Identifier')
        candidates.push({v, fn, call, parent: bindings.get(call.callee)})
    }
  }
  let previous
  do {
    previous = lookups.size
    for (const {v, fn, call, parent} of candidates) {
      if (lookups.has(v) || !lookups.has(parent) || fn.end <= ast.body[0].end) continue
      const { arg, offset } = lookups.get(parent)
      const expr = call.arguments[arg]
      assert.equal(expr.operator, '-')
      const index = fn.params.findIndex(p => p.name === expr.left.name)
      assert(index >= 0 && Number.isInteger(number(expr.right)))
      lookups.set(v, {arg:index, offset:offset-number(expr.right)})
      edits.push([fn.start,fn.end,''])
    }
  } while (previous !== lookups.size)

  const used = new Set()
  const removed = edits.slice()
  simple(ast, { CallExpression(n) {
    const lookup = lookups.get(bindings.get(n.callee))
    if (!lookup || n.start < ast.body[0].end || n.arguments.some(a => a.type === 'Identifier' || a.type === 'BinaryExpression')) return
    assert(n.arguments.every(a => Number.isInteger(number(a))))
    const value = strings[number(n.arguments[lookup.arg])+lookup.offset]
    assert.equal(typeof value,'string')
    edits.push([n.start,n.end,JSON.stringify(value)])
    used.add(n.callee)
  }})
  edits.sort((a,b) => a[0]-b[0])
  for (const [v] of lookups) {
    for (const {identifier} of v.references) {
      if (used.has(identifier)) continue
      assert(removed.some(([start,end]) => start <= identifier.start && identifier.end <= end),
        'Uncompiled reference: '+v.name)
    }
  }
  let pos=0, out=''
  for (const [start,end,text] of edits) {
    assert(start>=pos, [start,end,pos,source.slice(start,start+140)])
    out+=source.slice(pos,start)+text
    pos=end
  }
  console.log({ strings:strings.length, wrappers:lookups.size, calls:used.size })
  return out+source.slice(pos)
}
