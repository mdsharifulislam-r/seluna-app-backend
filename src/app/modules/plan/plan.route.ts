import express from 'express';
import { USER_ROLES } from '../../../enums/user';
import auth from '../../middlewares/auth';
import tempAuth from '../../middlewares/tempAuth';
import validateRequest from '../../middlewares/validateRequest';
import { PlanController } from './plan.controller';
import { PlanValidations } from './plan.validation';

const router = express.Router();

router
  .route('/')
  .post(
    auth(USER_ROLES.ADMIN, USER_ROLES.SUPER_ADMIN),
    validateRequest(PlanValidations.createPlanZodSchema),
    PlanController.createPlan
  )
  .get(tempAuth(), PlanController.getAllPlans);

router
  .route('/:id')
  .patch(
    auth(USER_ROLES.ADMIN, USER_ROLES.SUPER_ADMIN),
    validateRequest(PlanValidations.updatePlanZodSchema),
    PlanController.updatePlan
  )
  .delete(
    auth(USER_ROLES.ADMIN, USER_ROLES.SUPER_ADMIN),
    PlanController.deletePlan
  );

export const PlanRoutes = router;
