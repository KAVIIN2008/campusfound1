import { withAccountWrite } from '../services/accountData.js'
import mongoose from 'mongoose'
import ItemReport from '../models/ItemReport.js'
import { AppError } from '../utils/AppError.js'
import { asyncHandler } from '../utils/asyncHandler.js'

function assertObjectId(value, label) {
  if (!mongoose.isValidObjectId(value)) {
    throw new AppError(400, `The ${label} is invalid.`)
  }
}

function serializeClaim(claim) {
  const claimant = claim.claimant && typeof claim.claimant === 'object'
    ? {
        id: claim.claimant._id?.toString?.() ?? claim.claimant.toString(),
        fullName: claim.claimant.fullName,
      }
    : { id: claim.claimant?.toString?.() ?? '' }

  return {
    id: claim._id.toString(),
    claimant,
    status: claim.status,
    createdAt: claim.createdAt,
    decidedAt: claim.decidedAt,
    proof: claim.proof ?? null,
    question: claim.question ?? null,
    answer: claim.answer ?? null,
    ...(claim.status === 'APPROVED' && claim.shareClaimantEmail && claim.claimant?.email
      ? { claimantEmail: claim.claimant.email } : {}),
  }
}

function serializeReport(report, { includeClaims = false } = {}) {
  return {
    id: report._id.toString(),
    type: report.type,
    name: report.name,
    category: report.category,
    description: report.description,
    location: report.location,
    image: report.photo ? `/api/items/photos/${report.photo}` : null,
    imageAlt: report.name ? `Photo of ${report.name}` : 'Item photo',
    reportedAt: report.reportedAt,
    status: report.status,
    claimedAt: report.claimedAt,
    createdAt: report.createdAt,
    updatedAt: report.updatedAt,
    ...(includeClaims ? { claims: (report.claimRequests ?? []).map(claim => serializeClaim(claim)) } : {}),
  }
}

export const submitClaimRequest = asyncHandler(async (request, response) => {
  assertObjectId(request.params.id, 'item ID')

  const report = await ItemReport.findById(request.params.id)
  if (!report || report.type !== 'FOUND' || report.status !== 'OPEN' || report.hiddenAt) {
    throw new AppError(404, 'This found item is no longer available to claim.')
  }
  if (report.owner.equals(request.authUser._id)) {
    throw new AppError(403, 'You cannot submit a claim for an item you reported.')
  }

  const { proof, shareEmail } = request.validatedBody
  const updated = await withAccountWrite(request.authUser._id, session => ItemReport.findOneAndUpdate(
    {
      _id: request.params.id,
      type: 'FOUND',
      status: 'OPEN',
      hiddenAt: null,
      claimRequests: {
        $not: {
          $elemMatch: {
            claimant: request.authUser._id,
            status: { $in: ['PENDING', 'APPROVED'] },
          },
        },
      },
    },
    {
      $push: {
        claimRequests: {
          claimant: request.authUser._id,
          proof,
          shareClaimantEmail: shareEmail,
          status: 'PENDING',
          createdAt: new Date(),
        },
      },
    },
    { returnDocument: 'after', runValidators: true, session },
  ))

  if (!updated) {
    throw new AppError(409, 'You already have an active claim request for this item, or it is no longer available.')
  }

  response.status(201).json({
    success: true,
    message: 'Your claim request was sent to the person who reported this item.',
    data: { report: serializeReport({ ...updated.toObject(), description: 'Identifying details are reserved for claim review.' }) },
  })
})

export const listReceivedClaimRequests = asyncHandler(async (request, response) => {
  response.set('Cache-Control', 'no-store')
  const reports = await ItemReport.find({
    owner: request.authUser._id,
    hiddenAt: null,
    'claimRequests.0': { $exists: true },
  })
    .populate('claimRequests.claimant', 'fullName email')
    .sort({ updatedAt: -1 })
    .lean()

  response.json({
    success: true,
    message: 'Your incoming claim requests were retrieved.',
    data: {
      reports: reports.map((report) => serializeReport(report, { includeClaims: true })),
    },
  })
})

export const listMyClaimedItems = asyncHandler(async (request, response) => {
  const claimant = request.authUser._id
  const [approved, pending] = await Promise.all([
    ItemReport.find({ claimedBy: claimant, status: 'CLAIMED', hiddenAt: null })
      .populate('owner', 'email').sort({ claimedAt: -1 }).lean(),
    ItemReport.find({ status: 'OPEN', hiddenAt: null, claimRequests: { $elemMatch: { claimant, status: 'PENDING' } } })
      .select({ name: 1, claimRequests: { $elemMatch: { claimant, status: 'PENDING' } } }).lean(),
  ])

  response.set('Cache-Control', 'no-store')
  response.json({
    success: true,
    data: {
      reports: approved.map(report => {
        const claim = report.claimRequests.find(entry => entry.status === 'APPROVED' && entry.claimant.equals(claimant))
        return { ...serializeReport(report), finderEmail: claim?.shareFinderEmail ? report.owner?.email ?? null : null }
      }),
      pending: pending.map(report => ({
        reportId: report._id.toString(), name: report.name,
        claim: serializeClaim(report.claimRequests[0]),
      })),
    },
  })
})

