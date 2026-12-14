import { StatusCodes } from 'http-status-codes';
import { JwtPayload } from 'jsonwebtoken';
import ApiError from '../../../errors/ApiError';
import stripe from '../../../config/stripe';
import config from '../../../config';
import { USER_ROLES } from '../../../enums/user';
import { IPlan } from './plan.interface';
import { Plan } from './plan.model';

const checkoutRedirectUrl = () =>
  config.frontend_url || 'http://localhost:3000';

const createStripePaymentLink = async (priceId: string) => {
  return stripe.paymentLinks.create({
    line_items: [{ price: priceId, quantity: 1 }],
    after_completion: {
      type: 'redirect',
      redirect: {
        url: `${checkoutRedirectUrl()}/subscription/success`,
      },
    },
  });
};

const createPlanToDB = async (data: Partial<IPlan> & Pick<IPlan, 'name' | 'subtitle' | 'price' | 'features' | 'category' | 'duration'>) => {
  const product = await stripe.products.create({
    name: data.name,
    description: data.subtitle,
    metadata: {
      price: String(data.price),
      features: (data.features || []).join(','),
    },
  });

  const price = await stripe.prices.create({
    unit_amount: Math.round(data.price * 100),
    currency: 'usd',
    product: product.id,
    recurring: {
      interval: data.category,
      interval_count: data.duration || 1,
    },
  });

  const paymentLink = await createStripePaymentLink(price.id);

  return Plan.create({
    ...data,
    productId: product.id,
    priceId: price.id,
    paymentLink: paymentLink.url,
  });
};

const getAllPlansFromDB = async (user?: JwtPayload) => {
  const isAdmin = [USER_ROLES.ADMIN, USER_ROLES.SUPER_ADMIN].includes(
    user?.role as USER_ROLES
  );
  const plans = await Plan.find(
    isAdmin ? { status: { $ne: 'delete' } } : { status: 'active' }
  )
    .sort({ price: 1, createdAt: -1 })
    .lean();
  // documented aliases: interval (= category), stripePriceId (= priceId), isFree
  return plans.map(plan => ({
    ...plan,
    interval: plan.category,
    stripePriceId: plan.price > 0 ? plan.priceId : null,
    isFree: plan.price === 0,
  }));
};

const updatePlanToDB = async (id: string, data: Partial<IPlan>) => {
  const exist = await Plan.findById(id);
  if (!exist || exist.status === 'delete') {
    throw new ApiError(StatusCodes.BAD_REQUEST, 'Plan not found');
  }

  if (data.price !== undefined && data.price !== exist.price) {
    const price = await stripe.prices.create({
      unit_amount: Math.round(data.price * 100),
      currency: 'usd',
      product: exist.productId,
      recurring: {
        interval: data.category || exist.category,
        interval_count: data.duration || exist.duration || 1,
      },
    });
    await stripe.prices.update(exist.priceId, { active: false });
    const paymentLink = await createStripePaymentLink(price.id);
    data.priceId = price.id;
    data.paymentLink = paymentLink.url;
  }

  if (
    (data.name && data.name !== exist.name) ||
    (data.subtitle && data.subtitle !== exist.subtitle)
  ) {
    await stripe.products.update(exist.productId, {
      name: data.name || exist.name,
      description: data.subtitle || exist.subtitle,
    });
  }

  return Plan.findByIdAndUpdate(id, data, { new: true });
};

const deletePlanFromDB = async (id: string) => {
  const exist = await Plan.findById(id);
  if (!exist) {
    throw new ApiError(StatusCodes.BAD_REQUEST, 'Plan not found');
  }
  if (exist.productId) {
    await stripe.products.update(exist.productId, { active: false });
  }
  return Plan.findByIdAndUpdate(id, { status: 'delete' }, { new: true });
};

export const PlanServices = {
  createPlanToDB,
  getAllPlansFromDB,
  updatePlanToDB,
  deletePlanFromDB,
};
