import { Model, Types } from 'mongoose';

export type IEvent = {
  title: string;
  category: string;
  about: string;
  date: Date;
  startTime: string,
  endTime: string,
  city: string,
  country: string,
  location: {
    type: string;
    coordinates: number[];
  },
  max_joiners: number,
  total_joined: number,
  languages: string[],
  cover_image: string,
  author:Types.ObjectId,
  min_age: number,
  max_age: number|"any",
  is_paid: boolean,
  open_to_join:boolean,
  status: "pending" | "active" | "deleted" | "completed",
};

export type EventModel = Model<IEvent>;


export type IJoinEvent = {
  event:Types.ObjectId,
  user:Types.ObjectId,
}

export type JoinEventModel = Model<IJoinEvent>;