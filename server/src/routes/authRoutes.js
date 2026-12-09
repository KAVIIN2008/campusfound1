import { completeGoogleFlow, deleteGoogleAccount, googleAvailability, startGoogleFlow } from '../controllers/googleAuthController.js'
import { csrfLimit, registerLimit, loginIpLimit, loginAccountIpLimit } from '../middleware/rateLimits.js'
import { Router } from 'express'
import { deleteOwnAccount, getCurrentUser, issueCsrfToken, login, logout, register } from '../controllers/authController.js'
import {
  requireAuth,
  verifyCsrf,
} from '../middleware/authMiddleware.js'
import { deleteAccountSchema, loginSchema, registerSchema } from '../validators/authValidator.js'
import { AppError } from '../utils/AppError.js'

const router = Router()

function validateBody(schema) {
  return (request, _response, next) => {
    const result = schema.safeParse(request.body)
    if (!result.success) {
      const errorList = result.error.issues.map((issue) => ({
        field: issue.path.join('.'),
        message: issue.message,
      }))
      next(new AppError(400, 'Please check the submitted information.', errorList))
      return
    }

    request.validatedBody = result.data
    next()
  }
}

router.get('/google', csrfLimit, googleAvailability)
router.post('/google/start', loginIpLimit, verifyCsrf, startGoogleFlow('login'))
router.get('/google/callback', loginIpLimit, completeGoogleFlow)
router.post('/google/delete/start', loginIpLimit, verifyCsrf, requireAuth, startGoogleFlow('delete'))
router.delete('/google/delete', loginIpLimit, verifyCsrf, requireAuth, deleteGoogleAccount)

router.get('/csrf', csrfLimit, issueCsrfToken)
router.post('/register', registerLimit, verifyCsrf, validateBody(registerSchema), register)
router.post('/login', loginIpLimit, verifyCsrf, validateBody(loginSchema), loginAccountIpLimit, login)
router.get('/me', requireAuth, getCurrentUser)
router.delete('/me', requireAuth, loginIpLimit, verifyCsrf, validateBody(deleteAccountSchema), deleteOwnAccount)
router.post('/logout', verifyCsrf, requireAuth, logout)

export default router
