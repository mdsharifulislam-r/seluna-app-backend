import express from 'express';
import auth from '../../middlewares/auth';
import { ChatController } from './chat.controller';

const router = express.Router();

router.post(
  '/:id',
  auth(),
  ChatController.createChat
);
router.get(
  '/',
  auth(),
  ChatController.getChat
);

router.get(
  "/unread-counts",
  auth(),
  ChatController.unreadCounts
)

router.get(
  '/:id',
  auth(),
  ChatController.singleChatDetails
)

router.delete(
  '/:id',
  auth(),
  ChatController.deleteChat
)

export const ChatRoutes = router;
