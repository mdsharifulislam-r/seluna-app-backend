import { model, Schema, Types } from "mongoose";
import { INotification, NotificationModel } from "./notification.interface";

const notificationSchema = new Schema<INotification, NotificationModel>(
  {
    title: {
      type: String,
      required: true,
    },
    receiver: [
      {
        type: Schema.Types.ObjectId,
        ref: "User",
      },
    ],
    message: {
      type: String,
      required: true,
    },

    filePath: {
      type: String,
      enum: ["booking", "payment", "general", "review", 'referral', "newssletter", "imagebanner", "other", "trip", "event", "connect", "message", "deal", "system"],
      default: "general",
    },
    isRead: {
      type: Boolean,
      default: false,
    },
    referenceId: {
      type: Schema.Types.ObjectId,
    },
    readers: [
      {
        type: Schema.Types.ObjectId,
        ref: "User",
      },
    ],
    type: {
      type: String,
      enum: ["match", "event", "message", "system"],
      required: false,
    },
    data: {
      type: Schema.Types.Mixed,
      required: false,
    },
    isSeed: { type: Boolean, select: false },
  },
  {
    timestamps: true,
  }
);

notificationSchema.index({ receiver: 1, createdAt: -1 });

export const Notification = model<INotification, NotificationModel>(
  "Notification",
  notificationSchema
);
