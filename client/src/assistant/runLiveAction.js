import { destinations } from './commands.js'

const wait = ms => new Promise(resolve => setTimeout(resolve, ms))

export async function runLiveAction(action, signal, current, scopes) {
  if (signal.aborted || !current.current.user) return 'Sign in manually to use Gaira Live.'
  const start = current.current
  const valid = () => !signal.aborted && current.current.user === start.user
  async function waitFor(path, scope) {
    for (let count = 0; count < 55 && valid(); count += 1) {
      const handler = scopes.current.get(scope)
      if (current.current.path === path && handler) return handler
      await wait(50)
    }
    return null
  }

  if (action.type === 'navigate') {
    start.navigate(destinations[action.target])
    return `Requested opening ${action.target}.`
  }

  if (action.type === 'fill' || action.type === 'review') {
    const handler = scopes.current.get('form')
    const result = handler?.({ ...action, live: true })
    return result?.message ?? 'Open the appropriate report form first.'
  }

  const path = action.target ? '/' + action.target : start.path
  if (!['/lost', '/found'].includes(path)) return 'Open the lost or found items page first.'
  if (start.path !== path) start.navigate(path)
  const handler = await waitFor(path, path)
  if (!handler || !valid()) return 'The requested listing is unavailable.'
  const result = handler(action)
  if (!result || result.failure) return result?.message ?? 'This action was unavailable.'

  if (action.type === 'report') {
    const form = await waitFor(path, 'form')
    return form ? 'The report draft is open. It has not been submitted.' : 'The report form did not open in time.'
  }
  if (action.type === 'search') {
    // Give the listing a render before checking its current loading state.
    await wait(100)
    for (let count = 0; count < 40 && valid() && current.current.path === path; count += 1) {
      const list = scopes.current.get(path)?.({ type: 'listResults' })
      if (list && !list.loading) return list.message
      await wait(75)
    }
    return 'Search was requested. The results are still unavailable.'
  }
  return result.message
}
