import { Model, Types } from 'mongoose';

export type ISubscription = {
  name: string;
  price: number;
  startDate: Date;
  endDate: Date;
  status: 'active' | 'expired' | 'inactive';
  user: Types.ObjectId;
  plan?: Types.ObjectId;
  subscriptionId?: string;
  txId?: string;
};

export type SubscriptionModel = Model<ISubscription>;
