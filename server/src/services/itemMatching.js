const STOP_WORDS = new Set([
  'a', 'an', 'and', 'are', 'at', 'by', 'for', 'from', 'in', 'is', 'it',
  'of', 'on', 'or', 'the', 'to', 'was', 'were', 'with',
])

function tokens(value = '') {
  return new Set(
    String(value)
      .normalize('NFKD')
      .toLocaleLowerCase('en')
      .replace(/[^\\p{L}\\p{N}]+/gu, ' ')
      .trim()
      .split(/\\s+/)
      .filter((token) => token && !STOP_WORDS.has(token)),
  )
}

export function textSimilarity(left, right) {
  const leftTokens = tokens(left)
  const rightTokens = tokens(right)
  if (leftTokens.size === 0 || rightTokens.size === 0) return 0

  let intersection = 0
  for (const token of leftTokens) {
    if (rightTokens.has(token)) intersection += 1
  }

  return (2 * intersection) / (leftTokens.size + rightTokens.size)
}

export function scoreItemPair(lost, found) {
  if (lost.type !== 'LOST' || found.type !== 'FOUND') return null

  const name = textSimilarity(lost.name, found.name)
  const category = textSimilarity(lost.category, found.category)
  const description = textSimilarity(lost.description, found.description)
  const location = textSimilarity(lost.location, found.location)

  // Require the core item identity and category to agree. Description and
  // location provide corroboration; neither report's status is modified.
  if (name < 0.5 || category < 0.5 || (description < 0.12 && location < 0.12)) {
    return null
  }

  const score = (name * 0.35) + (category * 0.2) + (description * 0.3) + (location * 0.15)
  if (score < 0.58) return null

  return {
    score: Math.round(score * 100),
    matchedOn: [
      ...(name >= 0.5 ? ['item name'] : []),
      ...(category >= 0.5 ? ['category'] : []),
      ...(location >= 0.4 ? ['location'] : []),
      ...(description >= 0.25 ? ['description'] : []),
    ],
  }
}

export function buildItemMatches(reports) {
  const lostReports = reports.filter((report) => report.type === 'LOST' && report.status === 'OPEN' && !report.hiddenAt)
  const foundReports = reports.filter((report) => report.type === 'FOUND' && report.status === 'OPEN' && !report.hiddenAt)
  const matches = []

  for (const lost of lostReports) {
    for (const found of foundReports) {
      if (String(lost.owner) === String(found.owner)) continue

      const match = scoreItemPair(lost, found)
      if (match) {
        matches.push({
          id: String(lost._id) + ':' + String(found._id),
          score: match.score,
          matchedOn: match.matchedOn,
          lost,
          found,
        })
      }
    }
  }

  return matches.sort((left, right) => right.score - left.score)
}
