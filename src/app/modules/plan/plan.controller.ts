import { Request, Response } from 'express';
import { StatusCodes } from 'http-status-codes';
import catchAsync from '../../../shared/catchAsync';
import sendResponse from '../../../shared/sendResponse';
import { PlanServices } from './plan.service';

const createPlan = catchAsync(async (req: Request, res: Response) => {
  const result = await PlanServices.createPlanToDB(req.body);
  sendResponse(res, {
    success: true,
    statusCode: StatusCodes.CREATED,
    message: 'Plan created successfully',
    data: result,
  });
});

const getAllPlans = catchAsync(async (req: Request, res: Response) => {
  const result = await PlanServices.getAllPlansFromDB(req.user);
  sendResponse(res, {
    success: true,
    statusCode: StatusCodes.OK,
    message: 'Plans retrieved successfully',
    data: result,
  });
});

const updatePlan = catchAsync(async (req: Request, res: Response) => {
  const result = await PlanServices.updatePlanToDB(req.params.id, req.body);
  sendResponse(res, {
    success: true,
    statusCode: StatusCodes.OK,
    message: 'Plan updated successfully',
    data: result,
  });
});

const deletePlan = catchAsync(async (req: Request, res: Response) => {
  const result = await PlanServices.deletePlanFromDB(req.params.id);
  sendResponse(res, {
    success: true,
    statusCode: StatusCodes.OK,
    message: 'Plan deleted successfully',
    data: result,
  });
});

export const PlanController = {
  createPlan,
  getAllPlans,
  updatePlan,
  deletePlan,
};
