import { Model, Schema, model } from 'mongoose';

export type IDestination = {
  name: string;
  slug: string;
  city: string;
  country: string;
  description: string;
  image: string;
  images: string[];
  rating: number;
  reviewCount: number;
  category: 'cafes' | 'restaurants' | 'hotels' | 'attractions';
  lat: number;
  lng: number;
  location: { type: 'Point'; coordinates: number[] };
  travellersCount: number;
  isTrending: boolean;
  isRecommended: boolean;
  status: 'active' | 'deleted';
  isSeed?: boolean;
};

export type DestinationModel = Model<IDestination>;

const destinationSchema = new Schema<IDestination, DestinationModel>(
  {
    name: { type: String, required: true },
    slug: { type: String, required: true, unique: true },
    city: { type: String, required: true },
    country: { type: String, required: true },
    description: { type: String, required: true },
    image: { type: String, required: true },
    images: { type: [String], default: [] },
    rating: { type: Number, default: 0 },
    reviewCount: { type: Number, default: 0 },
    category: {
      type: String,
      enum: ['cafes', 'restaurants', 'hotels', 'attractions'],
      default: 'attractions',
    },
    lat: { type: Number, required: true },
    lng: { type: Number, required: true },
    location: {
      type: { type: String, enum: ['Point'], default: 'Point' },
      coordinates: { type: [Number], required: true },
    },
    travellersCount: { type: Number, default: 0 },
    isTrending: { type: Boolean, default: false },
    isRecommended: { type: Boolean, default: false },
    status: { type: String, enum: ['active', 'deleted'], default: 'active' },
    isSeed: { type: Boolean, select: false },
  },
  { timestamps: true }
);

destinationSchema.index({ location: '2dsphere' });

export const Destination = model<IDestination, DestinationModel>('Destination', destinationSchema);
