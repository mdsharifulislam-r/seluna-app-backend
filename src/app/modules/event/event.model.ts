import mongoose, { Schema, model } from 'mongoose';
import { IEvent, EventModel, IJoinEvent, JoinEventModel } from './event.interface'; 
import { googleMapHelper } from '../../../helpers/googleMapHelper';

const eventSchema = new Schema<IEvent, EventModel>({
  title: {
    type: String,
    required: true,
  },
  category: {
    type: String,
    required: true,
  },
  about: {
    type: String,
    required: true,
  },
  date: {
    type: Date,
    required: true,
  },
  startTime: {
    type: String,
    required: true,
  },
  endTime: {
    type: String,
    required: true,
  },
  city: {
    type: String,
    required: true,
  },
  country: {
    type: String,
    required: true,
  },
  location: {
    type: {
      type: String,
      enum: ['Point'],
      required: false,
      default: 'Point',
    },
    coordinates: {
      type: [Number],
      required: false,
      default: [0, 0],
    },
  },
  max_joiners: {
    type: Number,
    required: false,
    default: 0,
  },
  total_joined: {
    type: Number,
    required: false,
    default: 0,
  },
  languages: {
    type: [String],
    required: false,
  },
  min_age: {
    type: Number,
    required: false,
  },
  max_age: {
    type: mongoose.Schema.Types.Mixed,
    required: false,
    default: 'any',
  },
  is_paid: {
    type: Boolean,
    required: false,
    default: false,
  },
  open_to_join: {
    type: Boolean,
    required: false,
    default: true,
  },
  status: {
    type: String,
    required: false,
    enum: ["pending", "active", "deleted", "completed"],
    default: "active",
  },
  author: {
    type: Schema.Types.ObjectId,
    ref: 'User',
    required: true,
  },
  cover_image: {
    type: String,
    required: false,
  },

},{timestamps:true});

// marks demo data created by `npm run seed` (removed by `npm run seed -- --reset`)
eventSchema.add({ isSeed: { type: Boolean, select: false } } as any);

eventSchema.index({ location: '2dsphere' });


eventSchema.pre('save',async function(next) {

  try {
    if(this.city && this.country) {
      const geoCode = await googleMapHelper.getGeoCodeUsingAddress(`${this.city}, ${this.country}`);
      this.location.coordinates = [geoCode.lng, geoCode.lat];
    }
    next();
  } catch (error) {
    next(error as any);
  }
});
export const Event = model<IEvent, EventModel>('Event', eventSchema);


const joinEventSchema = new Schema<IJoinEvent, JoinEventModel>({
  event: {
    type: Schema.Types.ObjectId,
    ref: 'Event',
    required: true,
  },
  user: {
    type: Schema.Types.ObjectId,
    ref: 'User',
    required: true,
  },
}, { timestamps: true });

// marks demo data created by `npm run seed` (removed by `npm run seed -- --reset`)
joinEventSchema.add({ isSeed: { type: Boolean, select: false } } as any);

joinEventSchema.index({ event: 1, user: 1 }, { unique: true });

joinEventSchema.pre('save',async function(next) {
  await Event.findByIdAndUpdate(this.event,{$inc:{total_joined:1}});
  next();
})

export const JoinEvent = model<IJoinEvent, JoinEventModel>('JoinEvent', joinEventSchema);
