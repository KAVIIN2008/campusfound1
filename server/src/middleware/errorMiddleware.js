import mongoose from 'mongoose'
import { AppError } from '../utils/AppError.js'

export function notFoundHandler(request, _response, next) {
  next(new AppError(404, `Route not found: ${request.method} ${request.path}`))
}

export function errorHandler(error, request, response, _next) {
  if (error instanceof AppError) {
    response.status(error.statusCode).json({
      success: false,
      message: error.message,
      ...(error.errors ? { errors: error.errors } : {}),
    })
    return
  }

  if (error?.type === 'entity.too.large') {
    const message = request.is('image/jpeg')
      ? 'The uploaded photo is larger than the 10 MB limit.'
      : 'The JSON body is larger than the 32 KB limit.'
    response.status(413).json({ success: false, message })
    return
  }

  if (error?.type === 'encoding.unsupported') {
    response.status(415).json({ success: false, message: 'This request body encoding is not supported.' })
    return
  }

  if (error?.type === 'entity.parse.failed') {
    response.status(400).json({
      success: false,
      message: 'Request body contains invalid JSON.',
    })
    return
  }

  if (error?.code === 11000) {
    response.status(409).json({
      success: false,
      message: 'The submitted record conflicts with an existing record.',
    })
    return
  }

  if (error instanceof mongoose.Error.ValidationError || error instanceof mongoose.Error.CastError) {
    response.status(400).json({
      success: false,
      message: 'The submitted data is invalid.',
    })
    return
  }

  console.error(error)
  response.status(500).json({
    success: false,
    message: 'An unexpected server error occurred.',
  })
}
