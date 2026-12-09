import sharp from 'sharp'
import { env } from '../config/env.js'
import { suggestItemDetails } from '../services/itemVision.js'
import { AppError } from '../utils/AppError.js'
import { asyncHandler } from '../utils/asyncHandler.js'

export const analyzeItemPhoto = asyncHandler(async (request, response) => {
  response.set('Cache-Control', 'no-store')
  if (!env.itemVisionApiKey) throw new AppError(503, 'Photo suggestions are unavailable. Enter the item details manually.')
  if (request.get('x-item-vision-consent') !== 'yes') throw new AppError(400, 'Confirm consent before requesting photo analysis.')
  const data = request.body
  if (!Buffer.isBuffer(data) || data.length < 4 || data[0] !== 0xff || data[1] !== 0xd8) {
    throw new AppError(415, 'Choose a valid JPEG photo.')
  }

  let jpeg
  try {
    jpeg = await sharp(data, { limitInputPixels: 4_000_000, failOn: 'warning' })
      .rotate()
      .resize(1024, 1024, { fit: 'inside', withoutEnlargement: true })
      .jpeg({ quality: 80 })
      .toBuffer()
  } catch {
    throw new AppError(415, 'The JPEG photo could not be decoded.')
  }

  let suggestions
  try {
    suggestions = await suggestItemDetails(jpeg, env.itemVisionApiKey, env.itemVisionModel)
  } catch {
    throw new AppError(503, 'Photo suggestions are unavailable. Enter the item details manually.')
  }
  response.json({ success: true, data: suggestions })
})
