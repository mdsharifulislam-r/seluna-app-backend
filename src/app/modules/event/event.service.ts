import { StatusCodes } from 'http-status-codes';
import ApiError from '../../../errors/ApiError';
import { EventModel } from './event.interface';
import { IEvent } from './event.interface';
import { Event, JoinEvent } from './event.model';
import { sendNotifications } from '../../../helpers/notificationHelper';
import QueryBuilder from '../../builder/QueryBuilder';

const createEvent = async (event: IEvent) => {
  const newEvent = await Event.create(event);
  if (!newEvent) {
    throw new ApiError(StatusCodes.BAD_REQUEST, "Failed to create event");
  }
  await Promise.all([
    sendNotifications({
      title: "New Event Created",
      message: `A new event has been created: ${newEvent.title}`,
      isRead: false,
      receiver: [newEvent.author],
      filePath: "event",
      referenceId: newEvent._id,
    }),
    sendNotifications({
      title: "New Event Created",
      message: `A new event has been created: ${newEvent.title}`,
      isRead: false,
      receiver: [],
      filePath: "event",
      referenceId: newEvent._id,
    })
  ])
  return newEvent;
};

const getAllEvents = async (userId: string, query: Record<string, any>) => {
  const eventQuery = new QueryBuilder(Event.find({ author: userId, status: { $ne: "deleted" } }), query)
    .search(["title", "category", "city", "country"])
    .filter()
    .sort()
    .paginate()
  let [events, pagination] = await Promise.all([
    eventQuery.modelQuery.lean(),
    eventQuery.getPaginationInfo(),
  ])
  events = await Promise.all(events.map(async (event: any) => {
    const joinEvents = (await JoinEvent.find({ event: event._id }, { user: 1 }).populate("user", "name email image").limit(3)).map((joinEvent) => joinEvent.user);
    event.joined_users = joinEvents;
    return event;
  }))
  return {
    events,
    pagination,
  }
}


const getEventById = async (id: string, userId: string) => {
  const event = await Event.findById(id).populate("author", "name email image");
  if (!event || event.status === "deleted") {
    throw new ApiError(StatusCodes.NOT_FOUND, "Event not found", "NOT_FOUND");
  }
  const joinEvents = (await JoinEvent.find({ event: event._id }, { user: 1 }).populate("user", "name email image").limit(3)).map((joinEvent) => joinEvent.user);
  const is_joined = await JoinEvent.countDocuments({ event: event._id, user: userId }) > 0;
  return {
    ...event.toObject(),
    joined_users: joinEvents,
    is_joined,
  };
}




const assertEventAuthor = async (id: string, userId: string) => {
  const existing = await Event.findById(id, { author: 1, status: 1 }).lean();
  if (!existing || existing.status === "deleted") {
    throw new ApiError(StatusCodes.NOT_FOUND, "Event not found");
  }
  if (String(existing.author) !== String(userId)) {
    throw new ApiError(StatusCodes.FORBIDDEN, "You don't have permission to modify this event");
  }
};

const updateEvent = async (id: string, event: IEvent, userId: string) => {
  await assertEventAuthor(id, userId);
  delete (event as any).author;
  delete (event as any).total_joined;
  const updatedEvent = await Event.findByIdAndUpdate(id, event, { new: true });
  if (!updatedEvent) {
    throw new ApiError(StatusCodes.NOT_FOUND, "Event not found");
  }
  return updatedEvent;
}



const deleteEvent = async (id: string, userId: string) => {
  await assertEventAuthor(id, userId);
  const deletedEvent = await Event.findByIdAndUpdate(id, { $set: { status: "deleted" } }, { new: true });
  if (!deletedEvent) {
    throw new ApiError(StatusCodes.NOT_FOUND, "Event not found");
  }
  return deletedEvent;
}

const joinEvent = async (eventId: string, userId: string) => {
  const event = await Event.findById(eventId);
  if (!event || event.status === "deleted") {
    throw new ApiError(StatusCodes.NOT_FOUND, "Event not found", "NOT_FOUND");
  }
  const existingJoinEvent = await JoinEvent.findOne({ event: eventId, user: userId });
  if (existingJoinEvent) {
    throw new ApiError(StatusCodes.CONFLICT, "You have already joined this event", "CONFLICT");
  }
  if (event.max_joiners && event.total_joined >= event.max_joiners) {
    throw new ApiError(StatusCodes.BAD_REQUEST, "Event is full, you can't join this event");
  }
  if (event.open_to_join === false) {
    throw new ApiError(StatusCodes.BAD_REQUEST, "Event is not open to join, you can't join this event");
  }
  const newJoinEvent = await (await JoinEvent.create({ event: eventId, user: userId })).populate(["event", "user"]);
  if (!newJoinEvent) {
    throw new ApiError(StatusCodes.BAD_REQUEST, "Failed to join event");
  }
  await Promise.all([
    sendNotifications({
      title: "Event Joined",
      message: `You have joined the event: ${event.title}`,
      isRead: false,
      receiver: [newJoinEvent.user._id],
      filePath: "event",
      referenceId: event._id,
    }),
    sendNotifications({
      title: "Event Joined",
      message: `${(newJoinEvent as any).user.name} has joined the event: ${event.title}`,
      isRead: false,
      receiver: [event.author],
      filePath: "event",
      referenceId: event._id,
    })
  ])
  return newJoinEvent;
}


