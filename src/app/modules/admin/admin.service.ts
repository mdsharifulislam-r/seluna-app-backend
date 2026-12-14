import bcrypt from 'bcrypt';
import { StatusCodes } from 'http-status-codes';
import { JwtPayload } from 'jsonwebtoken';
import { FilterQuery, Types } from 'mongoose';
import config from '../../../config';
import stripe from '../../../config/stripe';
import { USER_ROLES } from '../../../enums/user';
import ApiError from '../../../errors/ApiError';
import unlinkFile from '../../../shared/unlinkFile';
import QueryBuilder from '../../builder/QueryBuilder';
import { Event, JoinEvent } from '../event/event.model';
import { Deal } from '../deal/deal.model';
import { INotification } from '../notification/notification.interface';
import { Notification } from '../notification/notification.model';
import { Plan } from '../plan/plan.model';
import { Subscription } from '../subscription/subscription.model';
import { Trip } from '../trip/trip.model';
import { IUser } from '../user/user.interface';
import { Friends, User } from '../user/user.model';
import { IAdminUserStatus, IBroadcastAudience } from './admin.interface';
import { Broadcast } from './admin.model';

/* ------------------------------------------------------------------ */
/* Helpers                                                             */
/* ------------------------------------------------------------------ */

const MONTHS = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
];

// The user model only knows 'active' | 'delete'. The login flow already
// blocks 'delete', so the admin panel exposes it as "suspended".
const toDbStatus = (status: IAdminUserStatus) =>
  status === 'suspended' ? 'delete' : 'active';

const withSuspendFlag = (user: any) => ({
  ...user,
  is_suspended: user?.status === 'delete',
});

const escapeRegex = (value: string) =>
  value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const regexOr = (fields: string[], term: string) => {
  const regex = { $regex: escapeRegex(term), $options: 'i' };
  return fields.map(field => ({ [field]: regex }));
};

// Ids of USER accounts whose name/email/contact matches a search term.
const findUserIdsBySearch = async (term: string) => {
  const users = await User.find(
    { $or: regexOr(['name', 'email', 'contact'], term) },
    { _id: 1 }
  )
    .limit(500)
    .lean();
  return users.map(u => u._id);
};

const notRevenue = { txId: { $ne: 'demo' } };

const yearRange = (year: number) => ({
  $gte: new Date(Date.UTC(year, 0, 1)),
  $lt: new Date(Date.UTC(year + 1, 0, 1)),
});

const monthlySeries = (
  rows: { _id: number; [key: string]: number }[],
  fields: string[]
) =>
  MONTHS.map((month, idx) => {
    const row = rows.find(r => r._id === idx + 1);
    const entry: Record<string, string | number> = { month };
    fields.forEach(field => {
      entry[field] = row?.[field] ?? 0;
    });
    return entry;
  });

const addDuration = (
  startDate: Date,
  category: 'week' | 'month' | 'year',
  duration = 1
) => {
  const endDate = new Date(startDate);
  if (category === 'week') endDate.setDate(endDate.getDate() + 7 * duration);
  else if (category === 'year')
    endDate.setFullYear(endDate.getFullYear() + duration);
  else endDate.setMonth(endDate.getMonth() + duration);
  return endDate;
};

const isStripeSubscription = (subscriptionId?: string) =>
  !!subscriptionId && subscriptionId.startsWith('sub_');

// One notification document for many receivers + realtime push to each.
const notifyUsers = async (
  receivers: Types.ObjectId[],
  data: Omit<INotification, 'receiver' | 'isRead'>
) => {
  if (!receivers.length) return null;
  const notification = await Notification.create({
    ...data,
    receiver: receivers,
    isRead: false,
  });
  const io = global.socketServer;
  if (io) {
    receivers.forEach(id =>
      io.emit(`get-notification::${id.toString()}`, notification)
    );
  }
  return notification;
};

/* ------------------------------------------------------------------ */
/* Dashboard                                                           */
/* ------------------------------------------------------------------ */

