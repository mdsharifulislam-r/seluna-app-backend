import { JwtPayload } from "jsonwebtoken";
import { StatusCodes } from "http-status-codes";
import { Notification } from "./notification.model";
import QueryBuilder from "../../builder/QueryBuilder";
import { Types } from "mongoose";
import ApiError from "../../../errors/ApiError";
import { NotificationType } from "./notification.interface";

const FILE_PATH_TO_TYPE: Record<string, NotificationType> = {
  connect: "match",
  event: "event",
  message: "message",
};

/**
 * Adds the documented client fields to a stored notification while keeping
 * the legacy ones: body (= message), type, isRead (per user), data.
 */
const toClientNotification = (notification: any, userId: string) => {
  const readers: string[] = (notification.readers || []).map((r: any) => r.toString());
  const isRead = readers.includes(userId);
  return {
    ...notification,
    body: notification.message,
    type: notification.type || FILE_PATH_TO_TYPE[notification.filePath] || "system",
    isRead,
    data: {
      ...(notification.data || {}),
      ...(notification.referenceId && !notification.data?.referenceId
        ? { referenceId: notification.referenceId }
        : {}),
    },
  };
};

const findOwnNotification = async (id: string, user: JwtPayload) => {
  const notification = await Notification.findOne({
    _id: id,
    receiver: { $in: [new Types.ObjectId(user.id)] },
  }).lean();
  if (!notification) {
    throw new ApiError(StatusCodes.NOT_FOUND, "Notification not found", "NOT_FOUND");
  }
  return notification;
};

// Mark one notification as read (idempotent)
const updateNotificationToDB = async (id: string, user: JwtPayload) => {
  await findOwnNotification(id, user);
  const result = await Notification.findOneAndUpdate(
    { _id: id },
    { $addToSet: { readers: new Types.ObjectId(user.id) } },
    { new: true }
  ).lean();
  return toClientNotification(result, user.id);
};

// Mark all notifications as read
const markAllNotificationsAsRead = async (user: JwtPayload) => {
  const userObjectId = new Types.ObjectId(user.id);
  const result = await Notification.updateMany(
    { receiver: { $in: [userObjectId] }, readers: { $nin: [userObjectId] } },
    { $addToSet: { readers: userObjectId } }
  );
  return { modifiedCount: result.modifiedCount, unreadCount: 0 };
};

// Get all notifications
const allNotificationFromDB = async (user: JwtPayload, query: Record<string, any>) => {
  const userObjectId = new Types.ObjectId(user.id);
  const date = query.date ? new Date(query.date) : undefined;
  const baseFilter: Record<string, unknown> = {
    receiver: { $in: [userObjectId] },
    ...(date && !Number.isNaN(date.getTime()) && { createdAt: { $gte: date } }),
  };
  if (query.type && ["match", "event", "message", "system"].includes(query.type)) {
    const legacy = Object.entries(FILE_PATH_TO_TYPE)
      .filter(([, t]) => t === query.type)
      .map(([filePath]) => filePath);
    baseFilter.$or = [
      { type: query.type },
      { type: { $exists: false }, filePath: query.type === "system" ? { $nin: Object.keys(FILE_PATH_TO_TYPE) } : { $in: legacy } },
    ];
  }
  if (query.isRead === "true" || query.isRead === "false") {
    baseFilter.readers = query.isRead === "true" ? { $in: [userObjectId] } : { $nin: [userObjectId] };
  }

  const result = new QueryBuilder(Notification.find(baseFilter), {
    page: query.page,
    limit: query.limit,
    sort: query.sort,
  })
    .sort()
    .paginate();

  const [data, pagination, unreadCount] = await Promise.all([
    result.modelQuery.lean(),
    result.getPaginationInfo(),
    Notification.countDocuments({
      receiver: { $in: [userObjectId] },
      readers: { $nin: [userObjectId] },
    }),
  ]);

  return {
    pagination,
    unreadCount,
    data: {
      unreadCount,
      data: data?.map((notification: any) => toClientNotification(notification, user.id)),
    },
  };
};

export const NotificationService = {
  updateNotificationToDB,
  allNotificationFromDB,
  markAllNotificationsAsRead,
};
