import express from 'express';
import { USER_ROLES } from '../../../enums/user';
import auth from '../../middlewares/auth';
import validateRequest from '../../middlewares/validateRequest';
import { VerificationController } from './verification.controller';
import { VerificationValidation } from './verification.validation';

const router = express.Router();

// current identity / age verification state of the logged-in user
router.get('/status', auth(USER_ROLES.USER), VerificationController.getStatus);

// start (or restart) a Veriff session -> { url, session_id }
router.post(
  '/session',
  auth(USER_ROLES.USER),
  validateRequest(VerificationValidation.createSessionZodSchema),
  VerificationController.createSession
);

// after a declined / expired / abandoned / resubmission attempt
router.post('/manual-review', auth(USER_ROLES.USER), VerificationController.requestManualReview);

export const VerificationRoutes = router;
