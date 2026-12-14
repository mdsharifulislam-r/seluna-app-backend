import { Request, Response } from 'express';
import { StatusCodes } from 'http-status-codes';
import catchAsync from '../../../shared/catchAsync';
import sendResponse from '../../../shared/sendResponse';
import { PlaceServices } from './place.service';
import { IPlaceListQuery } from './place.interface';

const getPlaces = catchAsync(async (req: Request, res: Response) => {
  const result = await PlaceServices.getPlaces(
    req.query as unknown as IPlaceListQuery,
    req.user?.id
  );

  sendResponse(res, {
    success: true,
    statusCode: StatusCodes.OK,
    message: 'Places fetched successfully',
    data: {
      places: result.places,
      nextPageToken: result.nextPageToken,
    },
    pagination: result.pagination,
  });
});

const getPlaceById = catchAsync(async (req: Request, res: Response) => {
  const place = await PlaceServices.getPlaceById(
    req.params.id,
    {
      lat: req.query.lat ? Number(req.query.lat) : undefined,
      lng: req.query.lng ? Number(req.query.lng) : undefined,
    },
    req.user?.id
  );

  sendResponse(res, {
    success: true,
    statusCode: StatusCodes.OK,
    message: 'Place details fetched successfully',
    data: place,
  });
});

const getPlacePhoto = catchAsync(async (req: Request, res: Response) => {
  const photoUri = await PlaceServices.getPlacePhoto(
    req.query.name as string,
    req.query.maxWidthPx ? Number(req.query.maxWidthPx) : undefined,
    req.query.maxHeightPx ? Number(req.query.maxHeightPx) : undefined
  );
  return res.redirect(photoUri);
});

const getPlaceFilters = catchAsync(async (req: Request, res: Response) => {
  sendResponse(res, {
    success: true,
    statusCode: StatusCodes.OK,
    message: 'Place filters fetched successfully',
    data: PlaceServices.getPlaceFilters(),
  });
});

export const PlaceController = {
  getPlaces,
  getPlaceById,
  getPlacePhoto,
  getPlaceFilters,
};
