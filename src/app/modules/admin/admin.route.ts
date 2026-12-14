import express from 'express';
import { USER_ROLES } from '../../../enums/user';
import auth from '../../middlewares/auth';
import fileUploadHandler from '../../middlewares/fileUploadHandler';
import validateRequest from '../../middlewares/validateRequest';
import { AdminController } from './admin.controller';
import { AdminValidations as V } from './admin.validation';
import { VerificationController } from '../verification/verification.controller';
import { VerificationValidation } from '../verification/verification.validation';

const router = express.Router();

const admin = auth(USER_ROLES.ADMIN, USER_ROLES.SUPER_ADMIN);
const superAdmin = auth(USER_ROLES.SUPER_ADMIN);

// Dashboard
router.get('/overview', admin, AdminController.getOverview);
router.get('/statistics', admin, validateRequest(V.statisticsQueryZodSchema), AdminController.getStatistics);

// Users
router.get('/users', admin, AdminController.getUsers);
router.get('/users/:id', admin, validateRequest(V.idParamZodSchema), AdminController.getUserDetails);
router.patch('/users/:id/status', admin, validateRequest(V.updateUserStatusZodSchema), AdminController.updateUserStatus);
// identity verification manual review: { status: 'approved' | 'declined' }
router.patch(
  '/users/:id/identity-verification',
  admin,
  validateRequest(VerificationValidation.adminDecisionZodSchema),
  VerificationController.adminSetDecision
);

// Trips
router.get('/trips', admin, AdminController.getTrips);
router
  .route('/trips/:id')
  .get(admin, validateRequest(V.idParamZodSchema), AdminController.getTripDetails)
  .delete(admin, validateRequest(V.deleteWithReasonZodSchema), AdminController.deleteTrip);

// Events
router.get('/events', admin, AdminController.getEvents);
router.get('/events/:id/members', admin, validateRequest(V.idParamZodSchema), AdminController.getEventMembers);
router
  .route('/events/:id')
  .get(admin, validateRequest(V.idParamZodSchema), AdminController.getEventDetails)
  .delete(admin, validateRequest(V.deleteWithReasonZodSchema), AdminController.deleteEvent);

// Subscriptions / payments
router.get('/subscriptions', admin, AdminController.getSubscriptions);
router.patch('/subscriptions/:id/cancel', admin, validateRequest(V.cancelSubscriptionZodSchema), AdminController.cancelSubscription);
router.patch('/subscriptions/:id/change-plan', admin, validateRequest(V.changeSubscriptionPlanZodSchema), AdminController.changeSubscriptionPlan);

// Notifications (push to users)
router
  .route('/notifications')
  .post(admin, validateRequest(V.sendNotificationZodSchema), AdminController.sendNotification)
  .get(admin, AdminController.getBroadcasts);
router.delete('/notifications/:id', admin, validateRequest(V.idParamZodSchema), AdminController.deleteBroadcast);

// Own account
router
  .route('/profile')
  .get(admin, AdminController.getProfile)
  .patch(admin, fileUploadHandler(), AdminController.updateProfile);
router.post('/change-password', admin, validateRequest(V.changePasswordZodSchema), AdminController.changePassword);

// Admin management (super admin only)
router
  .route('/admins')
  .get(superAdmin, AdminController.getAdmins)
  .post(superAdmin, validateRequest(V.createAdminZodSchema), AdminController.createAdmin);
router.delete('/admins/:id', superAdmin, validateRequest(V.idParamZodSchema), AdminController.deleteAdmin);

export const AdminRoutes = router;