const getOverviewFromDB = async () => {
  const now = new Date();
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
  const lastMonthStart = new Date(now.getFullYear(), now.getMonth() - 1, 1);
  const userFilter = { role: USER_ROLES.USER };

  const sumRevenue = (match: FilterQuery<any>) =>
    Subscription.aggregate([
      { $match: { ...notRevenue, ...match } },
      { $group: { _id: null, total: { $sum: '$price' }, count: { $sum: 1 } } },
    ]).then(r => ({ total: r[0]?.total ?? 0, count: r[0]?.count ?? 0 }));

  const [
    totalUsers,
    activeUsers,
    suspendedUsers,
    unverifiedUsers,
    newUsersThisMonth,
    newUsersLastMonth,
    totalTrips,
    activeTrips,
    totalEvents,
    upcomingEvents,
    activeSubscribers,
    totalRevenue,
    revenueThisMonth,
    revenueLastMonth,
    activeDeals,
    activePlans,
    recentUsers,
    recentPayments,
  ] = await Promise.all([
    User.countDocuments(userFilter),
    User.countDocuments({ ...userFilter, status: 'active', verified: true }),
    User.countDocuments({ ...userFilter, status: 'delete' }),
    User.countDocuments({ ...userFilter, verified: false }),
    User.countDocuments({ ...userFilter, createdAt: { $gte: monthStart } }),
    User.countDocuments({
      ...userFilter,
      createdAt: { $gte: lastMonthStart, $lt: monthStart },
    }),
    Trip.countDocuments({ status: { $ne: 'deleted' } }),
    Trip.countDocuments({ status: 'active' }),
    Event.countDocuments({ status: { $ne: 'deleted' } }),
    Event.countDocuments({ status: 'active', date: { $gte: now } }),
    Subscription.countDocuments({ status: 'active' }),
    sumRevenue({}),
    sumRevenue({ createdAt: { $gte: monthStart } }),
    sumRevenue({ createdAt: { $gte: lastMonthStart, $lt: monthStart } }),
    Deal.countDocuments({ status: 'active' }),
    Plan.countDocuments({ status: 'active' }),
    User.find(userFilter)
      .select('name email image city country status verified identity_verified verification_status createdAt')
      .sort({ createdAt: -1 })
      .limit(5)
      .lean(),
    Subscription.find(notRevenue)
      .populate('user', 'name email image')
      .populate('plan', 'name category duration')
      .sort({ createdAt: -1 })
      .limit(5)
      .lean(),
  ]);

  const growth = (current: number, previous: number) =>
    previous === 0
      ? current > 0
        ? 100
        : 0
      : Number((((current - previous) / previous) * 100).toFixed(1));

  return {
    users: {
      total: totalUsers,
      active: activeUsers,
      suspended: suspendedUsers,
      unverified: unverifiedUsers,
      new_this_month: newUsersThisMonth,
      growth_percent: growth(newUsersThisMonth, newUsersLastMonth),
    },
    trips: { total: totalTrips, active: activeTrips },
    events: { total: totalEvents, upcoming: upcomingEvents },
    subscriptions: { active: activeSubscribers },
    revenue: {
      currency: 'usd',
      total: totalRevenue.total,
      total_payments: totalRevenue.count,
      this_month: revenueThisMonth.total,
      growth_percent: growth(revenueThisMonth.total, revenueLastMonth.total),
    },
    deals: { active: activeDeals },
    plans: { active: activePlans },
    recent_users: recentUsers.map(withSuspendFlag),
    recent_payments: recentPayments,
  };
};

const getStatisticsFromDB = async (query: Record<string, any>) => {
  const year = Number(query.year) || new Date().getFullYear();
  const range = yearRange(year);

  const monthlyCount = (model: any, match: FilterQuery<any>) =>
    model.aggregate([
      { $match: { ...match, createdAt: range } },
      { $group: { _id: { $month: '$createdAt' }, count: { $sum: 1 } } },
    ]);

  const [users, trips, events, revenue, planDistribution] = await Promise.all([
    monthlyCount(User, { role: USER_ROLES.USER }),
    monthlyCount(Trip, {}),
    monthlyCount(Event, {}),
    Subscription.aggregate([
      { $match: { ...notRevenue, createdAt: range } },
      {
        $group: {
          _id: { $month: '$createdAt' },
          revenue: { $sum: '$price' },
          subscriptions: { $sum: 1 },
        },
      },
    ]),
    Subscription.aggregate([
      { $match: { status: 'active' } },
      {
        $group: {
          _id: '$plan',
          name: { $first: '$name' },
          count: { $sum: 1 },
          revenue: { $sum: '$price' },
        },
      },
      { $sort: { count: -1 } },
    ]),
  ]);

  return {
    year,
    users: monthlySeries(users, ['count']),
    trips: monthlySeries(trips, ['count']),
    events: monthlySeries(events, ['count']),
    revenue: monthlySeries(revenue, ['revenue', 'subscriptions']),
    plan_distribution: planDistribution.map((p: any) => ({
      plan: p._id,
      name: p.name,
      count: p.count,
      revenue: p.revenue,
    })),
  };
};

