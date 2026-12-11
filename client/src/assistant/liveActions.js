import { destinations } from './commands.js'

export function parseLiveAction(payload) {
  if (typeof payload !== 'string' || payload.length > 2048) return null
  let action
  try { action = JSON.parse(payload) } catch { return null }
  if (!action || Array.isArray(action) || typeof action !== 'object') return null
  const { type, target, name, query, index, field, value } = action
  const isListing = target === 'lost' || target === 'found'
  const text = (entry, max) => typeof entry === 'string' && entry.trim().length > 0 && entry.length <= max
  switch (type) {
    case 'navigate':
      return typeof target === 'string' && target !== 'sign in' && Object.hasOwn(destinations, target) ? { type, target } : null
    case 'search':
      return isListing && text(query, 100) ? { type, target, query } : null
    case 'report':
      return isListing && text(name, 100) ? { type, target, name } : null
    case 'result':
      return Number.isInteger(index) && index >= 1 && index <= 12 ? { type, index } : null
    case 'fill':
      return ['name', 'category', 'description', 'location', 'date'].includes(field) && text(value, 320) ? { type, field, value } : null
    case 'review':
    case 'listResults':
    case 'closeResult':
      return { type }
    default:
      return null
  }
}
