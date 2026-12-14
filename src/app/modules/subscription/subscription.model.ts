import { Schema, model } from 'mongoose';
import { ISubscription, SubscriptionModel } from './subscription.interface';

const subscriptionSchema = new Schema<ISubscription, SubscriptionModel>(
  {
    name: {
      type: String,
      required: true,
    },
    price: {
      type: Number,
      required: true,
    },
    startDate: {
      type: Date,
      required: true,
    },
    endDate: {
      type: Date,
      required: true,
    },
    status: {
      type: String,
      enum: ['active', 'expired', 'inactive'],
      default: 'active',
    },
    user: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    plan: {
      type: Schema.Types.ObjectId,
      ref: 'Plan',
      required: false,
    },
    subscriptionId: {
      type: String,
      required: false,
    },
    txId: {
      type: String,
      required: false,
    },
  },
  { timestamps: true }
);

// marks demo data created by `npm run seed` (removed by `npm run seed -- --reset`)
subscriptionSchema.add({ isSeed: { type: Boolean, select: false } } as any);

subscriptionSchema.index({ user: 1 });
subscriptionSchema.index({ subscriptionId: 1 });

export const Subscription = model<ISubscription, SubscriptionModel>(
  'Subscription',
  subscriptionSchema
);
