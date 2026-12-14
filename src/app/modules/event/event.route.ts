import express from 'express';
import { EventController } from './event.controller';
import validateRequest from '../../middlewares/validateRequest';
import { EventValidations } from './event.validation';
import auth from '../../middlewares/auth';
import { USER_ROLES } from '../../../enums/user';
import fileUploadHandler from '../../middlewares/fileUploadHandler';

const router = express.Router();

router.route("/")
    .post(auth(USER_ROLES.USER), fileUploadHandler(), validateRequest(EventValidations.createEventsZodSchema, { assignBody: true }), EventController.createEvent)
    .get(auth(USER_ROLES.USER), EventController.getAllEvents)

router.route("/join/:id")
    .post(auth(USER_ROLES.USER), EventController.joinEvent)

router.route("/leave/:id")
    .post(auth(USER_ROLES.USER), EventController.leaveEvent)

router
    .get("/discover", auth(USER_ROLES.USER), EventController.discoverEvents)

router.route("/going")
    .get(auth(USER_ROLES.USER), EventController.getGoingEvents)


router.route("/join-members/:id")
    .get(auth(USER_ROLES.USER), EventController.joinMembersOfEvents)

router.route("/:id")
    .get(auth(USER_ROLES.USER), EventController.getEventById)
    .patch(auth(USER_ROLES.USER), fileUploadHandler(), validateRequest(EventValidations.updateEventsZodSchema, { assignBody: true }), EventController.updateEvent)
    .delete(auth(USER_ROLES.USER), EventController.deleteEvent)

export const EventRoutes = router;