import { StatusCodes } from 'http-status-codes';
import ApiError from '../../../errors/ApiError';
import { sendNotifications } from '../../../helpers/notificationHelper';
import QueryBuilder from '../../builder/QueryBuilder';
import { ITrip, TripModel } from './trip.interface';
import { Trip } from './trip.model';
import { Types } from 'mongoose';
import { googleMapHelper } from '../../../helpers/googleMapHelper';
import unlinkFile from '../../../shared/unlinkFile';

const createTripToDB = async (payload: Partial<ITrip>) => {
  const trip = await (await Trip.create(payload)).populate('user', 'name email');
  await Promise.all([
    sendNotifications({
      title: 'Trip created',
      message: 'Trip created successfully',
      receiver: [trip.user._id as any],
      isRead: false,
      filePath: "trip",
      referenceId: trip._id,
    }),
    sendNotifications({
      title: 'Trip created',
      message: `New trip created by ${(trip.user as any).name}`,
      receiver: [],
      isRead: false,
      filePath: "trip",
      referenceId: trip._id,
    }),
  ]);
  return trip;
};

const getOwnedTripOrThrow = async (id: string, userId: string) => {
  if (!Types.ObjectId.isValid(id)) {
    throw new ApiError(StatusCodes.BAD_REQUEST, 'Invalid trip id');
  }
  const trip = await Trip.findById(id);
  if (!trip || trip.status === 'deleted') {
    throw new ApiError(StatusCodes.NOT_FOUND, 'Trip not found', 'NOT_FOUND');
  }
  if (String(trip.user) !== String(userId)) {
    throw new ApiError(StatusCodes.FORBIDDEN, "You don't have permission to modify this trip", 'FORBIDDEN');
  }
  return trip;
};

const updateTripToDB = async (id: string, userId: string, payload: Partial<ITrip>) => {
  const existing = await getOwnedTripOrThrow(id, userId);

  // never let the client reassign ownership/status through this endpoint
  delete (payload as any).user;
  delete (payload as any).status;

  const start = payload.start_date ?? existing.start_date;
  const end = payload.end_date ?? existing.end_date;
  if (start && end && new Date(start) > new Date(end)) {
    throw new ApiError(StatusCodes.BAD_REQUEST, 'Start date cannot be after end date');
  }

  // keep geo location in sync when the destination changes (pre-save hook doesn't run on update)
  if (payload.city || payload.country) {
    const city = payload.city ?? existing.city;
    const country = payload.country ?? existing.country;
    const geo = await googleMapHelper.getGeoCodeUsingAddress(`${city}, ${country}`);
    (payload as any).location = { type: 'Point', coordinates: [geo.lng, geo.lat] };
  }

  const trip = await Trip.findByIdAndUpdate(id, payload, { new: true });
  if (payload.cover_image && existing.cover_image && existing.cover_image !== payload.cover_image) {
    try { unlinkFile(existing.cover_image); } catch { /* ignore */ }
  }
  return trip;
};


const deleteTripFromDB = async (id: string, userId: string) => {
  await getOwnedTripOrThrow(id, userId);
  const trip = await Trip.findByIdAndDelete(id);
  return trip;
};

const TRIP_SEARCH_FIELDS = ['name', 'description', 'city', 'country'];

/** Adds computed fields: travellersCount (owner + members), is_owner, is_member. */
const toClientTrip = (trip: any, userId?: string) => {
  const ownerId = String(trip.user?._id ?? trip.user);
  const members: any[] = trip.members || [];
  const memberIds = members.map(m => String(m?._id ?? m));
  return {
    ...trip,
    members,
    travellersCount: 1 + memberIds.filter(id => id !== ownerId).length,
    is_owner: !!userId && ownerId === String(userId),
    is_member: !!userId && memberIds.includes(String(userId)),
  };
};

/**
 * GET /trip?scope=owned (default) | joined | all
 *  owned  — trips the user created ("My Trips")
 *  joined — trips of other users the user is a member of
 *  all    — both
 */
const getAllTripsOFUserFromDB = async (userId: string, query: Record<string, any>) => {
  const scope = ['owned', 'joined', 'all'].includes(query.scope) ? query.scope : 'owned';
  const base =
    scope === 'joined'
      ? { members: userId, user: { $ne: userId } }
      : scope === 'all'
        ? { $or: [{ user: userId }, { members: userId }] }
        : { user: userId };
  const tripQuery = new QueryBuilder(
    Trip.find({ ...base, status: { $ne: 'deleted' } }),
    query
  )
    .search(TRIP_SEARCH_FIELDS)
    .filter(['scope'])
    .sort()
    .paginate();
  const [tripes, pagination] = await Promise.all([tripQuery.modelQuery.lean(), tripQuery.getPaginationInfo()]);

  return {
    tripes: tripes.map(trip => toClientTrip(trip, userId)),
    pagination
  }
}

const getTripByIdFromDB = async (id: string, userId?: string) => {
  const trip = await Trip.findById(id)
    .populate('user', 'name email image')
    .populate('members', 'name image')
    .lean();
  if (!trip || trip.status === 'deleted') {
    throw new ApiError(StatusCodes.NOT_FOUND, 'Trip not found', 'NOT_FOUND');
  }
  return toClientTrip(trip, userId);
};


const discoverTripsFromDB = async (userId: string, query: Record<string, any>) => {
  const queryBuilder = new QueryBuilder(
    Trip.find({
      is_public: true,
      status: 'active',
      user: { $ne: userId },
    }).populate('user', 'name email image'),
    query
  )
    .search(TRIP_SEARCH_FIELDS)
    .filter()
    .sort()
    .paginate();
  const [trips, pagination] = await Promise.all([queryBuilder.modelQuery.lean(), queryBuilder.getPaginationInfo()]);
  return { trips: trips.map(trip => toClientTrip(trip, userId)), pagination };
};

export const TripServices = {
  createTripToDB,
  updateTripToDB,
  deleteTripFromDB,
  getAllTripsOFUserFromDB,
  getTripByIdFromDB,
  discoverTripsFromDB
}

