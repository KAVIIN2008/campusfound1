import { mkdir, readFile, writeFile, readdir } from 'node:fs/promises'
import { execFileSync } from 'node:child_process'
import { resolve, relative } from 'node:path'
import process from 'node:process'

const root = process.cwd()
const resultsPath = resolve(root, 'test-results', 'results.json')
const reportPath = resolve(root, 'test-results', 'CAMPUSFIND-TEST-REPORT.md')
const serverLogPath = resolve(root, 'test-results', 'server-test-output.txt')
const serverExitPath = resolve(root, 'test-results', 'server-test-exit-code.txt')

async function readOptional(path) {
  try { return await readFile(path, 'utf8') } catch { return null }
}

function getCommitSha() {
  if (process.env.GITHUB_SHA) return process.env.GITHUB_SHA
  try {
    return execFileSync('git', ['rev-parse', 'HEAD'], { cwd: root, encoding: 'utf8' }).trim()
  } catch {
    return 'Unavailable'
  }
}

function flattenSuites(suites, parents = []) {
  const rows = []
  for (const suite of suites || []) {
    const nextParents = suite.title ? parents.concat(suite.title) : parents
    for (const spec of suite.specs || []) {
      for (const test of spec.tests || []) {
        const results = test.results || []
        const last = results.length ? results[results.length - 1] : {}
        let status = last.status || 'not-run'
        if (status === 'passed' && results.length > 1) status = 'flaky'
        rows.push({
          title: nextParents.concat(spec.title).filter(Boolean).join(' › '),
          file: spec.file || suite.file || 'Unknown file',
          status,
          duration: last.duration || 0,
          browser: test.projectName || 'Chromium',
          error: last.error?.message || last.errors?.[0]?.message || '',
          retries: Math.max(0, results.length - 1),
        })
      }
    }
    rows.push(...flattenSuites(suite.suites, nextParents))
  }
  return rows
}

function moduleName(file) {
  const name = file.split('/').pop() || file
  const mapping = {
    'homepage.spec.js': 'Homepage',
    'lost-items.spec.js': 'Lost Items',
    'found-items.spec.js': 'Found Items',
    'authentication.spec.js': 'Authentication',
    'account.spec.js': 'Account and Item Tracking',
    'api-security.spec.js': 'Backend API and Security',
    'responsive-accessibility.spec.js': 'Responsive UI and Accessibility',
    'visual-interactions.spec.js': 'Visual Interactions',
    'network-health.spec.js': 'Browser Network and Console',
    'evidence.spec.js': 'Visual Evidence',
  }
  return mapping[name] || 'Other'
}

function cell(value) {
  return String(value || '').replaceAll('|', '\\|').replaceAll('\n', ' ')
}

async function evidenceFiles() {
  try {
    const names = await readdir(resolve(root, 'test-results', 'evidence'))
    return names.filter((name) => /\.(png|jpg|jpeg|webp)$/i.test(name)).sort()
  } catch {
    return []
  }
}

const raw = await readOptional(resultsPath)
let data = null
if (raw) {
  try { data = JSON.parse(raw) } catch { data = null }
}

