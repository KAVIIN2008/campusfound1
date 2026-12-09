import sharp from 'sharp'
import { withAccountWrite } from '../services/accountData.js'
import ItemReport from '../models/ItemReport.js'
import mongoose from 'mongoose'
import ItemPhoto from '../models/ItemPhoto.js'
import { AppError } from '../utils/AppError.js'
import { asyncHandler } from '../utils/asyncHandler.js'

const maximumPhotoSize = 10 * 1024 * 1024

export const uploadItemPhoto = asyncHandler(async (request, response) => {
  const data = request.body
  if (!Buffer.isBuffer(data) || data.length < 4 || data.length > maximumPhotoSize) {
    throw new AppError(400, 'Choose a JPEG photo smaller than 10 MB.')
  }
  if (data[0] !== 0xff || data[1] !== 0xd8 || data[data.length - 2] !== 0xff || data[data.length - 1] !== 0xd9) {
    throw new AppError(415, 'The uploaded file is not a valid JPEG photo.')
  }

  let jpeg
  try {
    jpeg = await sharp(data, { limitInputPixels: 16_000_000, failOn: 'warning' })
      .rotate()
      .resize(1600, 1600, { fit: 'inside', withoutEnlargement: true })
      .jpeg({ quality: 85 })
      .toBuffer()
  } catch {
    throw new AppError(415, 'The JPEG photo could not be decoded.')
  }

  const owner = request.authUser._id
  const photo = await withAccountWrite(owner, async (session) => {
    const total = await ItemPhoto.countDocuments({ owner }).session(session)
    const unused = await ItemPhoto.countDocuments({ owner, usedAt: null }).session(session)
    if (total >= 100) throw new AppError(429, 'The account has reached its 100-photo storage limit.')
    if (unused >= 5) {
      throw new AppError(429, 'Photo quota reached. Attach an unused photo to a report or wait for it to expire.')
    }
    const [created] = await ItemPhoto.create([{ owner, contentType: 'image/jpeg', data: jpeg }], { session })
    return created
  })
  response.status(201).json({
    success: true,
    message: 'Photo uploaded securely.',
    data: { photoId: photo.id },
  })
})

export const getPublicItemPhoto = asyncHandler(async (request, response) => {
  if (!mongoose.isValidObjectId(request.params.photoId)) {
    throw new AppError(404, 'This item photo was not found.')
  }
  if (!await ItemReport.exists({ photo: request.params.photoId, hiddenAt: null })) {
    throw new AppError(404, 'This item photo was not found.')
  }
  const photo = await ItemPhoto.findOne({ _id: request.params.photoId, usedAt: { $ne: null } }).select('contentType data')
  if (!photo) throw new AppError(404, 'This item photo was not found.')

  response.set({
    'Content-Type': photo.contentType,
    'Content-Length': String(photo.data.length),
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
    'Content-Security-Policy': "default-src 'none'; sandbox",
  })
  response.send(photo.data)
})
