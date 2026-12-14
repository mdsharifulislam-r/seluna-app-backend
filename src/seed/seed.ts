/**
 * Demo data for staging / QA.
 *
 *   npm run seed                 # create or refresh demo data (idempotent)
 *   npm run seed -- --reset      # remove all seeded data and exit
 *   npm run seed -- --no-stripe  # don't touch Stripe (plans get placeholder price ids)
 *   npm run seed -- --force      # allow running with NODE_ENV=production
 *
 * Uses DATABASE_URL from .env. Every seeded document carries `isSeed: true`.
 * Users, destinations, plans, deals, FAQs and static content are upserted by a
 * natural key (email / slug / name / title / type). Relationship data (trips,
 * events, chats, messages, notifications, friends, requests, blocks,
 * subscriptions) of the seeded users is rebuilt on every run, so the demo
 * accounts always end up in the same, documented state.
 */
import bcrypt from 'bcrypt';
import mongoose, { Model, Types } from 'mongoose';
import config from '../config';
import { Friends, MatchAction, User } from '../app/modules/user/user.model';
import { Trip } from '../app/modules/trip/trip.model';
import { Event, JoinEvent } from '../app/modules/event/event.model';
import { Block, Chat } from '../app/modules/chat/chat.model';
import { Message } from '../app/modules/message/message.model';
import { Notification } from '../app/modules/notification/notification.model';
import { Deal } from '../app/modules/deal/deal.model';
import { Plan } from '../app/modules/plan/plan.model';
import { Subscription } from '../app/modules/subscription/subscription.model';
import { Disclaimer } from '../app/modules/disclaimer/disclaimer.model';
import { Destination } from '../app/modules/destination/destination.model';
import { Faq } from '../app/modules/faq/faq.route';
import {
  CONTENT,
  DEALS,
  DESTINATIONS,
  EVENTS,
  FAQS,
  PLANS,
  SeedUserKey,
  TRIPS,
  USERS,
  destinationBySlug,
} from './seedData';

const args = new Set(process.argv.slice(2));
const RESET = args.has('--reset');
const FORCE = args.has('--force');
const NO_STRIPE = args.has('--no-stripe');

const DAY = 24 * 60 * 60 * 1000;
const now = new Date();
const daysFromNow = (d: number, hour = 9, minute = 0) => {
  const date = new Date(now.getTime() + d * DAY);
  date.setUTCHours(hour, minute, 0, 0);
  return date;
};
const minutesAgo = (m: number) => new Date(now.getTime() - m * 60 * 1000);

/** Mongoose defaults + casting, then raw insert so createdAt can be set. */
const build = (M: Model<any>, obj: Record<string, any>) => {
  const doc: Record<string, any> = new M(obj).toObject({ depopulate: true, virtuals: false });
  delete doc.id;
  doc.isSeed = true;
  doc.createdAt = obj.createdAt ?? now;
  doc.updatedAt = obj.updatedAt ?? doc.createdAt;
  doc.__v = 0;
  return doc;
};

const insert = async (M: Model<any>, docs: Record<string, any>[]) => {
  if (!docs.length) return;
  await M.collection.insertMany(docs.map(d => build(M, d)));
};

const point = (lat: number, lng: number) => ({ type: 'Point', coordinates: [lng, lat] });

// ---------------------------------------------------------------- reset
const SEEDED_MODELS: Model<any>[] = [
  User,
  Trip,
  Event,
  JoinEvent,
  Chat,
  Block,
  Message,
  Notification,
  Deal,
  Plan,
  Subscription,
  Disclaimer,
  Destination,
  Faq,
  Friends,
  MatchAction,
];

const removeSeededData = async () => {
  const removed: Record<string, number> = {};
  for (const M of SEEDED_MODELS) {
    const r = await M.collection.deleteMany({ isSeed: true });
    removed[M.collection.collectionName] = r.deletedCount;
  }
  return removed;
};

