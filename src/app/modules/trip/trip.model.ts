import { Schema, model } from 'mongoose';
import { ITrip, TripModel } from './trip.interface'; 
import { googleMapHelper } from '../../../helpers/googleMapHelper';

const tripSchema = new Schema<ITrip, TripModel>({
  name: {
    type: String,
    required: true,
  },
  description: {
    type: String,
    required: true,
  },
  cover_image: {
    type: String,
    required: true,
  },
  is_public: {
    type: Boolean,
    default: false,
  },
  user: {
    type: Schema.Types.ObjectId,
    ref: 'User',
    required: true,
  },
  // travellers who joined this trip (besides the owner)
  members: [
    {
      type: Schema.Types.ObjectId,
      ref: 'User',
    },
  ],
  budget: {
    type: Number,
    required: false,
  },
  city: {
    type: String,
    required: true,
  },
  country: {
    type: String,
    required: true,
  },
  start_date: {
    type: Date,
    required: false,
  },
  end_date: {
    type: Date,
    required: false,
  },
  travel_type: {
    type: [String],
    required: false,
  },
  looking_for: {
    type: [String],
    required: false,
  },
  status: {
    type: String,
    enum: ['pending', 'active', 'deleted', 'completed'],
    default: 'active',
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
      required: true,
      default: [0, 0],
    },
  },
},{
  timestamps: true,
});

// marks demo data created by `npm run seed` (removed by `npm run seed -- --reset`)
tripSchema.add({ isSeed: { type: Boolean, select: false } } as any);

tripSchema.index({ location: '2dsphere' });

tripSchema.pre('save',async function(next) {
  try {
    if(this.city && this.country) {
      const geoCode = await googleMapHelper.getGeoCodeUsingAddress(`${this.city}, ${this.country}`);
      this.location.coordinates = [geoCode.lng, geoCode.lat];
    }
    next();
  } 
  catch (error) {
    next(error as any);
  }
});

export const Trip = model<ITrip, TripModel>('Trip', tripSchema);
