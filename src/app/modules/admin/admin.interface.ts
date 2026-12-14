import { Model, Types } from 'mongoose';

export type IBroadcastAudience =
  | 'all'
  | 'subscribers'
  | 'non_subscribers'
  | 'specific';

export type IBroadcast = {
  title: string;
  message: string;
  audience: IBroadcastAudience;
  recipients_count: number;
  notification?: Types.ObjectId;
  sent_by: Types.ObjectId;
};

export type BroadcastModel = Model<IBroadcast>;

export type IAdminUserStatus = 'active' | 'suspended';
