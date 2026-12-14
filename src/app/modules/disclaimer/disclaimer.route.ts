import express from 'express';
import auth from '../../middlewares/auth';
import { USER_ROLES } from '../../../enums/user';
import { DisclaimerController } from './disclaimer.controller';
import validateRequest from '../../middlewares/validateRequest';
import { DisclaimerValidation } from './disclaimer.validation';

const router = express.Router();

router.route("/")
    .post(auth(USER_ROLES.ADMIN, USER_ROLES.SUPER_ADMIN),validateRequest(DisclaimerValidation.createDisclaimerZodSchema), DisclaimerController.createDisclaimer)
    .get(validateRequest(DisclaimerValidation.getDisclaimerZodSchema), DisclaimerController.getDisclaimer)

// convenience aliases: GET /disclaimer/terms, /privacy, /community-guideline, /help
router.get("/:type(disclaimer|terms|privacy|community-guideline|help)", (req, res, next) => {
    req.query.type = req.params.type;
    return DisclaimerController.getDisclaimer(req, res, next);
})

export const DisclaimerRoutes = router;