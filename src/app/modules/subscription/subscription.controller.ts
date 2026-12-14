import { Request, Response } from 'express';
import { StatusCodes } from 'http-status-codes';
import catchAsync from '../../../shared/catchAsync';
import sendResponse from '../../../shared/sendResponse';
import { SubscriptionService } from './subscription.service';

const stripeSubscription = catchAsync(async (req: Request, res: Response) => {
  const url = await SubscriptionService.subscribeByStripe(
    req.body.planId,
    req.user
  );
  sendResponse(res, {
    success: true,
    statusCode: StatusCodes.OK,
    message: 'Checkout session created successfully',
    data: url,
  });
});

const demoSubscription = catchAsync(async (req: Request, res: Response) => {
  const subscription = await SubscriptionService.demoSubscriptionForTest(
    req.body.planId,
    req.user
  );
  sendResponse(res, {
    success: true,
    statusCode: StatusCodes.OK,
    message: 'Demo subscription created successfully',
    data: subscription,
  });
});

const getSubscription = catchAsync(async (req: Request, res: Response) => {
  const result = await SubscriptionService.getActiveSubscription(req.user);
  sendResponse(res, {
    success: true,
    statusCode: StatusCodes.OK,
    message: 'Subscription retrieved successfully',
    data: result,
  });
});

const getSubscriptionHistory = catchAsync(async (req: Request, res: Response) => {
  const result = await SubscriptionService.getSubscriptionByUser(
    req.user,
    req.query
  );
  sendResponse(res, {
    success: true,
    statusCode: StatusCodes.OK,
    message: 'Subscription history retrieved successfully',
    data: result.data,
    pagination: result.pagination,
  });
});

const getSubscriptionDetailsById = catchAsync(
  async (req: Request, res: Response) => {
    const result = await SubscriptionService.getSubscriptionDetailsById(
      req.params.id,
      req.user
    );
    sendResponse(res, {
      success: true,
      statusCode: StatusCodes.OK,
      message: 'Subscription details retrieved successfully',
      data: result,
    });
  }
);

const getSubscribersUsers = catchAsync(async (req: Request, res: Response) => {
  const result = await SubscriptionService.subscriptionUsers(req.query);
  sendResponse(res, {
    success: true,
    statusCode: StatusCodes.OK,
    message: 'Subscribed users retrieved successfully',
    data: result.data,
    pagination: result.pagination,
  });
});

const renewSubscription = catchAsync(async (req: Request, res: Response) => {
  const url = await SubscriptionService.renewSubscription(req.user);
  sendResponse(res, {
    success: true,
    statusCode: StatusCodes.OK,
    message: 'Renew checkout session created successfully',
    data: url,
  });
});

export const SubscriptionController = {
  stripeSubscription,
  demoSubscription,
  getSubscription,
  getSubscriptionHistory,
  getSubscriptionDetailsById,
  getSubscribersUsers,
  renewSubscription,
};