const discoverEvents = async (userId: string, query: Record<string, any>) => {

  const joinEvents = await JoinEvent.find({ user: userId }).distinct("event");

  const eventQuery = new QueryBuilder(Event.find({ _id: { $nin: joinEvents }, author: { $ne: userId }, status: { $ne: "deleted" } }), query)
    .search(["title", "category", "city", "country"])
    .filter()
    .sort()
    .paginate()
  let [events, pagination] = await Promise.all([
    eventQuery.modelQuery.lean(),
    eventQuery.getPaginationInfo(),
  ])

  events = await Promise.all(events.map(async (event: any) => {
    const joinEvents = (await JoinEvent.find({ event: event._id }, { user: 1 }).populate("user", "name email image").limit(3)).map((joinEvent) => joinEvent.user);
    event.joined_users = joinEvents;
    return event;
  }))
  return {
    events,
    pagination,
  }
}

const getGoingEvents = async (userId: string, query: Record<string, any>) => {
  // JoinEvent has no title/category fields: search & filter apply to the event itself
  const eventFilter: Record<string, unknown> = { status: { $ne: "deleted" } };
  if (query.category) eventFilter.category = query.category;
  if (query.searchTerm) {
    const rx = { $regex: String(query.searchTerm).replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), $options: "i" };
    eventFilter.$or = [{ title: rx }, { category: rx }, { city: rx }, { country: rx }];
  }
  const eventIds = await Event.find(eventFilter).distinct("_id");
  const eventQuery = new QueryBuilder(JoinEvent.find({ user: userId, event: { $in: eventIds } }), { page: query.page, limit: query.limit, sort: query.sort })
    .sort()
    .paginate()
  let [events, pagination] = await Promise.all([
    eventQuery.modelQuery.populate([{
      path: "event",
      populate: [
        {
          path: "author",
          select: "name email image",
        }
      ],
    }]).lean(),
    eventQuery.getPaginationInfo(),
  ])
  events = await Promise.all(events.filter((event: any) => event.event).map(async (event: any) => {
    const joinEvents = (await JoinEvent.find({ event: event.event._id }, { user: 1 }).populate("user", "name email image").limit(3)).map((joinEvent) => joinEvent.user);
    event.event.joined_users = joinEvents;
    event.event.is_joined = true;
    return event.event;
  }))
  return {
    events,
    pagination,
  }
}


const joinMembersOfEvents = async (eventId: string, query: Record<string, any>) => {
  const event = await Event.findById(eventId);
  if (!event || event.status === "deleted") {
    throw new ApiError(StatusCodes.NOT_FOUND, "Event not found", "NOT_FOUND");
  }

  const joinQuery = new QueryBuilder(JoinEvent.find({ event: eventId }), query)
    .filter()
    .sort()
    .paginate()
  let [joinEvents, pagination] = await Promise.all([
    joinQuery.modelQuery.populate("user", "name email image").lean(),
    joinQuery.getPaginationInfo(),
  ])
  return {
    join_members: joinEvents?.map((joinEvent: any) => joinEvent.user),
    pagination,
  }
}





const leaveEvent = async (eventId: string, userId: string) => {
  const event = await Event.findById(eventId, { author: 1, title: 1 }).lean();
  if (!event) {
    throw new ApiError(StatusCodes.NOT_FOUND, "Event not found");
  }
  const removed = await JoinEvent.findOneAndDelete({ event: eventId, user: userId });
  if (!removed) {
    throw new ApiError(StatusCodes.BAD_REQUEST, "You haven't joined this event");
  }
  await Event.updateOne(
    { _id: eventId, total_joined: { $gt: 0 } },
    { $inc: { total_joined: -1 } }
  );
  return { event: eventId, is_joined: false };
}

export const EventServices = {
  leaveEvent,
  createEvent,
  getAllEvents,
  getEventById,
  updateEvent,
  deleteEvent,
  joinEvent,
  discoverEvents,
  getGoingEvents,
  joinMembersOfEvents,
}