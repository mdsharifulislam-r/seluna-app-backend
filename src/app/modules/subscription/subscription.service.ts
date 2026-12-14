import { StatusCodes } from 'http-status-codes';
import { JwtPayload } from 'jsonwebtoken';
import config from '../../../config';
import ApiError from '../../../errors/ApiError';
import stripe from '../../../config/stripe';
import QueryBuilder from '../../builder/QueryBuilder';
import { Plan } from '../plan/plan.model';
import { User } from '../user/user.model';
import { Subscription } from './subscription.model';
import { Types } from 'mongoose';

const checkoutRedirectUrl = () =>
  config.frontend_url || 'http://localhost:3000';

const subscribeByStripe = async (planId: string, user: JwtPayload) => {
  const userExist = await User.findById(user.id);
  if (!userExist) {
    throw new ApiError(StatusCodes.BAD_REQUEST, "User doesn't exist!");
  }

  if (!Types.ObjectId.isValid(planId)) {
    throw new ApiError(StatusCodes.BAD_REQUEST, 'Invalid plan id', 'INVALID_ID');
  }
  const plan = await Plan.findOne({ _id: planId, status: 'active' });
  if (!plan) {
    throw new ApiError(StatusCodes.NOT_FOUND, "Plan doesn't exist!", 'NOT_FOUND');
  }
  if (plan.price <= 0 || !plan.priceId?.startsWith('price_')) {
    throw new ApiError(
      StatusCodes.BAD_REQUEST,
      'This plan does not require payment',
      'VALIDATION_ERROR'
    );
  }

  let session;
  try {
    session = await stripe.checkout.sessions.create({
    line_items: [
      {
        price: plan.priceId,
        quantity: 1,
      },
    ],
    mode: 'subscription',
    success_url: `${checkoutRedirectUrl()}/subscription/success`,
    cancel_url: `${checkoutRedirectUrl()}/subscription/cancel`,
    customer_email: userExist.email,
    metadata: {
      userId: user.id,
      planId: plan._id.toString(),
    },
    subscription_data: {
      metadata: {
        userId: user.id,
        planId: plan._id.toString(),
      },
    },
  });
  } catch (error: any) {
    throw new ApiError(
      StatusCodes.BAD_GATEWAY,
      `Payment provider error: ${error?.message || 'unable to create checkout session'}`,
      'UPSTREAM_ERROR'
    );
  }

  return session.url;
};

const demoSubscriptionForTest = async (planId: string, user: JwtPayload) => {
  const plan = await Plan.findById(planId);
  if (!plan) {
    throw new ApiError(StatusCodes.BAD_REQUEST, "Plan doesn't exist!");
  }

  const startDate = new Date();
  const endDate = new Date(startDate);
  if (plan.category === 'week') {
    endDate.setDate(endDate.getDate() + 7 * (plan.duration || 1));
  } else if (plan.category === 'year') {
    endDate.setFullYear(endDate.getFullYear() + (plan.duration || 1));
  } else {
    endDate.setMonth(endDate.getMonth() + (plan.duration || 1));
  }

  await User.findByIdAndUpdate(user.id, { $set: { subscription: null } });
  await Subscription.updateMany(
    { user: user.id, status: 'active' },
    { $set: { status: 'inactive' } }
  );

  const subscription = await Subscription.create({
    name: plan.name,
    price: plan.price,
    startDate,
    endDate,
    txId: 'demo',
    user: user.id,
    status: 'active',
    plan: planId,
  });

  await User.findByIdAndUpdate(user.id, {
    subscription: subscription._id,
  });

  return subscription;
};

const getSubscriptionByUser = async (
  user: JwtPayload,
  query: Record<string, any>
) => {
  const subscriptionQuery = new QueryBuilder(
    Subscription.find({ user: user.id }).populate('plan', 'name price category duration'),
    query
  )
    .paginate()
    .sort();

  const [data, pagination] = await Promise.all([
    subscriptionQuery.modelQuery.lean(),
    subscriptionQuery.getPaginationInfo(),
  ]);

  return { data, pagination };
};

const getActiveSubscription = async (user: JwtPayload) => {
  return Subscription.findOne({ user: user.id, status: 'active' })
    .populate('plan', 'name price features category duration')
    .lean();
};

const subscriptionUsers = async (query: Record<string, any>) => {
  const subscriptionQuery = new QueryBuilder(Subscription.find(), query)
    .filter()
    .paginate()
    .sort();

  const [data, pagination] = await Promise.all([
    subscriptionQuery.modelQuery
      .populate([
        { path: 'user', select: 'name email image city country' },
        { path: 'plan', select: 'name price category duration' },
      ])
      .lean(),
    subscriptionQuery.getPaginationInfo(),
  ]);

  return { data, pagination };
};

const getSubscriptionDetailsById = async (id: string, requester?: JwtPayload) => {
  const subscription = await Subscription.findById(id)
    .populate([
      { path: 'user', select: 'name email image city country' },
      { path: 'plan', select: 'name price features category duration' },
    ])
    .lean();

  const isOwner = String((subscription as any)?.user?._id ?? (subscription as any)?.user) === String(requester?.id);
  const isAdmin = ['ADMIN', 'SUPER_ADMIN'].includes(requester?.role);
  if (!subscription || (requester && !isOwner && !isAdmin)) {
    throw new ApiError(StatusCodes.NOT_FOUND, 'Subscription not found', 'NOT_FOUND');
  }
  return subscription;
};

const renewSubscription = async (user: JwtPayload) => {
  const subscription = await Subscription.findOne({
    user: user.id,
    status: 'active',
  }).lean();

  if (!subscription) {
    throw new ApiError(
      StatusCodes.BAD_REQUEST,
      'You have no active subscription! Please subscribe first.'
    );
  }

  if (!subscription.plan) {
    throw new ApiError(
      StatusCodes.BAD_REQUEST,
      "Plan doesn't exist! Please choose another plan."
    );
  }

  return subscribeByStripe(subscription.plan.toString(), user);
};

export const SubscriptionService = {
  subscribeByStripe,
  demoSubscriptionForTest,
  getSubscriptionByUser,
  getActiveSubscription,
  subscriptionUsers,
  getSubscriptionDetailsById,
  renewSubscription,
};