/* ------------------------------------------------------------------ */
/* Users                                                               */
/* ------------------------------------------------------------------ */

const getUsersFromDB = async (query: Record<string, any>) => {
  const { searchTerm, status, ...rest } = query;
  const base: FilterQuery<IUser> = { role: USER_ROLES.USER };

  if (status === 'active' || status === 'suspended') {
    base.status = toDbStatus(status);
  }
  if (searchTerm) {
    base.$or = regexOr(['name', 'email', 'contact', 'city', 'country'], searchTerm);
  }

  const userQuery = new QueryBuilder(
    User.find(base)
      .select('-gallery -notifications_settings -location')
      .populate('subscription', 'name price status startDate endDate'),
    rest
  )
    .filter()
    .sort()
    .paginate();

  const [data, pagination] = await Promise.all([
    userQuery.modelQuery.lean(),
    userQuery.getPaginationInfo(),
  ]);

  return { data: data.map(withSuspendFlag), pagination };
};

const getUserDetailsFromDB = async (id: string) => {
  const user = await User.findById(id)
    .populate({
      path: 'subscription',
      populate: { path: 'plan', select: 'name price category duration' },
    })
    .lean();
  if (!user) throw new ApiError(StatusCodes.NOT_FOUND, 'User not found');

  const userId = new Types.ObjectId(id);
  const [
    tripsCount,
    eventsCreated,
    eventsJoined,
    friendsCount,
    recentTrips,
    recentEvents,
    subscriptionHistory,
  ] = await Promise.all([
    Trip.countDocuments({ user: userId }),
    Event.countDocuments({ author: userId, status: { $ne: 'deleted' } }),
    JoinEvent.countDocuments({ user: userId }),
    Friends.countDocuments({ user: userId }),
    Trip.find({ user: userId })
      .select('name city country start_date end_date status cover_image createdAt')
      .sort({ createdAt: -1 })
      .limit(5)
      .lean(),
    Event.find({ author: userId })
      .select('title category city country date status cover_image total_joined createdAt')
      .sort({ createdAt: -1 })
      .limit(5)
      .lean(),
    Subscription.find({ user: userId })
      .populate('plan', 'name category duration')
      .sort({ createdAt: -1 })
      .limit(10)
      .lean(),
  ]);

  return {
    user: withSuspendFlag(user),
    stats: {
      trips: tripsCount,
      events_created: eventsCreated,
      events_joined: eventsJoined,
      friends: friendsCount,
    },
    recent_trips: recentTrips,
    recent_events: recentEvents,
    subscription_history: subscriptionHistory,
  };
};

const updateUserStatusToDB = async (
  id: string,
  status: IAdminUserStatus,
  reason?: string
) => {
  const user = await User.findById(id);
  if (!user) throw new ApiError(StatusCodes.NOT_FOUND, 'User not found');
  if (user.role !== USER_ROLES.USER) {
    throw new ApiError(
      StatusCodes.BAD_REQUEST,
      'Only app users can be suspended from here'
    );
  }

  const updated = await User.findByIdAndUpdate(
    id,
    { $set: { status: toDbStatus(status) } },
    { new: true }
  ).lean();

  if (status === 'active') {
    await notifyUsers([user._id], {
      title: 'Account restored',
      message: 'Your Seluna account has been reactivated. Welcome back!',
      filePath: 'general',
    });
  }

  return { ...withSuspendFlag(updated!), reason };
};

