import { claimSubmissionSchema, claimQuestionSchema, claimAnswerSchema, claimApprovalSchema } from '../validators/claimValidator.js'
import { flagReport } from './moderationRoutes.js'
import { abuseFlagLimit, itemVisionAccountLimit, itemVisionServiceLimit, photoUploadLimit, publicMatchingLimit } from '../middleware/rateLimits.js'
import express, { Router } from 'express'
import {
  createItemReport,
  deleteMyItemReport,
  listPublicItemReports,
  listAutomaticItemMatches,
  listMyItemReports,
  updateMyItemReportStatus,
} from '../controllers/itemReportController.js'
import { requireAuth, verifyCsrf } from '../middleware/authMiddleware.js'
import {
  createItemReportSchema,
  publicItemReportQuerySchema,
  updateItemReportStatusSchema,
} from '../validators/itemReportValidator.js'
import { AppError } from '../utils/AppError.js'
import { analyzeItemPhoto } from '../controllers/itemVisionController.js'
import { getPublicItemPhoto, uploadItemPhoto } from '../controllers/itemPhotoController.js'
import {
  approveClaimRequest,
  askClaimQuestion,
  answerClaimQuestion,
  listClaimRequestsForReport,
  listMyClaimedItems,
  listReceivedClaimRequests,
  rejectClaimRequest,
  submitClaimRequest,
} from '../controllers/claimController.js'

const router = Router()

function validateBody(schema) {
  return (request, _response, next) => {
    const result = schema.safeParse(request.body)
    if (!result.success) {
      const errors = result.error.issues.map((issue) => ({
        field: issue.path.join('.'),
        message: issue.message,
      }))
      next(new AppError(400, 'Please check the submitted report details.', errors))
      return
    }

    request.validatedBody = result.data
    next()
  }
}

function validateQuery(schema) {
  return (request, _response, next) => {
    const result = schema.safeParse(request.query)
    if (!result.success) {
      const errors = result.error.issues.map((issue) => ({
        field: issue.path.join('.'),
        message: issue.message,
      }))
      next(new AppError(400, 'Please check the item listing filters.', errors))
      return
    }

    request.validatedQuery = result.data
    next()
  }
}

router.get('/', validateQuery(publicItemReportQuerySchema), listPublicItemReports)
router.get('/matched', publicMatchingLimit, listAutomaticItemMatches)
router.get('/photos/:photoId', getPublicItemPhoto)

router.use(requireAuth)
router.post('/photos/analyze', verifyCsrf, itemVisionAccountLimit, itemVisionServiceLimit, express.raw({ type: 'image/jpeg', limit: '2mb', inflate: false }), analyzeItemPhoto)
router.post('/photos', verifyCsrf, photoUploadLimit, express.raw({ type: 'image/jpeg', limit: '10mb', inflate: false }), uploadItemPhoto)
router.get('/mine', listMyItemReports)
router.get('/claimed/mine', listMyClaimedItems)
router.get('/claims/received', listReceivedClaimRequests)
router.get('/:id/claims', listClaimRequestsForReport)
router.post('/:id/flags', verifyCsrf, abuseFlagLimit, flagReport)
router.post('/:id/claims', verifyCsrf, validateBody(claimSubmissionSchema), submitClaimRequest)
router.patch('/:id/claims/:claimId/question', verifyCsrf, validateBody(claimQuestionSchema), askClaimQuestion)
router.patch('/:id/claims/:claimId/answer', verifyCsrf, validateBody(claimAnswerSchema), answerClaimQuestion)
router.patch('/:id/claims/:claimId/approve', verifyCsrf, validateBody(claimApprovalSchema), approveClaimRequest)
router.patch('/:id/claims/:claimId/reject', verifyCsrf, rejectClaimRequest)
router.post('/', verifyCsrf, validateBody(createItemReportSchema), createItemReport)
router.delete('/:id', verifyCsrf, deleteMyItemReport)
router.patch('/:id/status', verifyCsrf, validateBody(updateItemReportStatusSchema), updateMyItemReportStatus)

export default router
