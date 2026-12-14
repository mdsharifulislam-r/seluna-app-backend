import express from 'express';
import { TripController } from './trip.controller';
import validateRequest from '../../middlewares/validateRequest';
import { TripValidations } from './trip.validation';
import auth from '../../middlewares/auth';
import { USER_ROLES } from '../../../enums/user';
import fileUploadHandler from '../../middlewares/fileUploadHandler';

const router = express.Router();

router.route("/")
    .post(auth(USER_ROLES.USER), fileUploadHandler(), validateRequest(TripValidations.createTripZodSchema, { assignBody: true }), TripController.createTrip)
    .get(auth(USER_ROLES.USER), TripController.getAllTripsOfUser)

router.route("/discover")
    .get(auth(USER_ROLES.USER), TripController.discoverTrips)


router.route("/:id")
    .get(auth(USER_ROLES.USER), TripController.getTripById)
    .put(auth(USER_ROLES.USER), fileUploadHandler(), validateRequest(TripValidations.updateTripZodSchema, { assignBody: true }), TripController.updateTrip)
    .patch(auth(USER_ROLES.USER), fileUploadHandler(), validateRequest(TripValidations.updateTripZodSchema, { assignBody: true }), TripController.updateTrip)
    .delete(auth(USER_ROLES.USER), TripController.deleteTrip)

export const TripRoutes = router;