/* ------------------------------------------------------------------ */
/* Trips                                                               */
/* ------------------------------------------------------------------ */

const getTripsFromDB = async (query: Record<string, any>) => {
  const { searchTerm, ...rest } = query;
  const base: FilterQuery<any> = {};

  if (searchTerm) {
    const userIds = await findUserIdsBySearch(searchTerm);
    base.$or = [
      ...regexOr(['name', 'description', 'city', 'country'], searchTerm),
      { user: { $in: userIds } },
    ];
  }

  const tripQuery = new QueryBuilder(
    Trip.find(base).populate(
      'user',
      'name email image contact city country status verified'
    ),
    rest
  )
    .filter()
    .sort()
    .paginate();

  const [data, pagination] = await Promise.all([
    tripQuery.modelQuery.lean(),
    tripQuery.getPaginationInfo(),
  ]);
  return { data, pagination };
};

const getTripDetailsFromDB = async (id: string) => {
  const trip = await Trip.findById(id)
    .populate('user', 'name email image contact city country status verified age bio')
    .lean();
  if (!trip) throw new ApiError(StatusCodes.NOT_FOUND, 'Trip not found');
  return trip;
};

const deleteTripFromDB = async (id: string, reason?: string) => {
  const trip = await Trip.findByIdAndDelete(id);
  if (!trip) throw new ApiError(StatusCodes.NOT_FOUND, 'Trip not found');

  await notifyUsers([trip.user], {
    title: 'Trip removed',
    message: `Your trip "${trip.name}" was removed by the Seluna team.${
      reason ? ` Reason: ${reason}` : ''
    }`,
    filePath: 'trip',
    referenceId: trip._id,
  });
  return trip;
};

/* ------------------------------------------------------------------ */
/* Events                                                              */
/* ------------------------------------------------------------------ */

const getEventsFromDB = async (query: Record<string, any>) => {
  const { searchTerm, ...rest } = query;
  const base: FilterQuery<any> = {};

  if (searchTerm) {
    const userIds = await findUserIdsBySearch(searchTerm);
    base.$or = [
      ...regexOr(['title', 'about', 'category', 'city', 'country'], searchTerm),
      { author: { $in: userIds } },
    ];
  }

  const eventQuery = new QueryBuilder(
    Event.find(base).populate(
      'author',
      'name email image contact city country status verified'
    ),
    rest
  )
    .filter()
    .sort()
    .paginate();

  const [data, pagination] = await Promise.all([
    eventQuery.modelQuery.lean(),
    eventQuery.getPaginationInfo(),
  ]);
  return { data, pagination };
};

const getEventDetailsFromDB = async (id: string) => {
  const event = await Event.findById(id)
    .populate('author', 'name email image contact city country status verified')
    .lean();
  if (!event) throw new ApiError(StatusCodes.NOT_FOUND, 'Event not found');
  return event;
};

const getEventMembersFromDB = async (id: string, query: Record<string, any>) => {
  const memberQuery = new QueryBuilder(
    JoinEvent.find({ event: id }).populate(
      'user',
      'name email image city country status'
    ),
    query
  )
    .sort()
    .paginate();

  const [data, pagination] = await Promise.all([
    memberQuery.modelQuery.lean(),
    memberQuery.getPaginationInfo(),
  ]);
  return { data, pagination };
};

const deleteEventFromDB = async (id: string, reason?: string) => {
  const event = await Event.findByIdAndUpdate(
    id,
    { $set: { status: 'deleted' } },
    { new: true }
  );
  if (!event) throw new ApiError(StatusCodes.NOT_FOUND, 'Event not found');

  const members = await JoinEvent.find({ event: event._id }, { user: 1 }).lean();
  const memberIds = members
    .map(m => m.user)
    .filter(uid => uid.toString() !== event.author.toString());

  await Promise.all([
    notifyUsers([event.author], {
      title: 'Event removed',
      message: `Your event "${event.title}" was removed by the Seluna team.${
        reason ? ` Reason: ${reason}` : ''
      }`,
      filePath: 'event',
      referenceId: event._id,
    }),
    notifyUsers(memberIds, {
      title: 'Event cancelled',
      message: `The event "${event.title}" you joined is no longer available.`,
      filePath: 'event',
      referenceId: event._id,
    }),
  ]);
  return event;
};

