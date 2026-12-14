import mongoose from 'mongoose';
import Stripe from 'stripe';
import stripe from '../config/stripe';
import { Plan } from '../app/modules/plan/plan.model';
import { Subscription } from '../app/modules/subscription/subscription.model';
import { User } from '../app/modules/user/user.model';
import {
  sendNotifications,
  sendNotificationsAdmin,
} from '../helpers/notificationHelper';

const addDuration = (
  startDate: Date,
  category: 'week' | 'month' | 'year',
  duration = 1
) => {
  const endDate = new Date(startDate);
  if (category === 'week') {
    endDate.setDate(endDate.getDate() + 7 * duration);
  } else if (category === 'month') {
    endDate.setMonth(endDate.getMonth() + duration);
  } else {
    endDate.setFullYear(endDate.getFullYear() + duration);
  }
  return endDate;
};

export const handleSubscriptionCreated = async (
  event: Stripe.Subscription
) => {
  const mongooseSession = await mongoose.startSession();
  try {
    mongooseSession.startTransaction();

    const alreadyExists = await Subscription.findOne({
      subscriptionId: event.id,
    });
    if (alreadyExists) {
      await mongooseSession.commitTransaction();
      await mongooseSession.endSession();
      return;
    }

    const stripeSubscription = await stripe.subscriptions.retrieve(event.id);
    const priceId = stripeSubscription?.items?.data[0]?.price?.id;
    const metadata = stripeSubscription.metadata || {};

    const planData = priceId
      ? await Plan.findOne({ priceId }).lean()
      : await Plan.findById(metadata.planId).lean();

    if (!planData) {
      throw new Error('Plan not found');
    }

    let user = metadata.userId
      ? await User.findById(metadata.userId).lean()
      : null;

    if (!user && stripeSubscription.customer) {
      const customer = await stripe.customers.retrieve(
        stripeSubscription.customer as string
      );
      if (!('deleted' in customer) && customer.email) {
        user = await User.findOne({ email: customer.email }).lean();
      }
    }

    if (!user) {
      throw new Error('User not found');
    }

    if (user.subscription) {
      await Subscription.findByIdAndUpdate(
        user.subscription,
        { status: 'inactive' },
        { session: mongooseSession }
      );
    }

    await Subscription.updateMany(
      { user: user._id, status: 'active' },
      { $set: { status: 'inactive' } },
      { session: mongooseSession }
    );

    const startDate = new Date();
    const endDate = addDuration(
      startDate,
      planData.category,
      planData.duration || 1
    );

    const [newSubscription] = await Subscription.create(
      [
        {
          subscriptionId: event.id,
          status: 'active',
          user: user._id,
          plan: planData._id,
          startDate,
          endDate,
          price: planData.price,
          name: planData.name,
          txId: event.id,
        },
      ],
      { session: mongooseSession }
    );

    await User.findByIdAndUpdate(
      user._id,
      { subscription: newSubscription._id },
      { session: mongooseSession }
    );

    await mongooseSession.commitTransaction();
    await mongooseSession.endSession();

    sendNotifications({
      title: 'Subscription',
      message: `You have subscribed to ${planData.name} plan`,
      receiver: [user._id as any],
      isRead: false,
      filePath: 'payment',
      referenceId: newSubscription._id,
    });

    sendNotificationsAdmin({
      title: 'New Subscription',
      message: `${user.name || user.email} has subscribed to ${planData.name} plan`,
      isRead: false,
      filePath: 'payment',
      referenceId: newSubscription._id,
    });
  } catch (error) {
    await mongooseSession.abortTransaction();
    await mongooseSession.endSession();
    console.log(error);
  }
};

export const handleSubscriptionDeleted = async (
  event: Stripe.Subscription
) => {
  const subscription = await Subscription.findOne({ subscriptionId: event.id });
  if (!subscription) return;

  await Subscription.findByIdAndUpdate(subscription._id, { status: 'expired' });
  await User.findByIdAndUpdate(subscription.user, { subscription: null });
};
