import { Schema, model } from 'mongoose';
import { DealModel, IDeal } from './deal.interface';

const dealSchema = new Schema<IDeal, DealModel>(
  {
    title: {
      type: String,
      required: true,
    },
    description: {
      type: String,
      required: true,
    },
    ref_url: {
      type: String,
      required: true,
    },
    image: {
      type: String,
      required: true,
    },
    address: {
      type: String,
      required: true,
    },
    location: {
      type: {
        type: String,
        enum: ['Point'],
        default: 'Point',
      },
      coordinates: {
        type: [Number],
        default: [0, 0],
      },
    },
    discount_percent: {
      type: Number,
      required: false,
    },
    coupon_code: {
      type: String,
      required: false,
    },
    partner: {
      type: String,
      required: false,
    },
    valid_until: {
      type: Date,
      required: false,
    },
    isSeed: { type: Boolean, select: false },
    status: {
      type: String,
      enum: ['active', 'deleted'],
      default: 'active',
    },
  },
  { timestamps: true }
);

dealSchema.index({ location: '2dsphere' });

export const Deal = model<IDeal, DealModel>('Deal', dealSchema);
