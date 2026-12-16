import { parse } from 'acorn'
import { analyze } from 'eslint-scope'
import assert from 'node:assert/strict'

// Partition only side-effect-free declarations. Imported bindings stay live.
export function split(code) {
  const ast = parse(code,{sourceType:'module',ecmaVersion:'latest',ranges:true})
  const top = analyze(ast,{sourceType:'module',ecmaVersion:2024}).scopes[1]
  const pages = new Set(['x_e','L_e','QTe','K_e','nAe','i3e','T3e','R3e','B3e','q3e','l3e','OAe','nEe','BTe'])
  const routes = top.set.get('J_e').defs[0].node
  const functions = new Set(ast.body.filter(n=>n.type==='FunctionDeclaration'))
  const owner = new Map()
  const deps = new Map(ast.body.map(n=>[n, new Set()]))
  const refs = []
  for (const binding of top.variables) {
    for (const def of binding.defs) {
      const declaration = def.parent || def.node
      owner.set(binding, deps.has(declaration) ? declaration : ast.body.find(n=>n.start<=declaration.start && n.end>=declaration.end))
    }
    for (const ref of binding.references) refs.push({binding,ref})
  }
  refs.sort((a,b)=>a.ref.identifier.start-b.ref.identifier.start)
  let pos=0
  function literal(n) {
    if (n.type === 'Literal') return true
    if (n.type === 'ArrayExpression') return n.elements.every(el => el && literal(el))
    if (n.type === 'ObjectExpression') return n.properties.every(p =>
      p.type === 'Property' && !p.computed && literal(p.value))
    return n.type === 'TemplateLiteral' && !n.expressions.length
  }
  const keep = new Set(ast.body.filter(n=>!functions.has(n) &&
    !(n.type === 'VariableDeclaration' && n.kind === 'const' && n.declarations.every(d=>literal(d.init)))))
  for (const {binding,ref} of refs) {
    while (ast.body[pos].end <= ref.identifier.start) pos++
    const from = ast.body[pos]
    if (from === routes && pages.has(binding.name)) continue
    deps.get(from).add(binding)
    if (ref.isWrite() && !ref.init) keep.add(from)
  }
  keep.add(routes)
  for (const n of keep) for (const dep of deps.get(n)) keep.add(owner.get(dep))
  const move = new Set()
  for (const name of pages) {
    const fn = owner.get(top.set.get(name))
    assert(functions.has(fn) && !keep.has(fn), name)
    move.add(fn)
  }
  const imports = new Set()
  for (const fn of move) {
    for (const dep of deps.get(fn)) {
      const target = owner.get(dep)
      if (keep.has(target)) imports.add(dep.name)
      else move.add(target)
    }
  }
  // Leave every unused or unclassified top-level declaration intact as well.
  for (const [n, bindings] of deps) if (!move.has(n)) {
    for (const binding of bindings) assert(!move.has(owner.get(binding)), binding.name)
  }
  console.log('Deferred',move.size,'functions,',imports.size,'bindings')
  let main='', extra='', last=0
  for (const fn of ast.body) {
    if (!move.has(fn)) continue
    main += code.slice(last,fn.start)
    extra += code.slice(fn.start,fn.end)+'\n'
    last=fn.end
  }
  main += code.slice(last)
  return {main,extra,pages:[...pages],imports:[...imports]}
}