/** Relationship data touching seeded users is rebuilt from scratch on each run. */
const clearRelationsOf = async (userIds: Types.ObjectId[]) => {
  const chatIds = await Chat.collection.distinct('_id', { participants: { $in: userIds } });
  await Promise.all([
    Message.collection.deleteMany({ $or: [{ chatId: { $in: chatIds } }, { isSeed: true }] }),
    Chat.collection.deleteMany({ $or: [{ _id: { $in: chatIds } }, { isSeed: true }] }),
    Block.collection.deleteMany({ $or: [{ blockedBy: { $in: userIds } }, { blocked: { $in: userIds } }, { isSeed: true }] }),
    Friends.collection.deleteMany({ $or: [{ user: { $in: userIds } }, { friend: { $in: userIds } }, { isSeed: true }] }),
    MatchAction.collection.deleteMany({ $or: [{ user: { $in: userIds } }, { match_user: { $in: userIds } }, { isSeed: true }] }),
    JoinEvent.collection.deleteMany({ $or: [{ user: { $in: userIds } }, { isSeed: true }] }),
    Notification.collection.deleteMany({ $or: [{ receiver: { $in: userIds } }, { isSeed: true }] }),
    Subscription.collection.deleteMany({ $or: [{ user: { $in: userIds } }, { isSeed: true }] }),
    Trip.collection.deleteMany({ isSeed: true }),
    Event.collection.deleteMany({ isSeed: true }),
  ]);
};

// ---------------------------------------------------------------- stripe
type StripeIds = { productId: string; priceId: string; paymentLink: string; live: boolean };

const ensureStripePrice = async (
  plan: (typeof PLANS)[number],
  existing?: { priceId?: string; productId?: string; paymentLink?: string } | null
): Promise<StripeIds> => {
  const placeholder: StripeIds = {
    productId: `seed_product_${plan.key}`,
    priceId: `seed_price_${plan.key}`,
    paymentLink: '',
    live: false,
  };
  if (plan.price <= 0) {
    return { productId: 'free', priceId: 'free', paymentLink: '', live: false };
  }
  const key = config.stripe.secret_key || '';
  if (NO_STRIPE || !key.startsWith('sk_test_')) {
    if (!NO_STRIPE) console.warn(`  ! STRIPE_API_SECRET is not a test key: plan "${plan.name}" gets placeholder ids`);
    return placeholder;
  }
  try {
    const stripe = (await import('../config/stripe')).default;
    const lookupKey = `seluna_seed_${plan.key}_monthly`;
    const found = await stripe.prices.list({ lookup_keys: [lookupKey], active: true, limit: 1 });
    let price = found.data[0];
    if (!price) {
      const product = await stripe.products.create({
        name: `Seluna ${plan.name}`,
        description: plan.subtitle,
        metadata: { seluna_seed: 'true', plan: plan.key },
      });
      price = await stripe.prices.create({
        product: product.id,
        unit_amount: Math.round(plan.price * 100),
        currency: 'usd',
        recurring: { interval: 'month', interval_count: 1 },
        lookup_key: lookupKey,
      });
    }
    const productId = typeof price.product === 'string' ? price.product : price.product.id;
    let paymentLink = existing?.priceId === price.id ? existing?.paymentLink || '' : '';
    if (!paymentLink) {
      const link = await stripe.paymentLinks.create({
        line_items: [{ price: price.id, quantity: 1 }],
        after_completion: {
          type: 'redirect',
          redirect: { url: `${config.frontend_url || 'http://localhost:3000'}/subscription/success` },
        },
      });
      paymentLink = link.url;
    }
    return { productId, priceId: price.id, paymentLink, live: true };
  } catch (error: any) {
    console.warn(`  ! Stripe unavailable for plan "${plan.name}": ${error?.message}`);
    return placeholder;
  }
};

