import { Request, Response } from 'express';
import { StatusCodes } from 'http-status-codes';
import catchAsync from '../../../shared/catchAsync';
import { getSingleFilePath } from '../../../shared/getFilePath';
import sendResponse from '../../../shared/sendResponse';
import { AdminServices } from './admin.service';
import { AdminValidations } from './admin.validation';

const ok = (res: Response, message: string, data: unknown, pagination?: any) =>
  sendResponse(res, {
    success: true,
    statusCode: StatusCodes.OK,
    message,
    data,
    pagination,
  });

const reasonOf = (req: Request) =>
  (req.body?.reason as string | undefined) ||
  (req.query?.reason as string | undefined);

// Dashboard
const getOverview = catchAsync(async (_req, res) => {
  ok(res, 'Overview retrieved successfully', await AdminServices.getOverviewFromDB());
});

const getStatistics = catchAsync(async (req, res) => {
  ok(res, 'Statistics retrieved successfully', await AdminServices.getStatisticsFromDB(req.query));
});

// Users
const getUsers = catchAsync(async (req, res) => {
  const result = await AdminServices.getUsersFromDB(req.query);
  ok(res, 'Users retrieved successfully', result.data, result.pagination);
});

const getUserDetails = catchAsync(async (req, res) => {
  ok(res, 'User retrieved successfully', await AdminServices.getUserDetailsFromDB(req.params.id));
});

const updateUserStatus = catchAsync(async (req, res) => {
  const result = await AdminServices.updateUserStatusToDB(
    req.params.id,
    req.body.status,
    req.body.reason
  );
  ok(
    res,
    req.body.status === 'suspended'
      ? 'User suspended successfully'
      : 'User activated successfully',
    result
  );
});

// Trips
const getTrips = catchAsync(async (req, res) => {
  const result = await AdminServices.getTripsFromDB(req.query);
  ok(res, 'Trips retrieved successfully', result.data, result.pagination);
});

const getTripDetails = catchAsync(async (req, res) => {
  ok(res, 'Trip retrieved successfully', await AdminServices.getTripDetailsFromDB(req.params.id));
});

const deleteTrip = catchAsync(async (req, res) => {
  ok(res, 'Trip deleted successfully', await AdminServices.deleteTripFromDB(req.params.id, reasonOf(req)));
});

// Events
const getEvents = catchAsync(async (req, res) => {
  const result = await AdminServices.getEventsFromDB(req.query);
  ok(res, 'Events retrieved successfully', result.data, result.pagination);
});

const getEventDetails = catchAsync(async (req, res) => {
  ok(res, 'Event retrieved successfully', await AdminServices.getEventDetailsFromDB(req.params.id));
});

const getEventMembers = catchAsync(async (req, res) => {
  const result = await AdminServices.getEventMembersFromDB(req.params.id, req.query);
  ok(res, 'Event members retrieved successfully', result.data, result.pagination);
});

const deleteEvent = catchAsync(async (req, res) => {
  ok(res, 'Event deleted successfully', await AdminServices.deleteEventFromDB(req.params.id, reasonOf(req)));
});

// Subscriptions / payments
const getSubscriptions = catchAsync(async (req, res) => {
  const result = await AdminServices.getSubscriptionsFromDB(req.query);
  ok(res, 'Subscriptions retrieved successfully', result.data, result.pagination);
});

const cancelSubscription = catchAsync(async (req, res) => {
  const result = await AdminServices.cancelSubscriptionToDB(
    req.params.id,
    req.body?.mode,
    req.body?.reason
  );
  ok(res, 'Subscription cancelled successfully', result);
});

const changeSubscriptionPlan = catchAsync(async (req, res) => {
  const result = await AdminServices.changeSubscriptionPlanToDB(req.params.id, req.body.planId);
  ok(res, 'Subscription plan changed successfully', result);
});

// Notifications
const sendNotification = catchAsync(async (req, res) => {
  const result = await AdminServices.sendNotificationToDB(req.user, req.body);
  sendResponse(res, {
    success: true,
    statusCode: StatusCodes.CREATED,
    message: `Notification sent to ${result.recipients_count} user(s)`,
    data: result,
  });
});

const getBroadcasts = catchAsync(async (req, res) => {
  const result = await AdminServices.getBroadcastsFromDB(req.query);
  ok(res, 'Sent notifications retrieved successfully', result.data, result.pagination);
});

const deleteBroadcast = catchAsync(async (req, res) => {
  ok(res, 'Notification deleted successfully', await AdminServices.deleteBroadcastFromDB(req.params.id));
});

// Admin account
const getProfile = catchAsync(async (req, res) => {
  ok(res, 'Profile retrieved successfully', await AdminServices.getAdminProfileFromDB(req.user));
});

const updateProfile = catchAsync(async (req, res) => {
  const raw = req.body?.data ? JSON.parse(req.body.data) : req.body;
  const body = AdminValidations.updateAdminProfileZodSchema.parse(raw ?? {});
  const image = getSingleFilePath(req.files, 'image');
  const result = await AdminServices.updateAdminProfileToDB(req.user, { ...body, image });
  ok(res, 'Profile updated successfully', result);
});

const changePassword = catchAsync(async (req, res) => {
  await AdminServices.changeAdminPasswordToDB(req.user, req.body);
  ok(res, 'Password changed successfully', null);
});

const getAdmins = catchAsync(async (req, res) => {
  const result = await AdminServices.getAdminsFromDB(req.query);
  ok(res, 'Admins retrieved successfully', result.data, result.pagination);
});

const createAdmin = catchAsync(async (req, res) => {
  const result = await AdminServices.createAdminToDB(req.body);
  sendResponse(res, {
    success: true,
    statusCode: StatusCodes.CREATED,
    message: 'Admin created successfully',
    data: result,
  });
});

const deleteAdmin = catchAsync(async (req, res) => {
  ok(res, 'Admin deleted successfully', await AdminServices.deleteAdminFromDB(req.user, req.params.id));
});

export const AdminController = {
  getOverview,
  getStatistics,
  getUsers,
  getUserDetails,
  updateUserStatus,
  getTrips,
  getTripDetails,
  deleteTrip,
  getEvents,
  getEventDetails,
  getEventMembers,
  deleteEvent,
  getSubscriptions,
  cancelSubscription,
  changeSubscriptionPlan,
  sendNotification,
  getBroadcasts,
  deleteBroadcast,
  getProfile,
  updateProfile,
  changePassword,
  getAdmins,
  createAdmin,
  deleteAdmin,
};
