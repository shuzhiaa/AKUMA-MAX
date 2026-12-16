// Keep the original Ug card factory and the database's exact, case-sensitive keys.
async function insertWords(words, difficulty, direction) {
  const db = await LB()
  return new Promise((resolve, reject) => {
    const tx = db.transaction('cards', 'readwrite')
    const cards = tx.objectStore('cards')
    let added = 0
    const request = cards.getAll()
    request.onsuccess = () => {
      const existing = new Set(request.result.map(card => card.word))
      for (const word of words) {
        if (existing.has(word)) continue
        const card = Ug(word, difficulty(word), new Date(), direction)
        cards.add(card)
        request.result.push(card)
        added++
      }
    }
    // Reuse the snapshot. IDB string keys use UTF-16 order, not locale order.
    tx.oncomplete = () => resolve({added, rows:request.result})
    tx.onabort = () => reject(tx.error)
  })
}

// One rating must persist its new schedule and history together.
async function commitReview(card, review) {
  const db = await LB()
  return new Promise((resolve, reject) => {
    const tx = db.transaction(['cards', 'reviews'], 'readwrite')
    const cards = tx.objectStore('cards')
    cards.put(card)
    const saved = tx.objectStore('reviews').add(review)
    const rows = cards.getAll()
    tx.oncomplete = () => resolve({cards:rows.result.map(QM), review:{...review,id:saved.result}})
    tx.onabort = () => reject(tx.error)
  })
}

// Lexicon membership and average difficulty are independent of learning progress.
function catalogGroups(lex) {
  const groups = new Map(lex.catalogs.map(name => [name, []]))
  for (const word of lex.words) {
    for (const name of word.ct || []) groups.get(name).push(word)
  }
  return lex.catalogs.map(name => {
    const words = groups.get(name)
    const values = words.map(w => w.df).filter(df => df != null)
    const level = R2e(name)
    return {name, words, level:level.tag, levelOrder:level.order,
      avgDf:values.length ? values.reduce((a,b) => a+b,0)/values.length : 0}
  }).sort((a,b) => a.levelOrder-b.levelOrder || b.words.length-a.words.length)
}

function withProgress(groups, cards) {
  return groups.map(group => {
    let learned = 0, mastered = 0
    if (cards.size) for (const word of group.words) {
      const card = cards.get(word.w.toLowerCase())
      if (card) learned++
      if (card?.fm === Mt) mastered++
    }
    return {...group, learned, mastered}
  })
}