/* ------------------------------------------------------------------ */
/* Subscriptions / payments                                            */
/* ------------------------------------------------------------------ */

const getSubscriptionsFromDB = async (query: Record<string, any>) => {
  const { searchTerm, include_demo, ...rest } = query;
  const base: FilterQuery<any> = {};

  if (include_demo !== 'true') Object.assign(base, notRevenue);
  if (searchTerm) {
    const userIds = await findUserIdsBySearch(searchTerm);
    base.$or = [
      ...regexOr(['name', 'subscriptionId', 'txId'], searchTerm),
      { user: { $in: userIds } },
    ];
  }

  const subQuery = new QueryBuilder(
    Subscription.find(base)
      .populate('user', 'name email image city country status')
      .populate('plan', 'name price category duration status'),
    rest
  )
    .filter()
    .sort()
    .paginate();

  const [data, pagination] = await Promise.all([
    subQuery.modelQuery.lean(),
    subQuery.getPaginationInfo(),
  ]);
  return { data, pagination };
};

const cancelSubscriptionToDB = async (
  id: string,
  mode: 'immediate' | 'period_end' = 'immediate',
  reason?: string
) => {
  const subscription = await Subscription.findById(id);
  if (!subscription) {
    throw new ApiError(StatusCodes.NOT_FOUND, 'Subscription not found');
  }
  if (subscription.status !== 'active') {
    throw new ApiError(StatusCodes.BAD_REQUEST, 'Subscription is not active');
  }

  if (isStripeSubscription(subscription.subscriptionId)) {
    try {
      if (mode === 'period_end') {
        await stripe.subscriptions.update(subscription.subscriptionId!, {
          cancel_at_period_end: true,
        });
      } else {
        await stripe.subscriptions.cancel(subscription.subscriptionId!);
      }
    } catch (error: any) {
      if (error?.code !== 'resource_missing') {
        throw new ApiError(
          StatusCodes.BAD_REQUEST,
          error?.message || 'Failed to cancel subscription on Stripe'
        );
      }
    }
  }

  let result;
  if (mode === 'period_end') {
    // Stays active until Stripe fires customer.subscription.deleted.
    result = subscription.toObject();
  } else {
    result = await Subscription.findByIdAndUpdate(
      id,
      { $set: { status: 'inactive', endDate: new Date() } },
      { new: true }
    ).lean();
    await User.updateOne(
      { _id: subscription.user, subscription: subscription._id },
      { $set: { subscription: null } }
    );
  }

  await notifyUsers([subscription.user], {
    title: 'Subscription cancelled',
    message:
      mode === 'period_end'
        ? `Your ${subscription.name} subscription will end at the end of the current billing period.`
        : `Your ${subscription.name} subscription has been cancelled.${
            reason ? ` Reason: ${reason}` : ''
          }`,
    filePath: 'payment',
    referenceId: subscription._id,
  });

  return { ...result, cancel_mode: mode };
};

