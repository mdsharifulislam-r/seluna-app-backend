import express from 'express';

import { MessageController } from './message.controller';

import { MessageValidation } from './message.validation';
import fileUploadHandler from '../../middlewares/fileUploadHandler';

import validateRequest from '../../middlewares/validateRequest';
import auth from '../../middlewares/auth';

const router = express.Router();

router.post(
  '/',
  auth(),
  fileUploadHandler(),
  validateRequest(MessageValidation.createMessageZodSchema),
  MessageController.sendMessage
);
router.get(
  '/:id',
  auth(),
  MessageController.getMessage
);

export const MessageRoutes = router;
