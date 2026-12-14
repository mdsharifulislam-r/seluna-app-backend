import { Model } from 'mongoose';

export type IPlan = {
  name: string;
  subtitle: string;
  price: number;
  features: string[];
  status: 'active' | 'inactive' | 'delete';
  category: 'month' | 'year' | 'week';
  duration: number;
  priceId: string;
  paymentLink: string;
  productId: string;
  isSeed?: boolean;
};

export type PlanModel = Model<IPlan>;
