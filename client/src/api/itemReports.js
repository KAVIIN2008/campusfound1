import { getCsrfToken, invalidateCsrfToken } from '../auth/authApi.js'

async function readJson(response) {
  const result = await response.json().catch(() => ({}))
  if (!response.ok) {
    const error = new Error(result.message || 'The item request could not be completed.')
    error.status = response.status
    error.errors = result.errors || []
    throw error
  }
  return result
}

export async function getPublicItemReports({
  type,
  search = '',
  category = '',
  sort = 'newest',
  page = 1,
  limit = 12,
  signal,
}) {
  const query = new URLSearchParams({ type, sort, page: String(page), limit: String(limit) })
  if (search.trim()) query.set('search', search.trim())
  if (category && category !== 'All Items') query.set('category', category)

  const response = await fetch(`/api/items?${query.toString()}`, {
    method: 'GET',
    credentials: 'include',
    headers: { Accept: 'application/json' },
    signal,
  })
  const result = await readJson(response)
  if (!Array.isArray(result.data?.reports) || !result.data?.pagination) {
    throw new Error('The item listing response was incomplete. Please try again.')
  }
  return result.data
}

export function getLostItems(options = {}) {
  return getPublicItemReports({ ...options, type: 'LOST' })
}

export function getFoundItems(options = {}) {
  return getPublicItemReports({ ...options, type: 'FOUND' })
}

export async function getAutomaticItemMatches({ signal } = {}) {
  const response = await fetch('/api/items/matched', {
    method: 'GET',
    credentials: 'include',
    headers: { Accept: 'application/json' },
    signal,
  })
  const result = await readJson(response)
  if (!Array.isArray(result.data?.matches)) {
    throw new Error('The matched items response was incomplete. Please try again.')
  }
  return result.data.matches.map((match) => ({
    ...match,
    lost: formatPublicReport(match.lost),
    found: formatPublicReport(match.found),
  }))
}

export function formatPublicReport(report) {
  const reportedAt = report.reportedAt || report.createdAt
  const date = new Date(reportedAt)
  const reportedDate = Number.isNaN(date.getTime())
    ? 'Date unavailable'
    : new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }).format(date)

  return {
    ...report,
    reportedAt,
    reportedDate,
    image: report.image || null,
    imageAlt: report.imageAlt || 'No item photo was provided',
    identifyingDetails: '',
  }
}

async function mutateItem(path, method, body) {
  const csrfToken = await getCsrfToken()
  const response = await fetch(path, {
    method,
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      'X-CSRF-Token': csrfToken,
      Accept: 'application/json',
    },
    body: JSON.stringify(body),
  })
  invalidateCsrfToken(response.status, csrfToken)
  return readJson(response)
}

export async function getMyItemReports() {
  const response = await fetch('/api/items/mine', {
    method: 'GET',
    credentials: 'include',
    headers: { Accept: 'application/json' },
  })
  const result = await readJson(response)
  return result.data.reports
}


async function prepareJpegForUpload(file) {
  const bitmap = await createImageBitmap(file)
  try {
    const scale = Math.min(1, 1600 / Math.max(bitmap.width, bitmap.height))
    const canvas = document.createElement('canvas')
    canvas.width = Math.max(1, Math.round(bitmap.width * scale))
    canvas.height = Math.max(1, Math.round(bitmap.height * scale))
    const context = canvas.getContext('2d')
    if (!context) throw new Error('Your browser could not prepare the photo for upload.')
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
    const blob = await new Promise((resolve, reject) => {
      canvas.toBlob((result) => result ? resolve(result) : reject(new Error('The photo could not be prepared for upload.')), 'image/jpeg', 0.82)
    })
    if (blob.size > 10 * 1024 * 1024) throw new Error('The prepared photo is larger than 10 MB.')
    return blob
  } finally {
    bitmap.close?.()
  }
}

export async function analyzeItemPhoto(file, signal) {
  const photo = await prepareJpegForUpload(file)
  if (photo.size > 2 * 1024 * 1024) throw new Error('The prepared photo is too large for AI analysis.')
  const csrfToken = await getCsrfToken()
  const response = await fetch('/api/items/photos/analyze', {
    method: 'POST',
    credentials: 'include',
    headers: {
      'Content-Type': 'image/jpeg',
      'X-CSRF-Token': csrfToken,
      'X-Item-Vision-Consent': 'yes',
      Accept: 'application/json',
    },
    body: photo,
    signal,
  })
  invalidateCsrfToken(response.status, csrfToken)
  return (await readJson(response)).data
}

export async function uploadItemPhoto(file) {
  const csrfToken = await getCsrfToken()
  const photo = await prepareJpegForUpload(file)
  const response = await fetch('/api/items/photos', {
    method: 'POST',
    credentials: 'include',
    headers: {
      'Content-Type': 'image/jpeg',
      'X-CSRF-Token': csrfToken,
      Accept: 'application/json',
    },
    body: photo,
  })
  invalidateCsrfToken(response.status, csrfToken)
  const result = await readJson(response)
  if (!result.data?.photoId) throw new Error('The photo upload response was incomplete.')
  return result.data.photoId
}

export async function createMyItemReport(details) {
  const result = await mutateItem('/api/items', 'POST', details)
  return result.data.report
}

export async function updateMyItemReportStatus(id, status) {
  const result = await mutateItem(
    `/api/items/${encodeURIComponent(id)}/status`,
    'PATCH',
    { status },
  )
  return result.data.report
}

export async function submitItemClaim(itemId, details) {
  const result = await mutateItem(`/api/items/${encodeURIComponent(itemId)}/claims`, 'POST', details)
  return result.data.report
}

export async function getReceivedClaimRequests() {
  const response = await fetch('/api/items/claims/received', {
    method: 'GET',
    credentials: 'include',
    headers: { Accept: 'application/json' },
  })
  const result = await readJson(response)
  return result.data.reports
}

export async function getMyClaimedItems() {
  const response = await fetch('/api/items/claimed/mine', {
    method: 'GET',
    credentials: 'include',
    headers: { Accept: 'application/json' },
  })
  const result = await readJson(response)
  return result.data
}

export async function decideItemClaim(itemId, claimId, decision, shareEmail = false) {
  if (!['approve', 'reject'].includes(decision)) {
    throw new Error('Unsupported claim decision.')
  }
  const result = await mutateItem(
    `/api/items/${encodeURIComponent(itemId)}/claims/${encodeURIComponent(claimId)}/${decision}`,
    'PATCH',
    decision === 'approve' ? { shareEmail } : {},
  )
  return result.data.report
}

export function askItemClaimQuestion(itemId, claimId, question) {
  return mutateItem(`/api/items/${encodeURIComponent(itemId)}/claims/${encodeURIComponent(claimId)}/question`, 'PATCH', { question })
}

export function answerItemClaimQuestion(itemId, claimId, answer) {
  return mutateItem(`/api/items/${encodeURIComponent(itemId)}/claims/${encodeURIComponent(claimId)}/answer`, 'PATCH', { answer })
}

export function flagItemReport(id, reason) {
  return mutateItem(`/api/items/${encodeURIComponent(id)}/flags`, 'POST', { reason })
}


export function deleteMyItemReport(id) {
  return mutateItem(`/api/items/${encodeURIComponent(id)}`, 'DELETE', {})
}
