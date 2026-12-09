import mongoose from 'mongoose'
import User from '../models/User.js'
import ItemReport from '../models/ItemReport.js'
import ItemPhoto from '../models/ItemPhoto.js'
import ReportFlag from '../models/ReportFlag.js'
import { AppError } from '../utils/AppError.js'

export const closedReportStatuses = ['RETURNED', 'HANDED_OVER', 'CLAIMED']
const retentionMs = 90 * 24 * 60 * 60 * 1000
const retentionBatchSize = 100

export function withAccountWrite(accountId, operation) {
  return mongoose.connection.transaction(async (session) => {
    // Serialize writes that create account-owned data against account deletion.
    const account = await User.updateOne({ _id: accountId, suspendedAt: null }, {
      $inc: { dataWriteVersion: 1 },
    }, { session, timestamps: false })
    if (!account.matchedCount) throw new AppError(403, 'This account is unavailable.')
    return operation(session)
  })
}

export function deleteReport(filter) {
  return mongoose.connection.transaction(async (session) => {
    const report = await ItemReport.findOneAndDelete(filter, { session })
    if (!report) return false
    await ReportFlag.deleteMany({ report: report._id }, { session })
    if (report.photo && !await ItemReport.exists({ photo: report.photo }).session(session)) {
      await ItemPhoto.deleteOne({ _id: report.photo, owner: report.owner }, { session })
    }
    return true
  })
}

export function deleteAccount(accountId, credentialFilter) {
  return mongoose.connection.transaction(async (session) => {
    const user = await User.deleteOne({ _id: accountId, ...credentialFilter, role: { $ne: 'ADMIN' } }, { session })
    if (!user.deletedCount) throw new AppError(409, 'This account could not be deleted.')

    const reports = await ItemReport.find({ owner: accountId }).select('_id').lean().session(session)
    const reportIds = reports.map(report => report._id)
    await ReportFlag.deleteMany({
      $or: [{ reporter: accountId }, { report: { $in: reportIds } }],
    }, { session })
    await ItemReport.deleteMany({ owner: accountId }, { session })
    await ItemReport.updateMany({ 'claimRequests.claimant': accountId }, {
      $pull: { claimRequests: { claimant: accountId } },
    }, { session, timestamps: false })
    await ItemReport.updateMany({ claimedBy: accountId }, {
      $set: { claimedBy: null },
    }, { session, timestamps: false })
    await ItemPhoto.deleteMany({ owner: accountId }, { session })
  })
}

export async function purgeClosedReports({ now = new Date(), apply = false } = {}) {
  const filter = {
    status: { $in: closedReportStatuses },
    updatedAt: { $lte: new Date(now.getTime() - retentionMs) },
  }
  if (!apply) return { eligible: await ItemReport.countDocuments(filter) }

  const candidates = await ItemReport.find(filter).sort({ updatedAt: 1, _id: 1 })
    .limit(retentionBatchSize).select('_id').lean()
  let deleted = 0
  for (const { _id } of candidates) {
    if (await deleteReport({ ...filter, _id })) deleted += 1
  }
  return { scanned: candidates.length, deleted }
}
