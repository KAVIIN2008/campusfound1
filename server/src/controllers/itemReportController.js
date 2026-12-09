import { deleteReport, withAccountWrite } from '../services/accountData.js'
import { maxPublicReportPage } from '../validators/itemReportValidator.js'
import mongoose from 'mongoose'
import ItemReport from '../models/ItemReport.js'
import ItemPhoto from '../models/ItemPhoto.js'
import { AppError } from '../utils/AppError.js'
import { asyncHandler } from '../utils/asyncHandler.js'
import { buildItemMatches } from '../services/itemMatching.js'

function serializeReport(report) {
  return {
    id: report.id,
    type: report.type,
    name: report.name,
    category: report.category,
    description: report.description,
    location: report.location,
    image: report.photo ? `/api/items/photos/${report.photo}` : null,
    imageAlt: report.name ? `Photo of ${report.name}` : 'Item photo',
    reportedAt: report.reportedAt,
    status: report.status,
    hidden: Boolean(report.hiddenAt),
    claimedAt: report.claimedAt ?? null,
    pendingClaimCount: (report.claimRequests ?? []).filter((claim) => claim.status === 'PENDING').length,
    createdAt: report.createdAt,
    updatedAt: report.updatedAt,
  }
}

export const listMyItemReports = asyncHandler(async (request, response) => {
  const reports = await ItemReport.find({ owner: request.authUser._id })
    .sort({ createdAt: -1 })
    .lean()

  response.json({
    success: true,
    message: 'Your item reports were retrieved.',
    data: { reports: reports.map((report) => serializeReport({ ...report, id: report._id.toString() })) },
  })
})

function serializePublicReport(report) {
  return {
    id: report._id.toString(),
    type: report.type,
    name: report.name,
    category: report.category,
    description: report.type === 'FOUND' ? 'Identifying details are reserved for claim review.' : report.description,
    location: report.location,
    image: report.photo ? `/api/items/photos/${report.photo}` : null,
    imageAlt: report.name ? `Photo of ${report.name}` : 'Item photo',
    reportedAt: report.reportedAt,
    status: report.status,
    createdAt: report.createdAt,
    updatedAt: report.updatedAt,
  }
}

