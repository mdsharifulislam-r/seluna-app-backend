import express from 'express';
import { USER_ROLES } from '../../../enums/user';
import auth from '../../middlewares/auth';
import validateRequest from '../../middlewares/validateRequest';
import { PlaceController } from './place.controller';
import { PlaceValidations } from './place.validation';

const router = express.Router();

router.get(
  '/filters',
  auth(USER_ROLES.USER),
  PlaceController.getPlaceFilters
);

router.get(
  '/photo',
  validateRequest(PlaceValidations.getPlacePhotoZodSchema),
  PlaceController.getPlacePhoto
);

router.get(
  '/',
  auth(USER_ROLES.USER),
  validateRequest(PlaceValidations.listPlacesZodSchema),
  PlaceController.getPlaces
);

router.get(
  '/:id',
  auth(USER_ROLES.USER),
  validateRequest(PlaceValidations.getPlaceDetailsZodSchema),
  PlaceController.getPlaceById
);

export const PlaceRoutes = router;