export const askClaimQuestion = asyncHandler(async (request, response) => {
  assertObjectId(request.params.id, 'item ID')
  assertObjectId(request.params.claimId, 'claim request ID')
  const { question } = request.validatedBody
  const result = await ItemReport.updateOne({
    _id: request.params.id, owner: request.authUser._id, status: 'OPEN', hiddenAt: null,
    claimRequests: { $elemMatch: { _id: request.params.claimId, status: 'PENDING', question: null } },
  }, { $set: { 'claimRequests.$.question': question } }, { runValidators: true })
  if (!result.matchedCount) throw new AppError(404, 'This claim is unavailable for questions.')
  response.json({ success: true, data: null })
})

export const answerClaimQuestion = asyncHandler(async (request, response) => {
  assertObjectId(request.params.id, 'item ID')
  assertObjectId(request.params.claimId, 'claim request ID')
  const { answer } = request.validatedBody
  const result = await ItemReport.updateOne({
    _id: request.params.id, status: 'OPEN', hiddenAt: null,
    claimRequests: { $elemMatch: {
      _id: request.params.claimId, claimant: request.authUser._id, status: 'PENDING',
      question: { $type: 'string' }, answer: null,
    } },
  }, { $set: { 'claimRequests.$.answer': answer } }, { runValidators: true })
  if (!result.matchedCount) throw new AppError(404, 'This question is unavailable for answers.')
  response.json({ success: true, data: null })
})

export const listClaimRequestsForReport = asyncHandler(async (request, response) => {
  response.set('Cache-Control', 'no-store')
  assertObjectId(request.params.id, 'item ID')

  const report = await ItemReport.findOne({
    _id: request.params.id,
    owner: request.authUser._id,
    type: 'FOUND',
    hiddenAt: null,
  })
    .populate('claimRequests.claimant', 'fullName email')
    .lean()

  if (!report) throw new AppError(404, 'This found report was not found in your account.')

  response.json({
    success: true,
    message: 'Claim requests for this report were retrieved.',
    data: { report: serializeReport(report, { includeClaims: true }) },
  })
})

export const approveClaimRequest = asyncHandler(async (request, response) => {
  assertObjectId(request.params.id, 'item ID')
  assertObjectId(request.params.claimId, 'claim request ID')
  const isReportOwner = await ItemReport.exists({ _id: request.params.id, owner: request.authUser._id, type: 'FOUND' })
  if (!isReportOwner) throw new AppError(404, 'This found report was not found in your account.')

  const filter = {
    _id: request.params.id,
    owner: request.authUser._id,
    type: 'FOUND',
    status: 'OPEN',
    hiddenAt: null,
    claimRequests: {
      $elemMatch: { _id: request.params.claimId, status: 'PENDING',
        $or: [{ question: null }, { answer: { $type: 'string' } }] },
    },
  }
  const pendingReport = await ItemReport.findOne(filter).select('claimRequests')
  const pendingClaim = pendingReport?.claimRequests.id(request.params.claimId)

  if (!pendingClaim) {
    throw new AppError(409, 'This claim request has already been handled, or the item is no longer available.')
  }

  const decidedAt = new Date()
  const report = await ItemReport.findOneAndUpdate(
    filter,
    {
      $set: {
        status: 'CLAIMED',
        claimedBy: pendingClaim.claimant,
        claimedAt: decidedAt,
        'claimRequests.$[approved].status': 'APPROVED',
        'claimRequests.$[approved].shareFinderEmail': request.validatedBody.shareEmail,
        'claimRequests.$[approved].decidedAt': decidedAt,
        'claimRequests.$[other].status': 'REJECTED',
        'claimRequests.$[other].decidedAt': decidedAt,
      },
    },
    {
      returnDocument: 'after',
      arrayFilters: [
        { 'approved._id': pendingClaim._id, 'approved.status': 'PENDING' },
        { 'other.status': 'PENDING', 'other._id': { $ne: pendingClaim._id } },
      ],
    },
  )

  if (!report) {
    throw new AppError(409, 'This claim request has already been handled, or the item is no longer available.')
  }

  response.json({
    success: true,
    message: 'The claim was approved. The item has been removed from active listings.',
    data: { report: serializeReport(report, { includeClaims: true }) },
  })
})

export const rejectClaimRequest = asyncHandler(async (request, response) => {
  assertObjectId(request.params.id, 'item ID')
  assertObjectId(request.params.claimId, 'claim request ID')
  const isReportOwner = await ItemReport.exists({ _id: request.params.id, owner: request.authUser._id, type: 'FOUND' })
  if (!isReportOwner) throw new AppError(404, 'This found report was not found in your account.')

  const report = await ItemReport.findOneAndUpdate(
    {
      _id: request.params.id,
      owner: request.authUser._id,
      type: 'FOUND',
      status: 'OPEN',
      hiddenAt: null,
      claimRequests: {
        $elemMatch: { _id: request.params.claimId, status: 'PENDING' },
      },
    },
    {
      $set: {
        'claimRequests.$.status': 'REJECTED',
        'claimRequests.$.decidedAt': new Date(),
      },
    },
    { returnDocument: 'after', runValidators: true },
  )

  if (!report) {
    throw new AppError(409, 'This claim request has already been handled, or the item is no longer available.')
  }

  response.json({
    success: true,
    message: 'The claim request was rejected.',
    data: { report: serializeReport(report, { includeClaims: true }) },
  })
})
