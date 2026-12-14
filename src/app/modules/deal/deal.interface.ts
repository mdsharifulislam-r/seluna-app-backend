import { Model } from 'mongoose';

export type IDeal = {
  title: string;
  description: string;
  ref_url: string;
  image: string;
  address: string;
  location: {
    type: string;
    coordinates: number[];
  };
  discount_percent?: number;
  coupon_code?: string;
  partner?: string;
  valid_until?: Date;
  status: 'active' | 'deleted';
  isSeed?: boolean;
};

export type DealModel = Model<IDeal>;
