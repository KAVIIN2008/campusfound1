import { withAccountWrite } from '../services/accountData.js'
import { Router } from 'express'
import mongoose from 'mongoose'
import { z } from 'zod'
import User from '../models/User.js'
import ItemReport from '../models/ItemReport.js'
import ReportFlag from '../models/ReportFlag.js'
import { requireAuth, requireRoles, verifyCsrf } from '../middleware/authMiddleware.js'
import { AppError } from '../utils/AppError.js'

const router = Router()
const flagSchema = z.object({ reason: z.string().trim().min(3).max(500) }).strict()
const visibilitySchema = z.object({ hidden: z.boolean() }).strict()
const suspensionSchema = z.object({ suspended: z.boolean() }).strict()

function input(request, schema) {
  const result = schema.safeParse(request.body)
  if (!mongoose.isObjectIdOrHexString(request.params.id) || !result.success) {
    throw new AppError(400, 'Invalid moderation request.')
  }
  return result.data
}

export async function flagReport(request, response) {
  const { reason } = input(request, flagSchema)
  await withAccountWrite(request.authUser._id, async (session) => {
    // Touch the parent so this insert conflicts with concurrent report deletion.
    const report = await ItemReport.findOneAndUpdate({
      _id: request.params.id, hiddenAt: null, status: 'OPEN',
    }, { $currentDate: { updatedAt: true } }, { session, timestamps: false }).select('_id')
    if (!report) throw new AppError(404, 'This report is unavailable.')
    await ReportFlag.updateOne({ report: report._id, reporter: request.authUser._id }, {
      $setOnInsert: { reason },
    }, { upsert: true, runValidators: true, session })
  })
  response.json({ success: true, data: null, message: 'Report sent for moderation.' })
}

router.use(requireAuth, requireRoles('ADMIN'))
router.get('/flags', async (_request, response) => {
  response.set('Cache-Control', 'no-store')
  const flags = await ReportFlag.find().sort({ createdAt: -1 }).limit(100)
    .select('report reporter reason createdAt').lean()
  response.json({ success: true, data: { flags: flags.map(({ _id, report, reporter, reason, createdAt }) =>
    ({ id: _id, reportId: report, reporterId: reporter, reason, createdAt })) } })
})

router.patch('/reports/:id', verifyCsrf, async (request, response) => {
  const { hidden } = input(request, visibilitySchema)
  const result = await ItemReport.updateOne({ _id: request.params.id }, { $set: { hiddenAt: hidden ? new Date() : null } })
  if (!result.matchedCount) throw new AppError(404, 'Report not found.')
  response.json({ success: true, data: { hidden } })
})

router.patch('/users/:id', verifyCsrf, async (request, response) => {
  const { suspended } = input(request, suspensionSchema)
  const result = await User.updateOne({ _id: request.params.id, role: { $ne: 'ADMIN' } }, {
    $set: { suspendedAt: suspended ? new Date() : null },
    ...(suspended ? { $inc: { sessionVersion: 1 } } : {}),
  })
  if (!result.matchedCount) throw new AppError(404, 'Moderatable account not found.')
  response.json({ success: true, data: { suspended } })
})

export default router
