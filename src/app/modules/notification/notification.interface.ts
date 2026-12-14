import { Model, Types } from "mongoose";

export type INotification = {
  receiver?: Types.ObjectId[];
  title: string;
  message: string;
  isRead: boolean;
  createdAt?: Date;
  filePath?: "booking" | "payment" | "general" | "review" | 'referral' | "newssletter" | "imagebanner" | "other" | "trip" | "event" | "connect" | "message" | "deal" | "system"
  referenceId?: Types.ObjectId;
  readers?: Types.ObjectId[];
  /** documented client type; derived from filePath when absent */
  type?: NotificationType;
  /** free-form payload for deep links, e.g. { kind, chatId, eventId } */
  data?: Record<string, unknown>;
  isSeed?: boolean;
};

export type NotificationType = "match" | "event" | "message" | "system";

export type NotificationModel = Model<INotification>;
