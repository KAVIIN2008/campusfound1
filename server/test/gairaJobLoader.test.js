import assert from 'node:assert/strict'
import { fork } from 'node:child_process'
import { once } from 'node:events'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { fileURLToPath, pathToFileURL } from 'node:url'

test('the installed LiveKit job runner initializes Gaira from a checkout path with spaces', { timeout: 10_000 }, async t => {
  const directory = await mkdtemp(join(tmpdir(), 'CampusFind Gaira '))
  t.after(() => rm(directory, { force: true, recursive: true }))
  const agentPath = join(directory, 'gaira.mjs')
  const gaira = new URL('../src/voice/gaira.js', import.meta.url)
  await writeFile(agentPath, `export { default } from ${JSON.stringify(gaira.href)}\n`)
  const runner = new URL('./ipc/job_proc_lazy_main.js', import.meta.resolve('@livekit/agents'))
  const loader = new URL('../src/voice/livekitJobLoader.js', import.meta.url)
  assert.notEqual(pathToFileURL(agentPath).pathname, agentPath)

  const child = fork(fileURLToPath(runner), [agentPath], {
    execArgv: ['--import', loader.href],
    stdio: ['ignore', 'ignore', 'pipe', 'ipc'],
  })
  t.after(() => { if (child.exitCode === null) child.kill() })
  let errors = ''
  child.stderr.on('data', chunk => { errors += chunk })
  child.send({ case: 'initializeRequest', value: { loggerOptions: { level: 'error' }, sessionEndTimeout: 5000 } })
  const result = await Promise.race([
    once(child, 'message').then(([message]) => message.case),
    once(child, 'exit').then(([code]) => `Exited with code ${code}: ${errors}`),
  ])
  assert.equal(result, 'initializeResponse')
  child.send({ case: 'shutdownRequest', value: { reason: 'test complete' } })
  const [code] = await once(child, 'exit')
  assert.equal(code, 0)
})
