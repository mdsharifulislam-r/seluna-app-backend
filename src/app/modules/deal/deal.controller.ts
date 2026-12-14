import { Request, Response } from 'express';
import { StatusCodes } from 'http-status-codes';
import catchAsync from '../../../shared/catchAsync';
import { getSingleFilePath } from '../../../shared/getFilePath';
import sendResponse from '../../../shared/sendResponse';
import { DealServices } from './deal.service';

const createDeal = catchAsync(async (req: Request, res: Response) => {
  const payload = { ...req.body };
  const image = getSingleFilePath(req.files, 'image');
  if (image) {
    payload.image = image;
  }
  const deal = await DealServices.createDealToDB(payload);
  sendResponse(res, {
    success: true,
    statusCode: StatusCodes.CREATED,
    message: 'Deal created successfully',
    data: deal,
  });
});

const updateDeal = catchAsync(async (req: Request, res: Response) => {
  const payload = { ...req.body };
  const image = getSingleFilePath(req.files, 'image');
  if (image) {
    payload.image = image;
  }
  const deal = await DealServices.updateDealToDB(req.params.id, payload);
  sendResponse(res, {
    success: true,
    statusCode: StatusCodes.OK,
    message: 'Deal updated successfully',
    data: deal,
  });
});

const deleteDeal = catchAsync(async (req: Request, res: Response) => {
  const deal = await DealServices.deleteDealFromDB(req.params.id);
  sendResponse(res, {
    success: true,
    statusCode: StatusCodes.OK,
    message: 'Deal deleted successfully',
    data: deal,
  });
});

const getAllDeals = catchAsync(async (req: Request, res: Response) => {
  const result = await DealServices.getAllDealsFromDB(req.query);
  sendResponse(res, {
    success: true,
    statusCode: StatusCodes.OK,
    message: 'Deals fetched successfully',
    data: result.deals,
    pagination: result.pagination,
  });
});

const getDealById = catchAsync(async (req: Request, res: Response) => {
  const deal = await DealServices.getDealByIdFromDB(req.params.id);
  sendResponse(res, {
    success: true,
    statusCode: StatusCodes.OK,
    message: 'Deal fetched successfully',
    data: deal,
  });
});

export const DealController = {
  createDeal,
  updateDeal,
  deleteDeal,
  getAllDeals,
  getDealById,
};
