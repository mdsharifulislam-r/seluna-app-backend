import { Request, Response, NextFunction } from 'express';
import { TripServices } from './trip.service';
import sendResponse from '../../../shared/sendResponse';
import { StatusCodes } from 'http-status-codes';
import catchAsync from '../../../shared/catchAsync';
import { getSingleFilePath } from '../../../shared/getFilePath';

const createTrip = catchAsync(async (req: Request, res: Response, next: NextFunction) => {
    const { ...tripData } = req.body;
    const user = req.user
    const image = getSingleFilePath(req.files, 'image')
    if (image) {
        tripData.cover_image = image;
    }
    tripData.user = user?.id;
    const result = await TripServices.createTripToDB(tripData);
    sendResponse(res, {
        statusCode: StatusCodes.CREATED,
        success: true,
        message: 'Trip created successfully',
        data: result,
    });
});

const updateTrip = catchAsync(async (req: Request, res: Response, next: NextFunction) => {
    const { id } = req.params;
    const { ...tripData } = req.body;
    const image = getSingleFilePath(req.files, 'image')
    if (image) {
        tripData.cover_image = image;
    }
    const result = await TripServices.updateTripToDB(id, req.user?.id, tripData);
    sendResponse(res, {
        statusCode: StatusCodes.OK,
        success: true,
        message: 'Trip updated successfully',
        data: result,
    });
});

const deleteTrip = catchAsync(async (req: Request, res: Response, next: NextFunction) => {
    const { id } = req.params;
    const result = await TripServices.deleteTripFromDB(id, req.user?.id);
    sendResponse(res, {
        statusCode: StatusCodes.OK,
        success: true,
        message: 'Trip deleted successfully',
        data: result,
    });
});

const getAllTripsOfUser = catchAsync(async (req: Request, res: Response, next: NextFunction) => {
    const { ...query } = req.query;
    const user = req.user;
    const result = await TripServices.getAllTripsOFUserFromDB(user?.id, query);
    sendResponse(res, {
        statusCode: StatusCodes.OK,
        success: true,
        message: 'Trips fetched successfully',
        data: result.tripes,
        pagination: result.pagination,
    });
});

const getTripById = catchAsync(async (req: Request, res: Response, next: NextFunction) => {
    const { id } = req.params;
    const result = await TripServices.getTripByIdFromDB(id, (req.user as any)?.id);
    sendResponse(res, {
        statusCode: StatusCodes.OK,
        success: true,
        message: 'Trip fetched successfully',
        data: result,
    });
});


const discoverTrips = catchAsync(async (req: Request, res: Response, next: NextFunction) => {
    const { ...query } = req.query;
    const user = req.user;
    const result = await TripServices.discoverTripsFromDB(user?.id, query);
    sendResponse(res, {
        statusCode: StatusCodes.OK,
        success: true,
        message: 'Trips fetched successfully',
        data: result.trips,
        pagination: result.pagination,
    });
});

export const TripController = {
    createTrip,
    updateTrip,
    deleteTrip,
    getAllTripsOfUser,
    getTripById,
    discoverTrips,
};
