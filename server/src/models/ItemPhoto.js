import mongoose from 'mongoose'

const itemPhotoSchema = new mongoose.Schema({
  owner: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  contentType: { type: String, enum: ['image/jpeg'], required: true },
  data: { type: Buffer, required: true },
  usedAt: { type: Date, default: null },
  expiresAt: { type: Date, default: () => new Date(Date.now() + 24 * 60 * 60 * 1000), expires: 0 },
}, { timestamps: true })

const ItemPhoto = mongoose.models.ItemPhoto ?? mongoose.model('ItemPhoto', itemPhotoSchema)
export default ItemPhoto
