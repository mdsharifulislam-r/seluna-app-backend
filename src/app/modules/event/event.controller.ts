import { Request, Response, NextFunction } from 'express';
import { EventServices } from './event.service';
import catchAsync from '../../../shared/catchAsync';
import sendResponse from '../../../shared/sendResponse';
import { StatusCodes } from 'http-status-codes';
import { getSingleFilePath } from '../../../shared/getFilePath';

const createEvent = catchAsync(
  async (req: Request, res: Response, next: NextFunction) => {
    const { ...eventData } = req.body;
    const coverImage = getSingleFilePath(req.files, 'image');
    if (coverImage) {
      eventData.cover_image = coverImage;
    }
    eventData.author = req.user?.id;
    const event = await EventServices.createEvent(eventData);
    sendResponse(res, {
      success: true,
      message: 'Event created successfully',
      data: event,
      statusCode: StatusCodes.CREATED,
    });
  },
);

const getAllEvents = catchAsync(
  async (req: Request, res: Response, next: NextFunction) => {
    const events = await EventServices.getAllEvents(req.user?.id, req.query);
    sendResponse(res, {
      success: true,
      message: 'Events fetched successfully',
      data: events.events,
      pagination: events.pagination,
      statusCode: StatusCodes.OK,
    });
  },
);

const getEventById = catchAsync(
  async (req: Request, res: Response, next: NextFunction) => {
    const event = await EventServices.getEventById(req.params.id, req.user?.id);
    sendResponse(res, {
      success: true,
      message: 'Event fetched successfully',
      data: event,
      statusCode: StatusCodes.OK,
    });
  },
);

const updateEvent = catchAsync(
  async (req: Request, res: Response, next: NextFunction) => {
    const coverImage = getSingleFilePath(req.files, 'image');
    if (coverImage) {
      req.body.cover_image = coverImage;
    }
    const event = await EventServices.updateEvent(req.params.id, req.body, req.user?.id);
    sendResponse(res, {
      success: true,
      message: 'Event updated successfully',
      data: event,
      statusCode: StatusCodes.OK,
    });
  },
);
const deleteEvent = catchAsync(
  async (req: Request, res: Response, next: NextFunction) => {
    const event = await EventServices.deleteEvent(req.params.id, req.user?.id);
    sendResponse(res, {
      success: true,
      message: 'Event deleted successfully',
      data: event,
      statusCode: StatusCodes.OK,
    });
  },
);
const joinEvent = catchAsync(
  async (req: Request, res: Response, next: NextFunction) => {
    const joinEvent = await EventServices.joinEvent(req.params.id, req.user?.id);
    sendResponse(res, {
      success: true,
      message: 'Event joined successfully',
      data: joinEvent,
      statusCode: StatusCodes.OK,
    });
  },
);
const leaveEvent = catchAsync(
  async (req: Request, res: Response, next: NextFunction) => {
    const result = await EventServices.leaveEvent(req.params.id, req.user?.id);
    sendResponse(res, {
      success: true,
      message: 'Event left successfully',
      data: result,
      statusCode: StatusCodes.OK,
    });
  },
);
const joinMembersOfEvents = catchAsync(
  async (req: Request, res: Response, next: NextFunction) => {
    const joinEvent = await EventServices.joinMembersOfEvents(req.params.id, req.query);
    sendResponse(res, {
      success: true,
      message: 'Event joined successfully',
      data: joinEvent.join_members,
      pagination: joinEvent.pagination,
      statusCode: StatusCodes.OK,
    });
  },
);

const discoverEvents = catchAsync(
  async (req: Request, res: Response, next: NextFunction) => {
    console.log(req.params.id)
    const events = await EventServices.discoverEvents(req.user?.id, req.query);
    sendResponse(res, {
      success: true,
      message: 'Events fetched successfully',
      data: events.events,
      pagination: events.pagination,
      statusCode: StatusCodes.OK,
    });
  },
);

const getGoingEvents = catchAsync(
  async (req: Request, res: Response, next: NextFunction) => {
    const events = await EventServices.getGoingEvents(req.user?.id, req.query);
    sendResponse(res, {
      success: true,
      message: 'Events fetched successfully',
      data: events.events,
      pagination: events.pagination,
      statusCode: StatusCodes.OK,
    });
  },
);

export const EventController = {
  leaveEvent,
  createEvent,
  getAllEvents,
  getEventById,
  updateEvent,
  deleteEvent,
  joinEvent,
  joinMembersOfEvents,
  discoverEvents,
  getGoingEvents,
};
