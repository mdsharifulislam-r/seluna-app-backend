import express from 'express';
import { StatusCodes } from 'http-status-codes';
import config from '../../../config';
import ApiError from '../../../errors/ApiError';
import { USER_ROLES } from '../../../enums/user';
import auth from '../../middlewares/auth';
import validateRequest from '../../middlewares/validateRequest';
import { SubscriptionController } from './subscription.controller';
import { SubscriptionValidation } from './subscription.validation';

const router = express.Router();

router
  .route('/')
  .get(auth(USER_ROLES.USER, USER_ROLES.ADMIN, USER_ROLES.SUPER_ADMIN), SubscriptionController.getSubscription);

// free "demo" subscriptions are for QA only: disabled in production
router
  .route('/demo')
  .post(
    (req, res, next) =>
      config.node_env === 'production'
        ? next(new ApiError(StatusCodes.NOT_FOUND, 'Not found', 'NOT_FOUND'))
        : next(),
    auth(USER_ROLES.USER),
    validateRequest(SubscriptionValidation.subscribeByStripeZodSchema),
    SubscriptionController.demoSubscription
  );

router
  .route('/stripe')
  .post(
    auth(USER_ROLES.USER),
    validateRequest(SubscriptionValidation.subscribeByStripeZodSchema),
    SubscriptionController.stripeSubscription
  );

router
  .route('/stripe/renew')
  .post(auth(USER_ROLES.USER), SubscriptionController.renewSubscription);

router
  .route('/subscription-history')
  .get(
    auth(USER_ROLES.USER, USER_ROLES.ADMIN, USER_ROLES.SUPER_ADMIN),
    SubscriptionController.getSubscriptionHistory
  );

router
  .route('/details/:id')
  .get(
    auth(USER_ROLES.USER, USER_ROLES.ADMIN, USER_ROLES.SUPER_ADMIN),
    SubscriptionController.getSubscriptionDetailsById
  );

router
  .route('/subscribed-users')
  .get(
    auth(USER_ROLES.ADMIN, USER_ROLES.SUPER_ADMIN),
    SubscriptionController.getSubscribersUsers
  );

export const SubscriptionRoutes = router;
