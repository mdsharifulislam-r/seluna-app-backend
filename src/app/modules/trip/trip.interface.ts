import { Model, Types } from 'mongoose';

export type ITrip = {
  name: string;
  description: string;
  cover_image: string;
  status: 'pending' | 'active' | 'deleted' | 'completed';
  is_public: boolean;
  user:Types.ObjectId;
  members?: Types.ObjectId[];
  budget?: number;
  city: string;
  country: string;
  start_date: Date;
  location: {
    type: string;
    coordinates: number[];  
  }
  end_date: Date;
  travel_type:string[]
  looking_for:string[]
};

export type TripModel = Model<ITrip>;