const tests = flattenSuites(data?.suites || [])
const counts = {
  total: tests.length,
  passed: tests.filter((test) => test.status === 'passed').length,
  failed: tests.filter((test) => ['failed', 'timedOut', 'interrupted'].includes(test.status)).length,
  skipped: tests.filter((test) => test.status === 'skipped').length,
  flaky: tests.filter((test) => test.status === 'flaky').length,
}
const serverLog = await readOptional(serverLogPath)
const serverExit = (await readOptional(serverExitPath))?.trim()
const serverStatus = serverExit === '0' ? 'PASSED' : serverExit === '1' ? 'FAILED' : 'NOT RUN / UNKNOWN'
const serverTotal = serverLog?.match(/(?:ℹ|#)\s*tests?\s+(\d+)/i)?.[1] || 'unknown'
const serverPass = serverLog?.match(/(?:ℹ|#)\s*pass\s+(\d+)/i)?.[1] || 'unknown'
const serverFail = serverLog?.match(/(?:ℹ|#)\s*fail\s+(\d+)/i)?.[1] || 'unknown'
const startTime = data?.stats?.startTime ? new Date(data.stats.startTime).toISOString() : 'Unavailable'
const duration = Number.isFinite(data?.stats?.duration) ? (data.stats.duration / 1000).toFixed(2) + ' seconds' : 'Unavailable'

let browserVersion = 'Unavailable'
try {
  browserVersion = execFileSync('npx', ['playwright', '--version'], { cwd: root, encoding: 'utf8' }).trim()
} catch {
  // Keep the report honest if the CLI is not installed.
}

const modules = [
  'Homepage',
  'Lost Items',
  'Found Items',
  'Authentication',
  'Account and Item Tracking',
  'Backend API and Security',
  'Responsive UI and Accessibility',
  'Visual Interactions',
  'Browser Network and Console',
  'Visual Evidence',
]
const moduleRows = modules.map((name) => {
  const items = tests.filter((test) => moduleName(test.file) === name)
  const passed = items.filter((test) => ['passed', 'flaky'].includes(test.status)).length
  const failed = items.filter((test) => ['failed', 'timedOut', 'interrupted'].includes(test.status)).length
  const skipped = items.filter((test) => test.status === 'skipped').length
  const result = items.length === 0 ? 'NOT TESTED' : failed ? 'FAILED' : skipped ? 'PARTIAL' : 'PASSED'
  return { name, total: items.length, passed, failed, skipped, result }
})

const failures = tests.filter((test) => ['failed', 'timedOut', 'interrupted'].includes(test.status))
const screenshots = await evidenceFiles()
const release = counts.total === 0 || counts.failed > 0 || serverStatus === 'FAILED'
  ? 'NOT READY FOR RELEASE'
  : counts.skipped > 0 || counts.flaky > 0 || serverStatus !== 'PASSED'
    ? 'READY WITH KNOWN ISSUES'
    : 'READY FOR RELEASE'

const lines = [
  '# CampusFind — Complete Website QA Report',
  '',
  '## A. Executive summary',
  '',
  '- **Project:** CampusFind — Campus Lost & Found Network',
  '- **Commit SHA:** ' + getCommitSha(),
  '- **Execution date/time:** ' + startTime,
  '- **Environment:** ' + (process.env.CI ? 'GitHub Actions CI' : 'Local / Codespaces'),
  '- **Operating environment:** ' + process.platform + ' ' + process.arch + '; Node ' + process.version,
  '- **Playwright:** ' + browserVersion,
  '- **Browser project:** Chromium Desktop',
  '- **Duration:** ' + duration,
  '- **Total Playwright cases:** ' + counts.total,
  '- **Passed:** ' + counts.passed,
  '- **Failed:** ' + counts.failed,
  '- **Skipped:** ' + counts.skipped,
  '- **Flaky (passed after retry):** ' + counts.flaky,
  '- **Overall Playwright result:** ' + (counts.total === 0 ? 'NOT RUN' : counts.failed ? 'FAILED' : counts.skipped || counts.flaky ? 'PASSED WITH CAVEATS' : 'PASSED'),
  '',
  '## B. Module-wise test summary',
  '',
  '| Module | Total | Passed | Failed | Skipped | Result |',
  '|---|---:|---:|---:|---:|---|',
  ...moduleRows.map((row) => '| ' + row.name + ' | ' + row.total + ' | ' + row.passed + ' | ' + row.failed + ' | ' + row.skipped + ' | ' + row.result + ' |'),
  '',
  '## C. Individual test results',
  '',
  '| Test | Module | Status | Duration | Browser | Retries |',
  '|---|---|---|---:|---|---:|',
  ...(tests.length
    ? tests.map((row) => '| ' + cell(row.title) + ' | ' + moduleName(row.file) + ' | ' + row.status.toUpperCase() + ' | ' + (row.duration / 1000).toFixed(2) + 's | ' + cell(row.browser) + ' | ' + row.retries + ' |')
    : ['| No Playwright tests were recorded. | — | NOT RUN | — | — | — |']),
  '',
  '### Failure details',
  '',
  ...(failures.length
    ? failures.flatMap((row, index) => [
      '#### QA-' + String(index + 1).padStart(3, '0') + ' — ' + row.title,
      '',
      '- **File:** ' + row.file,
      '- **Status:** ' + row.status,
      '- **Observed error:** ' + (row.error || 'No error text captured.'),
      '',
      'Root cause requires reproduction and triage; this report does not infer a cause from a failed assertion alone.',
      '',
    ])
    : ['No failed Playwright test cases were recorded.']),
  '## D. Defect register',
  '',
  failures.length
    ? 'The failing tests above are candidate defects. Confirm severity and root cause from screenshots, traces and reproduction before classifying them.'
    : 'No failing Playwright assertions were recorded. This does not prove that untested features are defect-free.',
  '',
  '| ID | Candidate issue | Severity | Status |',
  '|---|---|---|---|',
  ...(failures.length
    ? failures.map((row, index) => '| QA-' + String(index + 1).padStart(3, '0') + ' | ' + cell(row.title) + ' | TRIAGE REQUIRED | ' + row.status.toUpperCase() + ' |')
    : ['| — | No automated test failures recorded | — | — |']),
  '',
  '## E. Performance and accessibility',
  '',
  '- **Basic accessibility checks:** Heading count, labelled form controls and image alt attributes are checked by Playwright.',
  '- **axe-core:** NOT RUN; no axe-core dependency is configured.',
  '- **Lighthouse:** NOT RUN; no Lighthouse audit was configured. No performance, accessibility, Best Practices or SEO scores are claimed.',
  '- **Responsive layout:** Desktop, tablet, 390px and 375px mobile widths are checked by the responsive test module.',
  '',
  '## F. Screenshots and evidence',
  '',
  ...(screenshots.length
    ? screenshots.map((name) => '- [' + name + '](evidence/' + name + ')')
    : ['No visual evidence screenshots were generated.']),
  '',
  'Failure screenshots, videos and traces (when available) are stored under test-results/artifacts/ and are included in the Playwright HTML report.',
  '',
  '## G. Backend test findings',
  '',
  '- **Isolated backend integration tests:** ' + serverStatus,
  '- **Server test totals:** ' + serverTotal + ' tests; ' + serverPass + ' passed; ' + serverFail + ' failed.',
  '- **E2E database:** The browser suite starts a fresh MongoMemoryServer. The server process overrides MONGODB_URI before importing the application and does not connect to Atlas.',
  '- **API checks:** Health response, unauthenticated report access, CORS origin rejection and CSRF rejection are covered by the API/security suite.',
  '- **Persistence and ownership:** Item report persistence/status changes and separate-user visibility are covered by Account tests; existing server tests cover ownership boundaries.',
  ...(serverLog ? ['', '### Captured server test output', '', serverLog.trim().slice(-12000)] : ['', 'Server test output was not captured.']),
  '',
  '## H. Final release recommendation',
  '',
  '**' + release + '**',
  '',
  counts.total === 0
    ? 'Playwright results were unavailable, so this run cannot be used as release evidence.'
    : counts.failed > 0
      ? 'One or more Playwright cases failed. Review their evidence and resolve critical/high-severity defects before release.'
      : serverStatus === 'FAILED'
        ? 'The isolated backend integration suite failed. Do not treat the application as release-ready.'
        : counts.skipped > 0 || counts.flaky > 0 || serverStatus !== 'PASSED'
          ? 'Some checks were skipped, flaky or not reported. Review untested areas before making a release decision.'
          : 'All executed Playwright cases and the isolated backend test suite passed. Manual review and production smoke checks are still recommended.',
  '',
  '## I. Next actions',
  '',
  '- **Must fix immediately:** Review failed tests and any confirmed security/ownership defects. Do not release if a critical or high-severity issue is confirmed.',
  '- **Should fix soon:** Add axe-core and Lighthouse runs if accessibility and performance scores are required release gates.',
  '- **Optional improvements:** Add Firefox/WebKit projects and expand coverage after Chromium results are stable.',
  '',
  '## Scope and limitations',
  '',
  '- Production routes are not mutated by this suite.',
  '- UI/API integration tests target local Vite and a disposable in-memory MongoDB database.',
  '- Found-item report upload currently displays a not-connected message; tests verify that it does not falsely claim submission.',
  '- Unimplemented behaviours are documented as limitations rather than marked as passing features.',
  '',
]

await mkdir(resolve(root, 'test-results'), { recursive: true })
await writeFile(reportPath, lines.join('\n') + '\n', 'utf8')
console.info('QA report written: ' + relative(root, reportPath))
