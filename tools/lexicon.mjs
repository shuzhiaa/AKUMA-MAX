// Deduplicate repeated values, then group like fields together for HTTP compression.
export function pack(words) {
  const frequencies = [...new Set(words.map(w => w.fr))]
  const catalogs = [...new Set(words.map(w => JSON.stringify(w.ct)))]
  const freqId = new Map(frequencies.map((x, i) => [x, i]))
  const groupId = new Map(catalogs.map((x, i) => [x, i]))
  return [frequencies, catalogs.map(JSON.parse), words.map(w => w.w), words.map(w => w.ip),
    words.map(w => w.df), words.map(w => freqId.get(w.fr)), words.map(w => groupId.get(JSON.stringify(w.ct))),
    words.map(w => w.us), words.map(w => w.uk)]
}

export function unpack([frequencies, catalogs, names, meanings, levels, freqIds, groupIds, us, uk]) {
  return {words: names.map((w, i) => {
    const word = {w, ip:meanings[i], df:levels[i], fr:frequencies[freqIds[i]], ct:catalogs[groupIds[i]].slice()}
    if (us[i] != null) word.us = us[i]
    if (uk[i] != null) word.uk = uk[i]
    return word
  })}
}
