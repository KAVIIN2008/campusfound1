import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { test } from 'node:test'

function loadProductionEnvironment(jwtSecret) {
  return spawnSync(process.execPath, ['--input-type=module', '-e', "await import('./src/config/env.js')"], {
    cwd: new URL('..', import.meta.url),
    encoding: 'utf8',
    env: {
      ...process.env,
      NODE_ENV: 'production',
      CLIENT_URL: 'https://campusfind.example',
      MONGODB_URI: 'mongodb://127.0.0.1/campusfind',
      JWT_SECRET: jwtSecret,
    },
  })
}

test('production rejects the JWT secret published in the environment example', () => {
  const result = loadProductionEnvironment('replace-this-with-a-random-secret-at-least-32-characters')
  assert.equal(result.status, 1)
  assert.match(result.stderr, /JWT_SECRET must not use a public example value/)
})

test('production accepts a randomly generated JWT secret', () => {
  const result = loadProductionEnvironment(randomBytes(32).toString('hex'))
  assert.equal(result.status, 0, result.stderr)
})
