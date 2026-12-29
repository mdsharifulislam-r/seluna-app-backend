import express, { NextFunction, Request, Response } from 'express';
import { USER_ROLES } from '../../../enums/user';
import auth from '../../middlewares/auth';
import fileUploadHandler from '../../middlewares/fileUploadHandler';
import validateRequest from '../../middlewares/validateRequest';
import { UserController } from './user.controller';
import { UserValidation } from './user.validation';
import ApiError from '../../../errors/ApiError';
import { StatusCodes } from 'http-status-codes';
const router = express.Router();

router
  .route('/profile')
  .get(auth(USER_ROLES.ADMIN, USER_ROLES.USER), UserController.getUserProfile)
  .patch(
    auth(USER_ROLES.SUPER_ADMIN, USER_ROLES.ADMIN, USER_ROLES.USER),
    fileUploadHandler([
      {
        name: 'image',
        maxCount: 1,
      },
      {
        name: 'gallery',
        maxCount: 6,
      },
    ]),
    (req: Request, res: Response, next: NextFunction) => {
      try {
        // multipart: fields are sent as a JSON string in `data`;
        // application/json: fields are the body itself
        let raw: unknown = req.body;
        if (typeof req.body?.data === 'string') {
          try {
            raw = JSON.parse(req.body.data);
          } catch {
            throw new ApiError(StatusCodes.BAD_REQUEST, 'Field "data" must be valid JSON', 'INVALID_JSON');
          }
        }
        req.body = UserValidation.updateUserZodSchema.parse(raw ?? {});
      } catch (error) {
        return next(error);
      }
      return UserController.updateProfile(req, res, next);
    }
  )
  .delete(auth(USER_ROLES.USER), UserController.deleteAccount);

// remove one photo from your own gallery: { "image": "/gallery/a.jpg" }
router.delete(
  '/profile/gallery',
  auth(USER_ROLES.USER),
  validateRequest(UserValidation.deleteGalleryPhotoZodSchema, { assignBody: true }),
  UserController.deleteGalleryPhoto
);

router
  .route('/')
  .post(
    validateRequest(UserValidation.createUserZodSchema, { assignBody: true }),
    UserController.createUser
  )
  .delete(auth(USER_ROLES.USER), UserController.deleteAccount);

router
  .route('/notification-settings')
  .get(
    auth(USER_ROLES.USER, USER_ROLES.ADMIN, USER_ROLES.SUPER_ADMIN),
    UserController.getNotificationSettings
  )
  .patch(
    auth(USER_ROLES.USER, USER_ROLES.ADMIN, USER_ROLES.SUPER_ADMIN),
    validateRequest(UserValidation.updateNotificationSettingsZodSchema),
    UserController.updateNotificationSettings
  );

router.get('/friends', auth(USER_ROLES.USER), UserController.getFriends);

router.get(
  '/blocked-members',
  auth(USER_ROLES.USER),
  UserController.getBlockedMembers
);

router.post(
  '/block/:id',
  auth(USER_ROLES.USER),
  validateRequest(UserValidation.objectIdParamZodSchema),
  UserController.toggleBlockUser
);
// needs the user's own access token (returned by POST /auth/verify-email
// and POST /auth/login); :id must be the same user
const completeOnboardingHandlers = [
  auth(USER_ROLES.USER),
  fileUploadHandler([{
    name: 'gallery',
    maxCount: 6,
  }]),
  validateRequest(UserValidation.completeOnboardingZodSchema, { assignBody: true }),
  UserController.completeOnboarding,
];
// POST is what the app uses; PATCH is a REST-style alias
router
  .route('/complete-onboarding/:id')
  .post(...completeOnboardingHandlers)
  .patch(...completeOnboardingHandlers);

router
  .route('/recommended-places')
  .get(
    auth(USER_ROLES.USER),
    validateRequest(UserValidation.homeFeedQueryZodSchema),
    UserController.getRecommendedPlaces
  );

router
  .route('/trending-destinations')
  .get(
    auth(USER_ROLES.USER),
    validateRequest(UserValidation.homeFeedQueryZodSchema),
    UserController.getTrendingDestinations
  );

router
  .route('/popular-events')
  .get(
    auth(USER_ROLES.USER),
    validateRequest(UserValidation.homeFeedQueryZodSchema),
    UserController.getPopularEvents
  );

router
  .route('/recent-travelers')
  .get(
    auth(USER_ROLES.USER),
    validateRequest(UserValidation.homeFeedQueryZodSchema),
    UserController.getRecentTravelers
  );

router
  .route('/match-users')
  .get(auth(USER_ROLES.USER), validateRequest(UserValidation.matchUserQueryZodValidation), UserController.getMatchUsers);

router
  .route('/details/:id')
  .get(auth(USER_ROLES.USER), UserController.getSingleUserDetails);

router
  .route('/match-action/:id')
  .post(auth(USER_ROLES.USER), validateRequest(UserValidation.createMatchActionZodSchema), UserController.createMatchAction);

router
  .route('/connection-requests')
  .get(auth(USER_ROLES.USER), UserController.getAllConnectionRequests);

router
  .route('/connection-requests/:id')
  .patch(auth(USER_ROLES.USER), validateRequest(UserValidation.acceptOrRejectConnectionRequestsZodSchema), UserController.acceptOrRejectConnectionRequests);

export const UserRoutes = router;
