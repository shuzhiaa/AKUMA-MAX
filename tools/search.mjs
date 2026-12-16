// All lists keep v111's stable frequency order. A posting only narrows the
// candidates. The original full substring tests decide both match and rank.
let index

function prepareSearch(lex) {
  if (index?.words === lex.words) return
  const entries = are(lex, lex.words.length).map(word => ({
    word, spelling: word.w.toLowerCase(), meaning: (word.ip || []).join(' ').toLowerCase()
  }))
  index = { words: lex.words, entries, postings: null }
  const current = index
  const postings = new Map()
  let cursor = 0
  function fill() {
    const end = Math.min(cursor + 2048, entries.length)
    for (; cursor < end; cursor++) {
      const entry = entries[cursor]
      for (const text of [entry.spelling, entry.meaning]) {
        for (let i = 0; i < text.length; i++) {
          const key = text.charCodeAt(i) >= 0x4e00 ? text[i] : text.slice(i, i + 2)
          let list = postings.get(key)
          if (!list) postings.set(key, list = [])
          if (list[list.length - 1] !== entry) list.push(entry)
        }
      }
    }
    // Until the last slice finishes, search the normalized entries directly.
    if (cursor === entries.length) current.postings = postings
    else if (typeof requestIdleCallback === 'function') requestIdleCallback(fill)
    else setTimeout(fill, 0)
  }
  fill()
}

export function mH(lex, input, options = {}) {
  const { catalog, dfLo, dfHi, maxDifficulty, wordsOnly, limit = 50 } = options
  const q = input.trim().toLowerCase()
  if (!q && !catalog && dfLo == null && dfHi == null && maxDifficulty == null && !wordsOnly)
    return are(lex, limit)

  prepareSearch(lex)
  let candidates = index.entries
  for (let i = 0; index.postings && i < q.length; i++) {
    if (i + 1 === q.length && q.charCodeAt(i) < 0x4e00) break
    const key = q.charCodeAt(i) >= 0x4e00 ? q[i] : q.slice(i, i + 2)
    const list = index.postings.get(key)
    if (!list) return []
    if (list.length < candidates.length) candidates = list
  }

  const buckets = [[], [], [], []]
  for (const {word, spelling, meaning} of candidates) {
    const df = word.df ?? 5
    if ((catalog && !word.ct?.includes(catalog)) || (wordsOnly && !ci(word)) ||
        (dfLo != null && df < dfLo) || (dfHi != null && df > dfHi) ||
        (maxDifficulty != null && df > maxDifficulty)) continue
    const rank = !q || spelling === q ? 0 : spelling.startsWith(q) ? 1 :
      spelling.includes(q) ? 2 : meaning.includes(q) ? 3 : -1
    if (rank >= 0) buckets[rank].push(word)
  }
  return buckets.flat().slice(0, limit)
}
