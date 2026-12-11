import { registerHooks } from 'node:module'
import { pathToFileURL } from 'node:url'

// Agents 1.12.0 imports the agent URL's pathname in its forked job runner.
// Keep the full file URL so drive letters and encoded characters survive.
const [, runner, agentPath] = process.argv
if (process.send && agentPath && runner?.replaceAll('\\', '/').endsWith('/@livekit/agents/dist/ipc/job_proc_lazy_main.js')) {
  const agentUrl = pathToFileURL(agentPath)
  const runnerUrl = pathToFileURL(runner).href
  registerHooks({
    resolve(specifier, context, nextResolve) {
      const agentImport = context.parentURL === runnerUrl && specifier === agentUrl.pathname
      return nextResolve(agentImport ? agentUrl.href : specifier, context)
    },
  })
}