// ---------------------------------------------------------------- main
const seed = async () => {
  // ---- users (upsert by email)
  const ids = {} as Record<SeedUserKey, Types.ObjectId>;
  for (const u of USERS) {
    const password = await bcrypt.hash(u.password, Number(config.bcrypt_salt_rounds) || 12);
    const doc = build(User, {
      name: u.name,
      email: u.email,
      password,
      role: u.role,
      verified: u.verified,
      status: 'active',
      // demo accounts pass the women-only identity gate
      identity_verified: u.verified,
      age_verified: u.verified,
      verification_status: u.verified ? 'approved' : 'none',
      verification_provider: u.verified ? 'Seed' : null,
      verified_at: u.verified ? now : null,
      image: u.image,
      gallery: u.gallery,
      bio: u.bio,
      age: u.age,
      date_of_birth: new Date(Date.UTC(now.getUTCFullYear() - u.age, 5, 15)),
      city: u.city,
      country: u.country,
      gender: 'female',
      interests: u.interests,
      languages: u.languages,
      is_onboarding_completed: u.verified,
      location: point(u.lat, u.lng),
      notifications_settings: {
        all_notifications: true,
        matches: true,
        messages: true,
        events: true,
        offer_and_updates: true,
        email_notifications: true,
      },
      authentication: { isResetPassword: false, oneTimeCode: null, expireAt: null },
    });
    delete doc._id;
    const createdAt = doc.createdAt;
    delete doc.createdAt;
    delete doc.subscription;
    await User.collection.updateOne(
      { email: u.email },
      { $set: doc, $setOnInsert: { createdAt: new Date(createdAt.getTime() - 30 * DAY) } },
      { upsert: true }
    );
    const saved = await User.collection.findOne({ email: u.email }, { projection: { _id: 1 } });
    ids[u.key] = saved!._id as Types.ObjectId;
  }
  const seedUserIds = Object.values(ids);
  await clearRelationsOf(seedUserIds);

  // ---- destinations (upsert by slug)
  for (const d of DESTINATIONS) {
    const doc = build(Destination, {
      ...d,
      image: d.images[0],
      location: point(d.lat, d.lng),
      status: 'active',
    });
    delete doc._id;
    const createdAt = doc.createdAt;
    delete doc.createdAt;
    await Destination.collection.updateOne(
      { slug: d.slug },
      { $set: doc, $setOnInsert: { createdAt } },
      { upsert: true }
    );
  }

  // ---- trips
  const tripIds: Record<string, Types.ObjectId> = {};
  await insert(
    Trip,
    TRIPS.map((t, i) => {
      const dest = destinationBySlug(t.destination);
      const _id = new Types.ObjectId();
      tripIds[t.name] = _id;
      return {
        _id,
        name: t.name,
        description: t.description,
        cover_image: dest.images[0],
        is_public: t.isPublic,
        user: ids[t.owner],
        members: t.members.map(m => ids[m]),
        budget: t.budget,
        city: dest.city,
        country: dest.country,
        start_date: daysFromNow(t.startIn),
        end_date: daysFromNow(t.startIn + t.days),
        travel_type: t.travelType,
        looking_for: t.lookingFor,
        status: 'active',
        location: point(dest.lat, dest.lng),
        createdAt: minutesAgo((TRIPS.length - i) * 60 * 7),
      };
    })
  );

  // ---- events + attendees
  const eventIds: Record<string, Types.ObjectId> = {};
  await insert(
    Event,
    EVENTS.map((e, i) => {
      const _id = new Types.ObjectId();
      eventIds[e.title] = _id;
      const [h, m] = e.startTime.split(':').map(Number);
      return {
        _id,
        title: e.title,
        category: e.category,
        about: e.about,
        date: daysFromNow(e.inDays, h, m),
        startTime: e.startTime,
        endTime: e.endTime,
        city: e.city,
        country: e.country,
        location: point(e.lat, e.lng),
        max_joiners: e.maxJoiners,
        total_joined: e.attendees.length,
        languages: ['English'],
        min_age: 18,
        max_age: 'any',
        is_paid: e.isPaid,
        open_to_join: true,
        status: 'active',
        author: ids[e.author],
        cover_image: e.cover,
        createdAt: minutesAgo((EVENTS.length - i) * 60 * 5),
      };
    })
  );
  await insert(
    JoinEvent,
    EVENTS.flatMap((e, i) =>
      e.attendees.map((a, j) => ({
        event: eventIds[e.title],
        user: ids[a],
        createdAt: minutesAgo((EVENTS.length - i) * 60 * 4 - j * 10),
      }))
    )
  );

  // ---- relationships
  // Demo ↔ Maya: mutual connect (match) → friends. Demo → Ava: request accepted by Ava → friends.
  // Isabella → Demo, Sofia → Demo: pending requests. Demo blocks Lina.
  const requestIds: Record<string, Types.ObjectId> = {
    mayaToDemo: new Types.ObjectId(),
    demoToMaya: new Types.ObjectId(),
    demoToAva: new Types.ObjectId(),
    isabellaToDemo: new Types.ObjectId(),
    sofiaToDemo: new Types.ObjectId(),
  };
  await insert(MatchAction, [
    { _id: requestIds.mayaToDemo, user: ids.maya, match_user: ids.demo, type: 'Connect', status: 'accepted', createdAt: daysFromNow(-6, 8) },
    { _id: requestIds.demoToMaya, user: ids.demo, match_user: ids.maya, type: 'Connect', status: 'accepted', createdAt: daysFromNow(-6, 9) },
    { _id: requestIds.demoToAva, user: ids.demo, match_user: ids.ava, type: 'Connect', status: 'accepted', createdAt: daysFromNow(-5, 10) },
    { _id: requestIds.isabellaToDemo, user: ids.isabella, match_user: ids.demo, type: 'Connect', status: 'pending', createdAt: daysFromNow(-1, 12) },
    { _id: requestIds.sofiaToDemo, user: ids.sofia, match_user: ids.demo, type: 'Connect', status: 'pending', createdAt: daysFromNow(-3, 15) },
  ]);
  await insert(Friends, [
    { user: ids.demo, friend: ids.maya, createdAt: daysFromNow(-6, 9) },
    { user: ids.maya, friend: ids.demo, createdAt: daysFromNow(-6, 9) },
    { user: ids.demo, friend: ids.ava, createdAt: daysFromNow(-5, 14) },
    { user: ids.ava, friend: ids.demo, createdAt: daysFromNow(-5, 14) },
  ]);

  // ---- chats & messages
  type Line = [SeedUserKey, string];
  const conversation = async (
    other: SeedUserKey,
    lines: Line[],
    unreadForDemo: number,
    startMinutesAgo: number
  ) => {
    const chatId = new Types.ObjectId();
    const step = Math.floor(startMinutesAgo / lines.length);
    const messages = lines.map(([sender, text], i) => {
      const createdAt = minutesAgo(startMinutesAgo - i * step);
      const isUnreadForDemo = sender !== 'demo' && i >= lines.length - unreadForDemo;
      return {
        chatId,
        sender: ids[sender],
        text,
        type: 'text',
        image: [],
        docs: [],
        seenBy: isUnreadForDemo ? [ids[sender]] : [ids.demo, ids[other]],
        createdAt,
      };
    });
    const lastAt = messages[messages.length - 1].createdAt;
    await insert(Chat, [
      { _id: chatId, participants: [ids.demo, ids[other]], status: 'active', createdAt: messages[0].createdAt, updatedAt: lastAt },
    ]);
    await insert(Message, messages);
    return chatId;
  };

  const mayaChat = await conversation(
    'maya',
    [
      ['maya', 'Hi! We matched 🎉 I saw you might be heading to Bali too?'],
      ['demo', 'Hey Maya! Yes, I joined your Bali Wellness Escape trip. So excited!'],
      ['maya', 'Amazing! Have you been to Ubud before?'],
      ['demo', 'Never! I mostly want rice terraces, yoga and good food.'],
      ['maya', 'Same. I booked a guesthouse near Monkey Forest Road.'],
      ['demo', 'Perfect, I will look for something close by.'],
      ['maya', 'There is a beach cleanup in Canggu on the second weekend, want to come?'],
      ['demo', 'Already joined it 😄'],
      ['maya', 'Haha great minds. I also want to do the Mount Batur sunrise hike.'],
      ['demo', 'Count me in, as long as there is coffee after.'],
      ['maya', 'Deal! I will check prices for a driver.'],
      ['maya', 'Hey! Are you still planning for Bali?'],
    ],
    2,
    60 * 30
  );
  const avaChat = await conversation(
    'ava',
    [
      ['demo', 'Hi Ava! Thanks for accepting my request.'],
      ['ava', 'Of course! Your Paris Art Week looks lovely, I am in Paris that week.'],
      ['demo', 'Oh nice, you should join the rooftop dinner!'],
      ['ava', 'Just joined 🙂 And you are coming to Lisbon after?'],
      ['demo', 'Yes, I am on your Food & Fado trip.'],
      ['ava', 'Yay! I have a list of pastelarias for us.'],
      ['demo', 'Can we plan the days together this week?'],
      ['ava', 'Sure! Let’s discuss the itinerary.'],
    ],
    0,
    60 * 26
  );
  const isabellaChat = await conversation(
    'isabella',
    [
      ['isabella', 'Ciao! I sent you a connection request. Are you in Lisbon for the brunch?'],
      ['demo', 'Hi Isabella! Yes, I will be there. Want to grab a coffee before?'],
      ['isabella', 'That sounds great! Let’s meet at Café Norden.'],
    ],
    1,
    180
  );
  // blocked member: chat hidden from Demo's list
  const linaChat = new Types.ObjectId();
  await insert(Chat, [
    { _id: linaChat, participants: [ids.demo, ids.lina], status: 'active', delete_form: [ids.demo], createdAt: daysFromNow(-4, 10) },
  ]);
  await insert(Block, [{ chatId: linaChat, blockedBy: ids.demo, blocked: ids.lina, createdAt: daysFromNow(-4, 10) }]);

  // ---- deals (upsert by title)
  const dealIds: Record<string, Types.ObjectId> = {};
  for (const d of DEALS) {
    const doc = build(Deal, {
      title: d.title,
      description: d.description,
      ref_url: d.url,
      image: d.image,
      address: d.address,
      location: point(d.lat, d.lng),
      discount_percent: d.discount,
      coupon_code: d.coupon,
      partner: d.partner,
      valid_until: daysFromNow(d.validDays, 23, 59),
      status: 'active',
    });
    delete doc._id;
    const createdAt = doc.createdAt;
    delete doc.createdAt;
    await Deal.collection.updateOne({ title: d.title }, { $set: doc, $setOnInsert: { createdAt } }, { upsert: true });
    const saved = await Deal.collection.findOne({ title: d.title }, { projection: { _id: 1 } });
    dealIds[d.key] = saved!._id as Types.ObjectId;
  }

  // ---- plans (upsert by name) + free subscription for every seeded user
  const planIds: Record<string, Types.ObjectId> = {};
  let stripeLive = false;
  for (const p of PLANS) {
    const existing = await Plan.collection.findOne({ name: p.name, isSeed: true });
    const s = await ensureStripePrice(p, existing as any);
    stripeLive = stripeLive || s.live;
    const doc = build(Plan, {
      name: p.name,
      subtitle: p.subtitle,
      price: p.price,
      features: p.features,
      status: 'active',
      category: 'month',
      duration: 1,
      priceId: s.priceId,
      paymentLink: s.paymentLink || 'n/a',
      productId: s.productId,
    });
    delete doc._id;
    const createdAt = doc.createdAt;
    delete doc.createdAt;
    await Plan.collection.updateOne({ name: p.name, isSeed: true }, { $set: doc, $setOnInsert: { createdAt } }, { upsert: true });
    const saved = await Plan.collection.findOne({ name: p.name, isSeed: true }, { projection: { _id: 1 } });
    planIds[p.key] = saved!._id as Types.ObjectId;
  }
  const subscriptionDocs = USERS.filter(u => u.role === 'USER').map(u => ({
    _id: new Types.ObjectId(),
    name: 'Free',
    price: 0,
    startDate: daysFromNow(-30),
    endDate: daysFromNow(335),
    status: 'active',
    user: ids[u.key],
    plan: planIds.free,
    txId: 'seed-free',
    createdAt: daysFromNow(-30),
  }));
  await insert(Subscription, subscriptionDocs);
  for (const s of subscriptionDocs) {
    await User.collection.updateOne({ _id: s.user }, { $set: { subscription: s._id } });
  }

  // ---- notifications for Demo
  const N = (o: Record<string, any>) => ({ receiver: [ids.demo], isRead: false, readers: [], ...o });
  const read = { readers: [ids.demo] };
  await insert(Notification, [
    N({ title: 'Welcome to Seluna 🌙', message: 'Your profile is ready. Add a trip to start meeting women travelling where you are going.', filePath: 'system', type: 'system', data: { kind: 'welcome' }, createdAt: daysFromNow(-7, 9), ...read }),
    N({ title: 'You got a new match!', message: 'You and Maya Rivera have connected!', filePath: 'connect', type: 'match', referenceId: requestIds.mayaToDemo, data: { kind: 'match', userId: ids.maya, chatId: mayaChat }, createdAt: daysFromNow(-6, 9), ...read }),
    N({ title: 'Connection accepted', message: 'Ava Laurent accepted your connection request', filePath: 'connect', type: 'match', referenceId: requestIds.demoToAva, data: { kind: 'request_accepted', userId: ids.ava, chatId: avaChat }, createdAt: daysFromNow(-5, 14), ...read }),
    N({ title: 'Trip invite', message: 'Maya Rivera invited you to join Bali Wellness Escape', filePath: 'trip', type: 'system', referenceId: tripIds['Bali Wellness Escape'], data: { kind: 'trip_invite', tripId: tripIds['Bali Wellness Escape'], userId: ids.maya }, createdAt: daysFromNow(-5, 16) }),
    N({ title: 'New deal: 20% off Bali Spa Retreat', message: 'Ubud Serenity Spa is offering Seluna members 20% off full-day spa packages.', filePath: 'deal', type: 'system', referenceId: dealIds['bali-spa'], data: { kind: 'deal', dealId: dealIds['bali-spa'] }, createdAt: daysFromNow(-4, 11), ...read }),
    N({ title: 'New connection request', message: 'Sofia Tanaka sent you a connection request', filePath: 'connect', type: 'match', referenceId: requestIds.sofiaToDemo, data: { kind: 'friend_request', requestId: requestIds.sofiaToDemo, userId: ids.sofia }, createdAt: daysFromNow(-3, 15) }),
    N({ title: 'New connection request', message: 'Isabella Rossi sent you a connection request', filePath: 'connect', type: 'match', referenceId: requestIds.isabellaToDemo, data: { kind: 'friend_request', requestId: requestIds.isabellaToDemo, userId: ids.isabella }, createdAt: daysFromNow(-1, 12) }),
    N({ title: 'Upcoming event: Sunset Yoga', message: 'Sunset Yoga in Santorini starts in 3 days. Don’t forget your mat!', filePath: 'event', type: 'event', referenceId: eventIds['Sunset Yoga'], data: { kind: 'event_reminder', eventId: eventIds['Sunset Yoga'] }, createdAt: minutesAgo(60 * 20), ...read }),
    N({ title: 'New message from Isabella', message: 'That sounds great! Let’s meet at Café Norden.', filePath: 'message', type: 'message', referenceId: isabellaChat, data: { kind: 'message', chatId: isabellaChat, userId: ids.isabella }, createdAt: minutesAgo(60) }),
  ]);

  // ---- static content & FAQ
  for (const [type, content] of Object.entries(CONTENT)) {
    // never overwrite pages an admin has written
    const current = await Disclaimer.collection.findOne({ type });
    if (current && !current.isSeed && current.content) {
      console.log(`  - keeping existing "${type}" content (not seeded)`);
      continue;
    }
    await Disclaimer.collection.updateOne(
      { type },
      { $set: { content, type, isSeed: true, updatedAt: now, __v: 0 }, $setOnInsert: { createdAt: now } },
      { upsert: true }
    );
  }
  for (const [order, f] of FAQS.entries()) {
    await Faq.collection.updateOne(
      { question: f.question },
      { $set: { ...f, category: 'general', order, status: 'active', isSeed: true, updatedAt: now, __v: 0 }, $setOnInsert: { createdAt: now } },
      { upsert: true }
    );
  }

  return { stripeLive };
};