export const listPublicItemReports = asyncHandler(async (request, response) => {
  response.set('Cache-Control', 'no-store')
  const { type, search, category, sort, page, limit } = request.validatedQuery
  const filter = { type, status: 'OPEN', hiddenAt: null }

  if (category) filter.category = category
  if (search) {
    const phrase = search.replace(/["\\]/g, ' ').trim()
    if (phrase) {
      filter.$text = { $search: '"' + phrase + '"' }
      // The text index also contains private found descriptions. Only expose
      // matches that can be explained by fields shown in the public listing.
      if (type === 'FOUND') {
        const escaped = phrase.replace(/[.*+?^\${}()|[\]\\]/g, '\\$&')
        const literal = new RegExp('(?<![\\p{L}\\p{N}])' + escaped + '(?![\\p{L}\\p{N}])', 'iu')
        filter.$or = [{ name: literal }, { location: literal }]
      }
    }
    else filter._id = { $in: [] }
  }

  const direction = sort === 'oldest' ? 1 : -1
  const offset = (page - 1) * limit
  const [reports, total] = await Promise.all([
    ItemReport.find(filter)
      .select('type name category description location photo reportedAt status createdAt updatedAt')
      .sort({ reportedAt: direction, createdAt: direction, _id: direction })
      .skip(offset)
      .limit(limit)
      .lean(),
    ItemReport.countDocuments(filter),
  ])
  const totalPages = Math.min(maxPublicReportPage, Math.ceil(total / limit))

  response.json({
    success: true,
    message: 'Public item reports were retrieved.',
    data: {
      reports: reports.map(serializePublicReport),
      pagination: {
        page,
        limit,
        total,
        totalPages,
        hasNextPage: page < totalPages,
        hasPreviousPage: page > 1,
      },
    },
  })
})


function serializeMatchedReport(report) {
  return {
    id: report._id.toString(),
    type: report.type,
    name: report.name,
    category: report.category,
    description: report.type === 'FOUND'
      ? 'Identifying details are reserved for claim review.'
      : report.description,
    location: report.location,
    image: report.photo ? `/api/items/photos/${report.photo}` : null,
    imageAlt: report.name ? `Photo of ${report.name}` : 'Item photo',
    reportedAt: report.reportedAt,
    status: report.status,
    createdAt: report.createdAt,
    updatedAt: report.updatedAt,
  }
}

export const listAutomaticItemMatches = asyncHandler(async (_request, response) => {
  response.set('Cache-Control', 'no-store')
  const newestOpenReports = type => ItemReport.find({ type, status: 'OPEN', hiddenAt: null })
    .select('_id owner type name category location photo reportedAt status createdAt updatedAt' + (type === 'LOST' ? ' description' : ''))
    .sort({ reportedAt: -1, createdAt: -1, _id: -1 })
    .limit(100)
    .lean()
  const [lost, found] = await Promise.all([newestOpenReports('LOST'), newestOpenReports('FOUND')])
  const reports = [...lost, ...found]

  const matches = buildItemMatches(reports).slice(0, 100).map((match) => ({
    id: match.id,
    score: match.score,
    matchedOn: match.matchedOn,
    lost: serializeMatchedReport(match.lost),
    found: serializeMatchedReport(match.found),
  }))

  response.json({
    success: true,
    message: 'Automatically matched lost and found reports were retrieved.',
    data: { matches },
  })
})

export const createItemReport = asyncHandler(async (request, response) => {
  const { type, name, category, description, location, reportedAt, photoId } = request.validatedBody
  const report = await withAccountWrite(request.authUser._id, async (session) => {
    let photo = null
    if (photoId) {
      photo = await ItemPhoto.findOneAndUpdate(
        { _id: photoId, owner: request.authUser._id, usedAt: null, expiresAt: { $gt: new Date() } },
        { $set: { usedAt: new Date(), expiresAt: null } },
        { returnDocument: 'after', session },
      )
      if (!photo) throw new AppError(400, 'The uploaded photo is invalid, expired, or already attached to another report.')
    }

    const [created] = await ItemReport.create([{
      owner: request.authUser._id,
      type,
      name,
      category,
      description,
      location,
      photo: photo?._id ?? null,
      reportedAt: reportedAt ? new Date(reportedAt) : new Date(),
      status: 'OPEN',
    }], { session })
    return created
  })

  response.status(201).json({
    success: true,
    message: 'Your report was saved to your account.',
    data: { report: serializeReport(report) },
  })
})

export const updateMyItemReportStatus = asyncHandler(async (request, response) => {
  if (!mongoose.isValidObjectId(request.params.id)) {
    throw new AppError(400, 'The report ID is invalid.')
  }

  const { status } = request.validatedBody
  const allowedStatuses = status === 'HANDED_OVER'
    ? ['FOUND']
    : status === 'RETURNED'
      ? ['LOST']
      : ['LOST', 'FOUND']

  const update = { $set: { status } }
  const options = { returnDocument: 'after' }

  if (status === 'HANDED_OVER') {
    update.$set['claimRequests.$[pending].status'] = 'REJECTED'
    update.$set['claimRequests.$[pending].decidedAt'] = new Date()
    options.arrayFilters = [{ 'pending.status': 'PENDING' }]
  }

  const report = await ItemReport.findOneAndUpdate(
    {
      _id: request.params.id,
      owner: request.authUser._id,
      type: { $in: allowedStatuses },
      status: { $ne: 'CLAIMED' },
    },
    update,
    options,
  )

  if (!report) {
    const ownedReport = await ItemReport.findOne({
      _id: request.params.id,
      owner: request.authUser._id,
    }).select('type').lean()
    if (!ownedReport) throw new AppError(404, 'This report was not found in your account.')
    if (!allowedStatuses.includes(ownedReport.type)) {
      throw new AppError(400, 'The selected status is not valid for this report type.')
    }
    throw new AppError(409, 'A claimed item cannot be reopened or changed.')
  }

  response.json({
    success: true,
    message: status === 'HANDED_OVER'
      ? 'The report was marked as handed over and pending claim requests were closed.'
      : 'The report status was updated.',
    data: { report: serializeReport(report) },
  })
})


export const deleteMyItemReport = asyncHandler(async (request, response) => {
  if (!mongoose.isObjectIdOrHexString(request.params.id)) throw new AppError(400, 'The report ID is invalid.')
  const deleted = await deleteReport({ _id: request.params.id, owner: request.authUser._id })
  if (!deleted) throw new AppError(404, 'This report was not found in your account.')
  response.json({ success: true, data: null })
})
