import { Schema, model } from 'mongoose';
import { BroadcastModel, IBroadcast } from './admin.interface';

// History of notifications an admin pushed to users from the panel.
const broadcastSchema = new Schema<IBroadcast, BroadcastModel>(
  {
    title: { type: String, required: true },
    message: { type: String, required: true },
    audience: {
      type: String,
      enum: ['all', 'subscribers', 'non_subscribers', 'specific'],
      required: true,
    },
    recipients_count: { type: Number, default: 0 },
    notification: { type: Schema.Types.ObjectId, ref: 'Notification' },
    sent_by: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  },
  { timestamps: true }
);

export const Broadcast = model<IBroadcast, BroadcastModel>(
  'Broadcast',
  broadcastSchema
);
