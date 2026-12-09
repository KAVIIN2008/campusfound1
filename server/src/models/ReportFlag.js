import mongoose from 'mongoose'

const schema = new mongoose.Schema({
  report: { type: mongoose.Schema.Types.ObjectId, ref: 'ItemReport', required: true, immutable: true },
  reporter: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, immutable: true },
  reason: { type: String, required: true, trim: true, minLength: 3, maxLength: 500 },
}, { timestamps: true, strict: 'throw' })

schema.index({ report: 1, reporter: 1 }, { unique: true })
schema.index({ createdAt: -1 })
schema.index({ reporter: 1 })

export default mongoose.models.ReportFlag ?? mongoose.model('ReportFlag', schema)
