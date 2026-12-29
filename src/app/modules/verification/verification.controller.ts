import { Request, Response } from 'express';
import { StatusCodes } from 'http-status-codes';
import catchAsync from '../../../shared/catchAsync';
import sendResponse from '../../../shared/sendResponse';
import { VerificationService } from './verification.service';

const createSession = catchAsync(async (req: Request, res: Response) => {
  const result = await VerificationService.createSession(req.user, {
    returnUrl: req.body?.returnUrl,
    fallbackUrl: `${req.protocol}://${req.get('host')}/api/v1/verification/complete`,
  });
  sendResponse(res, {
    success: true,
    statusCode: StatusCodes.OK,
    message: 'Verification session created. Open the url to continue.',
    data: result,
  });
});

const getStatus = catchAsync(async (req: Request, res: Response) => {
  const result = await VerificationService.getStatus(req.user);
  sendResponse(res, {
    success: true,
    statusCode: StatusCodes.OK,
    message: 'Verification status retrieved successfully',
    data: result,
  });
});

const requestManualReview = catchAsync(async (req: Request, res: Response) => {
  const result = await VerificationService.requestManualReview(req.user);
  sendResponse(res, {
    success: true,
    statusCode: StatusCodes.OK,
    message: 'Manual review requested. Our team will be in touch.',
    data: result,
  });
});

const adminSetDecision = catchAsync(async (req: Request, res: Response) => {
  const result = await VerificationService.adminSetDecision(req.params.id, req.body.status);
  sendResponse(res, {
    success: true,
    statusCode: StatusCodes.OK,
    message:
      req.body.status === 'approved'
        ? 'User identity marked as verified'
        : 'User identity verification declined',
    data: result,
  });
});

export const VerificationController = {
  createSession,
  getStatus,
  requestManualReview,
  adminSetDecision,
};
