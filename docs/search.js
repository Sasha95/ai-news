// Search for the site and the MCP server. Query words are matched at word starts, in every language of an item:
// the original, the translations and the search tags Claude writes during collection (keywords and synonyms in RU and EN).
// fields(item) -> [strong, weak]: a hit in strong (title, tags) is 2 points, in weak (text) 1.
// Ranked by query words matched, then points. Kept: items matching at least 2/3 of the words the best item matches,
// so a short query needs all its words and a long one can miss some.
const STOP = new Set('для про как что это или все the and for with about how what'.split(' '))
// Terms people use for the same thing: a query for one also finds the others, even when the tags lack it.
const SYNONYMS = [['voiceover', 'озвучка', 'tts', 'text-to-speech', 'speech synthesis', 'синтез речи']]
// ponytail: crude stemming (drop the last 2 letters of words over 5) instead of real morphology
const stem = w => (w.length > 5 ? w.slice(0, -2) : w)
const variants = w => [stem(w), ...(SYNONYMS.find(g => g.some(t => /^[\p{L}\p{N}]+$/u.test(t) && w.startsWith(stem(t)))) ?? []).map(stem)]
const norm = s => s.toLowerCase().replaceAll('ё', 'е')

export function search(items, q, fields) {
  const words = norm(q).match(/[\p{L}\p{N}]+/gu)?.filter(w => w.length > 1 && !STOP.has(w)) ?? []
  if (!words.length) return null
  const res = words.map(w => new RegExp(`(?:^|[^\\p{L}\\p{N}])(?:${variants(w).join('|')})`, 'u'))
  const hits = items.map(it => {
    const [strong, weak] = fields(it).map(f => norm([f].flat(Infinity).filter(Boolean).join(' ')))
    const pts = res.map(re => (re.test(strong) ? 2 : re.test(weak) ? 1 : 0))
    return { it, n: pts.filter(Boolean).length, score: pts.reduce((a, b) => a + b) }
  })
  const best = Math.max(0, ...hits.map(x => x.n))
  return hits.filter(x => x.n && x.n >= Math.ceil((best * 2) / 3)).sort((a, b) => b.n - a.n || b.score - a.score).map(x => x.it)
}

// What gets searched, as [strong, weak]: shared by the site and the MCP server so they find the same things.
const trs = (it, field) => Object.values(it.tr ?? {}).map(t => t[field])
export const newsFields = n => [[n.title, trs(n, 'title'), n.tags], [n.summary, trs(n, 'summary'), n.source]]
export const repoFields = r => [[r.name, r.topics, r.tags], [r.desc, trs(r, 'desc'), r.language]]
