export const destinations = Object.freeze({
  home: '/', 'lost items': '/lost', 'found items': '/found', 'matched items': '/matched',
  'my reports': '/my-reports', 'claimed items': '/claimed', 'my claims': '/claims',
  profile: '/account', 'sign in': '/login',
})
export const protectedPages = new Set(['/my-reports', '/claimed', '/claims', '/account'])
export const languages = { en: 'en-IN', ta: 'ta-IN', mixed: 'en-IN' }
export const suggestions = ['Open found items', 'Search for a wallet', 'Report a lost item', 'Help']

export function parseCommand(input) {
  const text = input.trim().replace(/[.!?,।]+$/u, '')
  const command = text.toLowerCase().replace(/\s+/gu, ' ')
    .replace(/^(?:please |(?:can|could|would) you )+/u, '')
    .replace(/(?: please| for me)+$/u, '')
  const target = command.replace(/^(?:open|go to|show) (?:the )?/, '')
  const page = target.replace(/ (?:page|section)$/u, '')
  const listing = { 'found item': 'found items', 'lost item': 'lost items', 'find items': 'found items' }
  const destination = Object.hasOwn(listing, page) ? listing[page] : page
  if (Object.hasOwn(destinations, destination)) return { type: 'navigate', target: destination }
  const exact = {
    'go back': 'back', 'go forward': 'forward', 'scroll up': 'up', 'scroll down': 'down',
    'clear filters': 'clear', 'remove all filters': 'clear', 'search again': 'refresh',
    'show latest reports': 'latest', 'next page': 'next', 'previous page': 'previous',
    'close this window': 'close', 'close item': 'close', 'cancel this report': 'close',
    'stop speaking': 'stop', 'cancel': 'cancel', 'cancel the current action': 'cancel',
    'read this description': 'readItem', 'log out': 'logout', 'log me out': 'logout',
    'read my report': 'review', 'review report': 'review', 'review claim': 'review',
    'submit report': 'submitReport', 'submit claim': 'submitClaim',
    'undo the previous field update': 'undo', 'undo': 'undo', 'help': 'help',
    'தொலைந்த பொருட்கள்': 'lost', 'கிடைத்த பொருட்கள்': 'found',
    'lost items kaatu': 'lost', 'found items kaatu': 'found',
  }
  if (Object.hasOwn(exact, command)) {
    const type = exact[command]
    if (type === 'lost' || type === 'found') return { type: 'navigate', target: type + ' items' }
    return { type }
  }
  const report = /^(?:open (?:the )?|report (?:my |an? )?)(lost|found)(?: report| item)?(?:\s+(.+))?$/i.exec(text)
  if (report) return { type: 'report', target: report[1].toLowerCase(), name: report[2] || '' }
  const field = /^(?:set|change|fill) (?:the )?(item name|name|category|description|location|date|proof) (?:to )?(.+)$/i.exec(text)
  if (field) return { type: 'fill', field: field[1].toLowerCase().replace('item name', 'name'), value: field[2] }
  const removal = /^remove (?:the )?(?:previous )?(location|description|name|date|proof)$/i.exec(text)
  if (removal) return { type: 'fill', field: removal[1].toLowerCase(), value: '' }
  const result = /^(?:open|read) (?:the )?(first|second|third|\d{1,2})(?: (?:search )?result| one)?$/i.exec(text)
  if (result) return { type: 'result', index: ({ first: 1, second: 2, third: 3 })[result[1].toLowerCase()] ?? Number(result[1]) }
  const search = /^(?:(?:search(?: for)?|find)\s+(?:(lost|found)\s+)?(.+)|(.+)\s+(?:ah )?search pannu)$/iu.exec(text)
  if (search) {
    const scope = /\s+in (?:the )?(lost|found) items$/i.exec(search[2] || '')
    const keyword = scope ? search[2].slice(0, scope.index) : search[2] || search[3]
    const query = keyword.replace(/^(?:my|enoda|a|an)\s+/i, '')
    return { type: 'search', target: (scope?.[1] ?? search[1])?.toLowerCase(), query }
  }
  return null
}