const printSummary = async (stripeLive: boolean) => {
  const rows: [string, number][] = [];
  for (const M of SEEDED_MODELS) {
    rows.push([M.collection.collectionName, await M.collection.countDocuments({ isSeed: true })]);
  }
  console.log('\nSeeded documents (isSeed: true)');
  console.table(Object.fromEntries(rows));
  console.log('Demo credentials');
  console.table(
    USERS.map(u => ({ email: u.email, password: u.password, role: u.role, verified: u.verified }))
  );
  console.log(`Stripe prices: ${stripeLive ? 'real test-mode prices' : 'placeholders (checkout disabled for seeded plans)'}`);
};

const main = async () => {
  if (config.node_env === 'production' && !FORCE) {
    console.error('Refusing to seed: NODE_ENV=production. Re-run with --force if you really mean it.');
    process.exit(1);
  }
  if (!config.database_url) {
    console.error('DATABASE_URL is not set');
    process.exit(1);
  }
  await mongoose.connect(config.database_url);
  const dbName = mongoose.connection.db?.databaseName;
  console.log(`Connected to database "${dbName}" (NODE_ENV=${config.node_env})`);

  if (RESET) {
    const removed = await removeSeededData();
    console.log('Removed seeded documents');
    console.table(removed);
  } else {
    const started = Date.now();
    const { stripeLive } = await seed();
    await printSummary(stripeLive);
    console.log(`Done in ${((Date.now() - started) / 1000).toFixed(1)}s`);
  }
  await mongoose.disconnect();
};

main().catch(async error => {
  console.error('Seed failed:', error?.message || error);
  try {
    await mongoose.disconnect();
  } catch {
    /* ignore */
  }
  process.exit(1);
});