const changeSubscriptionPlanToDB = async (id: string, planId: string) => {
  const [subscription, plan] = await Promise.all([
    Subscription.findById(id),
    Plan.findOne({ _id: planId, status: { $ne: 'delete' } }),
  ]);
  if (!subscription) {
    throw new ApiError(StatusCodes.NOT_FOUND, 'Subscription not found');
  }
  if (subscription.status !== 'active') {
    throw new ApiError(StatusCodes.BAD_REQUEST, 'Subscription is not active');
  }
  if (!plan) throw new ApiError(StatusCodes.NOT_FOUND, 'Plan not found');
  if (subscription.plan?.toString() === plan._id.toString()) {
    throw new ApiError(StatusCodes.BAD_REQUEST, 'User is already on this plan');
  }

  const update: Record<string, unknown> = {
    plan: plan._id,
    name: plan.name,
    price: plan.price,
  };

  if (isStripeSubscription(subscription.subscriptionId)) {
    try {
      const stripeSub = await stripe.subscriptions.retrieve(
        subscription.subscriptionId!
      );
      const itemId = stripeSub.items.data[0]?.id;
      if (!itemId) throw new Error('Stripe subscription has no items');
      await stripe.subscriptions.update(subscription.subscriptionId!, {
        items: [{ id: itemId, price: plan.priceId }],
        proration_behavior: 'create_prorations',
        metadata: { ...stripeSub.metadata, planId: plan._id.toString() },
      });
    } catch (error: any) {
      throw new ApiError(
        StatusCodes.BAD_REQUEST,
        error?.message || 'Failed to change plan on Stripe'
      );
    }
  } else {
    const startDate = new Date();
    update.startDate = startDate;
    update.endDate = addDuration(startDate, plan.category, plan.duration || 1);
  }

  const result = await Subscription.findByIdAndUpdate(
    id,
    { $set: update },
    { new: true }
  )
    .populate('user', 'name email image')
    .populate('plan', 'name price category duration')
    .lean();

  await notifyUsers([subscription.user], {
    title: 'Plan changed',
    message: `Your subscription has been moved to the ${plan.name} plan.`,
    filePath: 'payment',
    referenceId: subscription._id,
  });

  return result;
};

/* ------------------------------------------------------------------ */
/* Notifications                                                       */
/* ------------------------------------------------------------------ */

const resolveAudience = async (
  audience: IBroadcastAudience,
  userIds?: string[]
) => {
  const base = { role: USER_ROLES.USER, status: 'active', verified: true };
  let filter: FilterQuery<IUser> = base;
  if (audience === 'subscribers') {
    filter = { ...base, subscription: { $ne: null } };
  } else if (audience === 'non_subscribers') {
    filter = { ...base, subscription: null };
  } else if (audience === 'specific') {
    filter = { _id: { $in: userIds || [] }, role: USER_ROLES.USER };
  }
  const users = await User.find(filter, { _id: 1 }).lean();
  return users.map(u => u._id);
};

const sendNotificationToDB = async (
  admin: JwtPayload,
  payload: {
    title: string;
    message: string;
    audience: IBroadcastAudience;
    userIds?: string[];
  }
) => {
  const receivers = await resolveAudience(payload.audience, payload.userIds);
  if (!receivers.length) {
    throw new ApiError(StatusCodes.BAD_REQUEST, 'No users match this audience');
  }

  const notification = await notifyUsers(receivers, {
    title: payload.title,
    message: payload.message,
    filePath: 'general',
  });

  const broadcast = await Broadcast.create({
    title: payload.title,
    message: payload.message,
    audience: payload.audience,
    recipients_count: receivers.length,
    notification: notification?._id,
    sent_by: admin.id,
  });

  return broadcast;
};

const getBroadcastsFromDB = async (query: Record<string, any>) => {
  const { searchTerm, ...rest } = query;
  const base: FilterQuery<any> = searchTerm
    ? { $or: regexOr(['title', 'message'], searchTerm) }
    : {};
  const broadcastQuery = new QueryBuilder(
    Broadcast.find(base).populate('sent_by', 'name email image'),
    rest
  )
    .filter()
    .sort()
    .paginate();

  const [data, pagination] = await Promise.all([
    broadcastQuery.modelQuery.lean(),
    broadcastQuery.getPaginationInfo(),
  ]);
  return { data, pagination };
};

const deleteBroadcastFromDB = async (id: string) => {
  const broadcast = await Broadcast.findByIdAndDelete(id);
  if (!broadcast) throw new ApiError(StatusCodes.NOT_FOUND, 'Broadcast not found');
  if (broadcast.notification) {
    await Notification.findByIdAndDelete(broadcast.notification);
  }
  return broadcast;
};

/* ------------------------------------------------------------------ */
/* Admin account                                                       */
/* ------------------------------------------------------------------ */

const adminProfileFields =
  'name email contact image role status verified createdAt updatedAt';

const getAdminProfileFromDB = async (admin: JwtPayload) => {
  const user = await User.findById(admin.id).select(adminProfileFields).lean();
  if (!user) throw new ApiError(StatusCodes.NOT_FOUND, 'Admin not found');
  return user;
};

