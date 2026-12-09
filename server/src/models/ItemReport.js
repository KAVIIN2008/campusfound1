import mongoose from 'mongoose'

const itemReportSchema = new mongoose.Schema(
  {
    owner: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
      immutable: true,
    },
    type: {
      type: String,
      enum: ['LOST', 'FOUND'],
      required: true,
      immutable: true,
    },
    name: {
      type: String,
      required: true,
      trim: true,
      maxlength: 100,
    },
    category: {
      type: String,
      required: true,
      trim: true,
      maxlength: 60,
    },
    description: {
      type: String,
      required: true,
      trim: true,
      maxlength: 1000,
    },
    location: {
      type: String,
      required: true,
      trim: true,
      maxlength: 160,
    },
    photo: { type: mongoose.Schema.Types.ObjectId, ref: 'ItemPhoto', default: null },
    reportedAt: {
      type: Date,
      required: true,
      default: Date.now,
    },
    status: {
      type: String,
      enum: ['OPEN', 'HANDED_OVER', 'RETURNED', 'CLAIMED'],
      required: true,
      default: 'OPEN',
      validate: {
        validator(value) {
          return this.type === 'FOUND'
            ? ['OPEN', 'HANDED_OVER', 'CLAIMED'].includes(value)
            : ['OPEN', 'RETURNED'].includes(value)
        },
        message: 'The selected status is not valid for this report type.',
      },
    },
    hiddenAt: { type: Date, default: null },
    claimedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    claimedAt: {
      type: Date,
      default: null,
    },
    claimRequests: [{
      proof: { type: String, trim: true, minLength: 10, maxLength: 600 },
      question: { type: String, trim: true, minLength: 5, maxLength: 300 },
      answer: { type: String, trim: true, minLength: 3, maxLength: 600 },
      shareClaimantEmail: { type: Boolean, default: false },
      shareFinderEmail: { type: Boolean, default: false },
      claimant: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        required: true,
      },
      status: {
        type: String,
        enum: ['PENDING', 'APPROVED', 'REJECTED'],
        default: 'PENDING',
        required: true,
      },
      createdAt: {
        type: Date,
        default: Date.now,
      },
      decidedAt: {
        type: Date,
        default: null,
      },
    }],
  },
  {
    timestamps: true,
    strict: 'throw',
  },
)

itemReportSchema.index({ photo: 1 })
itemReportSchema.index({ status: 1, updatedAt: 1, _id: 1 })
itemReportSchema.index({ claimedBy: 1 })
itemReportSchema.index({ 'claimRequests.claimant': 1 })
itemReportSchema.index({ owner: 1, type: 1, createdAt: -1 })
itemReportSchema.index({ type: 1, status: 1, reportedAt: -1, createdAt: -1, _id: -1 })

itemReportSchema.index({ type: 1, status: 1, name: 'text', description: 'text', location: 'text' }, { default_language: 'none' })

const ItemReport = mongoose.models.ItemReport ?? mongoose.model('ItemReport', itemReportSchema)

export default ItemReport