const updateAdminProfileToDB = async (
  admin: JwtPayload,
  payload: { name?: string; contact?: string; image?: string }
) => {
  const existing = await User.findById(admin.id);
  if (!existing) throw new ApiError(StatusCodes.NOT_FOUND, 'Admin not found');

  if (payload.image && existing.image?.startsWith('/')) {
    unlinkFile(existing.image);
  }

  const clean = Object.fromEntries(
    Object.entries(payload).filter(([, v]) => v !== undefined && v !== '')
  );
  return User.findByIdAndUpdate(admin.id, { $set: clean }, { new: true })
    .select(adminProfileFields)
    .lean();
};

const changeAdminPasswordToDB = async (
  admin: JwtPayload,
  payload: { currentPassword: string; newPassword: string; confirmPassword: string }
) => {
  const user = await User.findById(admin.id).select('+password');
  if (!user) throw new ApiError(StatusCodes.NOT_FOUND, 'Admin not found');

  const match = await bcrypt.compare(payload.currentPassword, user.password);
  if (!match) {
    throw new ApiError(StatusCodes.BAD_REQUEST, 'Current password is incorrect');
  }
  if (payload.currentPassword === payload.newPassword) {
    throw new ApiError(
      StatusCodes.BAD_REQUEST,
      'New password must be different from the current password'
    );
  }
  if (payload.newPassword !== payload.confirmPassword) {
    throw new ApiError(
      StatusCodes.BAD_REQUEST,
      "New password and confirm password don't match"
    );
  }

  const hash = await bcrypt.hash(
    payload.newPassword,
    Number(config.bcrypt_salt_rounds)
  );
  await User.updateOne({ _id: admin.id }, { $set: { password: hash } });
};

const getAdminsFromDB = async (query: Record<string, any>) => {
  const { searchTerm, ...rest } = query;
  const base: FilterQuery<IUser> = {
    role: { $in: [USER_ROLES.ADMIN, USER_ROLES.SUPER_ADMIN] },
  };
  if (searchTerm) base.$or = regexOr(['name', 'email'], searchTerm);

  const adminQuery = new QueryBuilder(
    User.find(base).select(adminProfileFields),
    rest
  )
    .filter()
    .sort()
    .paginate();

  const [data, pagination] = await Promise.all([
    adminQuery.modelQuery.lean(),
    adminQuery.getPaginationInfo(),
  ]);
  return { data: data.map(withSuspendFlag), pagination };
};

const createAdminToDB = async (payload: {
  name: string;
  email: string;
  password: string;
  contact?: string;
}) => {
  const exists = await User.findOne({ email: payload.email.toLowerCase() });
  if (exists) throw new ApiError(StatusCodes.BAD_REQUEST, 'Email already exist!');

  const admin = await User.create({
    ...payload,
    role: USER_ROLES.ADMIN,
    verified: true,
    is_onboarding_completed: true,
  });
  return User.findById(admin._id).select(adminProfileFields).lean();
};

const deleteAdminFromDB = async (requester: JwtPayload, id: string) => {
  if (requester.id === id) {
    throw new ApiError(StatusCodes.BAD_REQUEST, "You can't delete yourself");
  }
  const admin = await User.findOne({ _id: id, role: USER_ROLES.ADMIN });
  if (!admin) throw new ApiError(StatusCodes.NOT_FOUND, 'Admin not found');
  await User.deleteOne({ _id: id });
  return { _id: admin._id, email: admin.email };
};

export const AdminServices = {
  getOverviewFromDB,
  getStatisticsFromDB,
  getUsersFromDB,
  getUserDetailsFromDB,
  updateUserStatusToDB,
  getTripsFromDB,
  getTripDetailsFromDB,
  deleteTripFromDB,
  getEventsFromDB,
  getEventDetailsFromDB,
  getEventMembersFromDB,
  deleteEventFromDB,
  getSubscriptionsFromDB,
  cancelSubscriptionToDB,
  changeSubscriptionPlanToDB,
  sendNotificationToDB,
  getBroadcastsFromDB,
  deleteBroadcastFromDB,
  getAdminProfileFromDB,
  updateAdminProfileToDB,
  changeAdminPasswordToDB,
  getAdminsFromDB,
  createAdminToDB,
  deleteAdminFromDB,
};
