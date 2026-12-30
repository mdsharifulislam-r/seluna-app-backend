import { StatusCodes } from 'http-status-codes';
import { JwtPayload, Secret } from 'jsonwebtoken';
import { USER_ROLES } from '../../../enums/user';
import ApiError from '../../../errors/ApiError';
import { emailHelper } from '../../../helpers/emailHelper';
import { emailTemplate } from '../../../shared/emailTemplate';
import unlinkFile from '../../../shared/unlinkFile';
import generateOTP from '../../../util/generateOTP';
import { ICompleteOnboarding, IMatchAction, IUser } from './user.interface';
import { Friends, MatchAction, User } from './user.model';
import { AuthHelper } from '../auth/auth.helper';
import { Response } from 'express';
import { jwtHelper } from '../../../helpers/jwtHelper';
import config from '../../../config';
import { Trip } from '../trip/trip.model';
import { Event, JoinEvent } from '../event/event.model';
import { Types } from 'mongoose';
import { googleMapHelper } from '../../../helpers/googleMapHelper';
import { sendNotifications } from '../../../helpers/notificationHelper';
import QueryBuilder from '../../builder/QueryBuilder';
import normalizeEmail from '../../../util/normalizeEmail';
import { ChatService } from '../chat/chat.service';
import { Block } from '../chat/chat.model';
import { Destination } from '../destination/destination.model';

const createUserToDB = async (body: Partial<IUser>) => {
  // whitelist: never let the client set role / verified / status etc.
  const payload: Partial<IUser> = {
    name: body.name,
    email: normalizeEmail(body.email),
    password: body.password,
    contact: body.contact,
    role: USER_ROLES.USER,
  };
  const isExist = await User.findOne({ email: payload.email });
  if (isExist) {
    if (isExist.status === 'delete') {
      throw new ApiError(StatusCodes.FORBIDDEN, 'You don’t have permission to access this content. It looks like your account has been deactivated.', 'ACCOUNT_DEACTIVATED');
    }
    if (!isExist.verified) {
      return await AuthHelper.unverifiedAccountHandle(payload.email!);
    }
    throw new ApiError(StatusCodes.CONFLICT, 'Email already exists', 'EMAIL_ALREADY_EXISTS');
  }
  const createUser = await User.create(payload);
  if (!createUser) {
    throw new ApiError(StatusCodes.BAD_REQUEST, 'Failed to create user');
  }

  //send email
  const otp = generateOTP();
  const values = {
    name: createUser.name,
    otp: otp,
    email: createUser.email!,
  };
  const createAccountTemplate = emailTemplate.createAccount(values);
  emailHelper.sendEmail(createAccountTemplate);

  //save to DB
  const authentication = {
    oneTimeCode: otp,
    expireAt: new Date(Date.now() + 3 * 60000),
  };
  await User.findOneAndUpdate(
    { _id: createUser._id },
    { $set: { authentication } }
  );

  return {
    email: createUser.email!,
    _id: createUser._id,
    expiresInSeconds: 180,
    ...AuthHelper.devOtpField(otp),
  };
};

const GALLERY_MAX = 6;
const GALLERY_MIN = 2;

const NOTIFICATION_DEFAULTS = {
  all_notifications: true,
  matches: true,
  messages: true,
  events: true,
  offer_and_updates: true,
  email_notifications: true,
};

/** Fields never returned by the profile endpoints. */
const PRIVATE_PROFILE_FIELDS = ['password', 'authentication', 'verification_session_id', 'isSeed', '__v'];

/** Same shape for GET and PATCH /user/profile: all 6 notification keys, no private fields. */
const toProfile = (doc: any) => {
  const profile: any = { ...doc };
  for (const key of PRIVATE_PROFILE_FIELDS) delete profile[key];
  profile.gallery = Array.isArray(profile.gallery) ? profile.gallery : [];
  profile.notifications_settings = { ...NOTIFICATION_DEFAULTS, ...(profile.notifications_settings || {}) };
  profile.identity_verified = !!profile.identity_verified;
  profile.age_verified = !!profile.age_verified;
  profile.verification_status = profile.verification_status || 'none';
  return profile;
};

const getUserProfileFromDB = async (user: JwtPayload): Promise<Partial<IUser>> => {
  const { id } = user;
  const isExistUser = await User.findById(id).populate('subscription').lean();
  if (!isExistUser || isExistUser.status === 'delete') {
    throw new ApiError(StatusCodes.NOT_FOUND, "User doesn't exist!", 'USER_NOT_FOUND');
  }
  return toProfile(isExistUser);
};

/**
 * PATCH /user/profile. `payload` is the validated JSON (multipart "data" or the
 * body); `files` are the uploaded paths. Only listed profile fields can change.
 */
const updateProfileToDB = async (
  user: JwtPayload,
  payload: Partial<IUser> & { notifications_settings?: Record<string, boolean | undefined> },
  files: { image?: string; gallery?: string[] } = {}
): Promise<Partial<IUser>> => {
  const { id } = user;
  const isExistUser = await User.findById(id);
  if (!isExistUser || isExistUser.status === 'delete') {
    throw new ApiError(StatusCodes.NOT_FOUND, "User doesn't exist!", 'USER_NOT_FOUND');
  }

  const data: Record<string, unknown> = { ...payload };
  // never writable here, whatever the client sends (the schema strips them too)
  for (const key of [
    'role', 'verified', 'status', 'authentication', 'password', 'email', 'subscription',
    'is_onboarding_completed', '_id', 'image', 'gallery', 'notifications_settings',
    'identity_verified', 'age_verified', 'verification_status', 'verification_provider',
    'verification_session_id', 'verification_decline_reason', 'verification_decline_detail', 'verified_at', 'age', 'location',
  ]) {
    delete data[key];
  }

  // the date of birth confirmed by the ID check can't be edited afterwards
  if (payload.date_of_birth) {
    if (isExistUser.identity_verified) {
      delete data.date_of_birth;
    } else {
      const dob = new Date(payload.date_of_birth);
      const today = new Date();
      let age = today.getFullYear() - dob.getFullYear();
      const m = today.getMonth() - dob.getMonth();
      if (m < 0 || (m === 0 && today.getDate() < dob.getDate())) age--;
      data.age = age;
    }
  }

  // notification settings: only the keys sent change
  if (payload.notifications_settings) {
    for (const [key, value] of Object.entries(payload.notifications_settings)) {
      if (key in NOTIFICATION_DEFAULTS && typeof value === 'boolean') {
        data[`notifications_settings.${key}`] = value;
      }
    }
  }

  // avatar: only from an uploaded file
  const removedFiles: string[] = [];
  if (files.image) {
    data.image = files.image;
    if (isExistUser.image) removedFiles.push(isExistUser.image);
  }

  // gallery: optional keep-list (existing photos) + uploaded files
  const current = isExistUser.gallery || [];
  const keep = payload.gallery;
  const uploaded = files.gallery || [];
  if (keep !== undefined || uploaded.length) {
    if (keep) {
      const unknown = keep.filter(p => !current.includes(p));
      if (unknown.length) {
        throw new ApiError(
          StatusCodes.BAD_REQUEST,
          'The gallery list can only contain photos that are already in your gallery',
          'VALIDATION_ERROR',
          { errorMessages: [{ path: 'gallery', message: `Not in your gallery: ${unknown.join(', ')}` }] }
        );
      }
    }
    const next = [...new Set([...(keep ?? []), ...uploaded])];
    if (next.length > GALLERY_MAX) {
      throw new ApiError(
        StatusCodes.BAD_REQUEST,
        `A gallery can have at most ${GALLERY_MAX} photos`,
        'VALIDATION_ERROR'
      );
    }
    data.gallery = next;
    removedFiles.push(...current.filter(p => !next.includes(p)));
  }

  if (payload.city || payload.country) {
    try {
      const { lat, lng } = await googleMapHelper.getGeoCodeUsingAddress(
        `${payload.city ?? isExistUser.city ?? ''}, ${payload.country ?? isExistUser.country ?? ''}`
      );
      // the helper answers 0,0 when the lookup fails: never store that
      if (Number.isFinite(lat) && Number.isFinite(lng) && !(lat === 0 && lng === 0)) {
        data.location = { type: 'Point', coordinates: [lng, lat] };
      }
    } catch {
      // geocoding is best effort: the profile still saves
    }
  }

  const updateDoc = await User.findOneAndUpdate({ _id: id }, { $set: data }, { new: true })
    .populate('subscription')
    .lean();

  // delete replaced files only after the update succeeded
  removedFiles.forEach(p => unlinkFile(p));

  return toProfile(updateDoc);
};

/** DELETE /user/profile/gallery { image } */
const deleteGalleryPhotoFromDB = async (user: JwtPayload, image: string) => {
  const isExistUser = await User.findById(user.id);
  if (!isExistUser || isExistUser.status === 'delete') {
    throw new ApiError(StatusCodes.NOT_FOUND, "User doesn't exist!", 'USER_NOT_FOUND');
  }
  const gallery = isExistUser.gallery || [];
  if (!gallery.includes(image)) {
    throw new ApiError(StatusCodes.NOT_FOUND, 'This photo is not in your gallery', 'NOT_FOUND');
  }
  if (gallery.length <= GALLERY_MIN) {
    throw new ApiError(
      StatusCodes.BAD_REQUEST,
      `Your gallery needs at least ${GALLERY_MIN} photos. Add another photo before removing this one.`,
      'VALIDATION_ERROR'
    );
  }
  const updateDoc = await User.findOneAndUpdate(
    { _id: isExistUser._id },
    { $pull: { gallery: image } },
    { new: true }
  )
    .populate('subscription')
    .lean();
  unlinkFile(image);
  return toProfile(updateDoc);
};

const completeOnboardingToDB = async (id: string, payload: ICompleteOnboarding) => {
  if (!Types.ObjectId.isValid(id)) {
    throw new ApiError(StatusCodes.BAD_REQUEST, "Invalid id", 'INVALID_ID');
  }
  const isExistUser = await User.isExistUserById(id);
  if (!isExistUser) {
    throw new ApiError(StatusCodes.NOT_FOUND, "User doesn't exist!", 'USER_NOT_FOUND');
  }
  // This endpoint runs before the user has a token, so it may only be used
  // once, on a verified, active account. Afterwards use PATCH /user/profile.
  if (isExistUser.status === 'delete') {
    throw new ApiError(StatusCodes.FORBIDDEN, "Account is deactivated", 'ACCOUNT_DEACTIVATED');
  }
  if (!isExistUser.verified) {
    throw new ApiError(StatusCodes.FORBIDDEN, "Please verify your email before completing onboarding", 'ACCOUNT_NOT_VERIFIED', { suggestRoute: '/api/v1/auth/verify-email', email: isExistUser.email });
  }
  if (isExistUser.is_onboarding_completed) {
    throw new ApiError(StatusCodes.CONFLICT, "Onboarding is already completed. Use PATCH /user/profile to update your profile", 'CONFLICT');
  }
  if (!payload.gallery || payload.gallery.length < 2) {
    throw new ApiError(
      StatusCodes.BAD_REQUEST,
      'At least 2 gallery images are required (multipart field "gallery")',
      'VALIDATION_ERROR',
    );
  }
  const updateDoc = await User.findOneAndUpdate({ _id: id }, {
    name: payload.name,
    interests: payload.interests,
    gallery: payload.gallery,
    is_onboarding_completed: true,
  }, {
    new: true,
  });
  if (!updateDoc) {
    throw new ApiError(StatusCodes.BAD_REQUEST, "Failed to complete onboarding!");
  }
  // same shape as POST /auth/login
  return AuthHelper.buildAuthPayload(updateDoc);

};




const getMatchUsersFromDB = async (
  user: JwtPayload,
  query: Record<string, unknown>
) => {
  const userId = new Types.ObjectId(user.id);

  // ------------------------------------
  // User filters
  // ------------------------------------

  const userMatchQuery: Record<string, unknown> = {
    status: "active",
    verified: true,
  };

  // Age filter
  if (query.minAge || query.maxAge) {
    userMatchQuery.age = {
      ...(query.minAge !== undefined
        ? { $gte: Number(query.minAge) }
        : {}),

      ...(query.maxAge !== undefined
        ? { $lte: Number(query.maxAge) }
        : {}),
    };
  }

  // Interests filter
  if (query.interests) {
    const interests = Array.isArray(query.interests)
      ? query.interests
      : [query.interests];

    userMatchQuery.interests = {
      $in: interests,
    };
  }

  // Languages filter
  if (query.languages) {
    const languages = Array.isArray(query.languages)
      ? query.languages
      : [query.languages];

    userMatchQuery.languages = {
      $in: languages,
    };
  }

  // ------------------------------------
  // Living location filter
  // ------------------------------------

  if (query.living_address) {
    const { lat, lng } =
      await googleMapHelper.getGeoCodeUsingAddress(
        String(query.living_address)
      );

    userMatchQuery.location = {
      $geoWithin: {
        $centerSphere: [
          [lng, lat],
          50 / 6378.1,
        ],
      },
    };
  }

  // ------------------------------------
  // Trip filters
  // ------------------------------------

  // never suggest yourself, existing friends or anyone blocked (either direction)
  const [friendIds, blocks] = await Promise.all([
    Friends.find({ user: userId }).distinct('friend'),
    Block.find({ $or: [{ blockedBy: userId }, { blocked: userId }] }, { blockedBy: 1, blocked: 1 }).lean(),
  ]);
  const excludedUserIds = [
    userId,
    ...friendIds,
    ...blocks.map(b => (String(b.blockedBy) === String(userId) ? b.blocked : b.blockedBy)),
  ];

  const tripMatchQuery: Record<string, unknown> = {
    status: "active",

    // Don't show current user's trips, friends or blocked users
    user: {
      $nin: excludedUserIds,
    },
  };

  // ------------------------------------
  // Date filters
  // ------------------------------------

  if (query.startDate) {
    tripMatchQuery.start_date = {
      $gte: new Date(String(query.startDate)),
    };
  }

  if (query.endDate) {
    tripMatchQuery.end_date = {
      ...(tripMatchQuery.start_date as object),

      $lte: new Date(String(query.endDate)),
    };
  }

  // ------------------------------------
  // Traveling location
  // ------------------------------------

  if (query.traveling_address) {
    const { lat, lng } =
      await googleMapHelper.getGeoCodeUsingAddress(
        String(query.traveling_address)
      );

    tripMatchQuery.location = {
      $geoWithin: {
        $centerSphere: [
          [lng, lat],
          50 / 6378.1,
        ],
      },
    };
  }

  // ------------------------------------
  // Aggregation
  // ------------------------------------

  const users = await Trip.aggregate([
    // ----------------------------------
    // 1. Filter trips
    // ----------------------------------

    {
      $match: tripMatchQuery,
    },

    // ----------------------------------
    // 2. Exclude users already processed
    // ----------------------------------

    {
      $lookup: {
        from: "matchactions",

        let: {
          tripUserId: "$user",
        },

        pipeline: [
          {
            $match: {
              $expr: {
                $and: [
                  {
                    $eq: ["$user", userId],
                  },
                  {
                    $eq: ["$match_user", "$$tripUserId"],
                  },
                ],
              },
            },
          },

          // We only need to know whether
          // one MatchAction exists
          {
            $limit: 1,
          },
        ],

        as: "existingMatch",
      },
    },

    // ----------------------------------
    // 3. Remove users with MatchAction
    // ----------------------------------

    {
      $match: {
        existingMatch: {
          $size: 0,
        },
      },
    },

    // ----------------------------------
    // 4. Lookup user
    // ----------------------------------

    {
      $lookup: {
        from: "users",

        localField: "user",

        foreignField: "_id",

        as: "user",

        pipeline: [
          {
            $match: userMatchQuery,
          },

          {
            $project: {
              _id: 1,
              name: 1,
              age: 1,
              city: 1,
              country: 1,
              interests: 1,
              languages: 1,
              image: 1,
              bio: 1,
              identity_verified: 1,
            },
          },
        ],
      },
    },

    // ----------------------------------
    // 5. Convert user array to object
    // ----------------------------------

    {
      $unwind: "$user",
    },

    // ----------------------------------
    // 6. Remove duplicate users
    // ----------------------------------

    {
      $group: {
        _id: "$user._id",

        name: {
          $first: "$user.name",
        },

        age: {
          $first: "$user.age",
        },

        city: {
          $first: "$user.city",
        },

        country: {
          $first: "$user.country",
        },

        interests: {
          $first: "$user.interests",
        },

        languages: {
          $first: "$user.languages",
        },

        image: {
          $first: "$user.image",
        },

        bio: {
          $first: "$user.bio",
        },

        traveling_country: {
          $first: "$country",
        },

        traveling_city: {
          $first: "$city",
        },
      },
    },

    // ----------------------------------
    // 7. Return only 5 users
    // ----------------------------------

    {
      $limit: 5,
    },
  ]);

  return users;
};


const getSingleUserDetailsFromDB = async (id: string) => {
  const isExistUser = await User.findById(id, {
    age: 1,
    name: 1,
    city: 1,
    country: 1,
    interests: 1,
    languages: 1,
    image: 1,
    bio: 1,
    gallery: 1,
    identity_verified: 1,
    _id: 1
  }).lean();

  if (!isExistUser) {
    throw new ApiError(StatusCodes.NOT_FOUND, "User doesn't exist!", 'USER_NOT_FOUND');
  }

  const upcomingTrip = await Trip.findOne({
    user: new Types.ObjectId(id),
    start_date: {
      $gte: new Date(),
    },
    status: "active"
  }, { name: 1, start_date: 1, end_date: 1, city: 1, country: 1, cover_image: 1 }).sort({ start_date: 1 }).lean();

  return {
    user: isExistUser,
    upcomingTrip,
  };
};


const createMatchActionToDB = async (payload: IMatchAction) => {
  if (String(payload.user) === String(payload.match_user)) {
    throw new ApiError(StatusCodes.BAD_REQUEST, "You can't match with yourself!");
  }
  const targetUser = await User.findById(payload.match_user, { status: 1 }).lean();
  if (!targetUser || targetUser.status === 'delete') {
    throw new ApiError(StatusCodes.NOT_FOUND, "User doesn't exist!");
  }
  const isExist = await MatchAction.findOne({
    user: payload.user,
    match_user: payload.match_user,
  })
  if (isExist) {
    throw new ApiError(StatusCodes.CONFLICT, "Match action already exist!", 'CONFLICT');
  }
  const result = await (await MatchAction.create(payload)).populate([
    {
      path: "user",
      select: "name image",
    },
    {
      path: "match_user",
      select: "name image",
    },
  ]) as any;

  if (result.type === "Connect") {
    const isAlreadyConnect = await MatchAction.findOne({
      user: payload.match_user,
      match_user: payload.user,
      type: "Connect",
    }).populate([
      {
        path: "user",
        select: "name image",
      },
      {
        path: "match_user",
        select: "name image",
      },
    ]) as any
    if (isAlreadyConnect) {
      const chat: any = await ChatService.createChatToDB([
        new Types.ObjectId(String(payload.user)),
        new Types.ObjectId(String(payload.match_user)),
      ]);
      await Promise.all([
        sendNotifications({
          title: "You got a new match!",
          message: `You and ${isAlreadyConnect?.match_user?.name} have connected!`,
          receiver: [new Types.ObjectId(payload.user)],
          isRead: false,
          filePath: "connect",
          referenceId: isAlreadyConnect._id
        }),
        sendNotifications({
          title: "You got a new match!",
          message: `You and ${isAlreadyConnect?.user?.name} have connected!`,
          receiver: [new Types.ObjectId(payload.match_user)],
          isRead: false,
          filePath: "connect",
          referenceId: isAlreadyConnect._id
        }),
        Friends.create({
          user: payload.user,
          friend: payload.match_user,
        }),
        Friends.create({
          user: payload.match_user,
          friend: payload.user,
        }),
        MatchAction.findOneAndUpdate(
          {
            user: payload.match_user,
            match_user: payload.user,
            type: "Connect",
          },
          {
            $set: {
              status: "accepted",
            },
          }
        ),
        MatchAction.findOneAndUpdate(
          {
            user: payload.user,
            match_user: payload.match_user,
            type: "Connect",
          },
          {
            $set: {
              status: "accepted",
            },
          }
        ),


      ])

      return {
        is_match: true,
        chat_id: chat?._id?.toString() ?? null,
        match_action: { _id: result._id, type: result.type, status: "accepted" },
        matched_user: isAlreadyConnect.user ?? null,
      };
    }

    sendNotifications({
      title: "You got a new connection!",
      message: `${result?.user?.name} sent you a connection request`,
      receiver: [new Types.ObjectId(payload.match_user)],
      isRead: false,
      filePath: "connect",
      referenceId: result._id
    })
  }

  return {
    is_match: false,
    chat_id: null,
    match_action: { _id: result._id, type: result.type, status: result.status },
    matched_user: null,
  };
}

const getAllConnectionRequestsFromDB = async (user: JwtPayload, query: Record<string, any>) => {
  const connQuery = new QueryBuilder(MatchAction.find({ match_user: user.id, type: "Connect", status: "pending" }, { user: 1 }), query).filter().paginate().sort().populate(["user"], {
    user: {
      name: 1,
      image: 1,
      age: 1,
      city: 1,
      country: 1,
    }
  })

  const [data, pagination] = await Promise.all([
    connQuery.modelQuery.lean(),
    connQuery.getPaginationInfo()
  ])

  return { data, pagination };
}

const acceptOrRejectConnectionRequests = async (user: JwtPayload, requestId: string, status: "accepted" | "rejected") => {
  const isExist = await MatchAction.findById(requestId).populate(["user", "match_user"]) as any
  if (!isExist || !isExist.user || !isExist.match_user) {
    throw new ApiError(StatusCodes.NOT_FOUND, "Connection request not found", 'NOT_FOUND')
  }
  if (isExist.match_user._id.toString() !== user.id) {
    throw new ApiError(StatusCodes.FORBIDDEN, "You are not authorized to do this!", 'FORBIDDEN')
  }
  if (isExist.type !== "Connect") {
    throw new ApiError(StatusCodes.BAD_REQUEST, "Invalid request!")
  }

  const isAlreadyConnected = await Friends.findOne({
    $or: [
      {
        user: isExist.user._id,
        friend: isExist.match_user._id,
      },
      {
        user: isExist.match_user._id,
        friend: isExist.user._id,
      }
    ]
  })
  if (isAlreadyConnected) {
    throw new ApiError(StatusCodes.BAD_REQUEST, "You are already connected!")
  }

  if (status == "rejected") {
    const result = await MatchAction.findByIdAndUpdate(requestId, {
      $set: {
        status: "rejected",
      }
    }, {
      new: true,
      runValidators: true
    })

    return {
      message: "Connection request rejected successfully",
      result
    }
  }

  if (status == "accepted") {
    const result = await MatchAction.findByIdAndUpdate(requestId, {
      $set: {
        status: "accepted",
      }
    }, {
      new: true,
      runValidators: true
    })

    Friends.create({
      user: user.id,
      friend: isExist.user._id,
    })
    Friends.create({
      user: isExist.user._id,
      friend: user.id,
    })

    sendNotifications({
      title: "Connection accepted",
      message: `${isExist?.match_user?.name} accepted your connection request`,
      receiver: [new Types.ObjectId(isExist.user._id)],
      isRead: false,
      filePath: "connect",
      referenceId: isExist._id
    })

    return {
      message: "Connection request accepted successfully",
      result
    }

  }




}

const getPagination = (query: Record<string, any>) => {
  const page = Number(query.page) > 0 ? Number(query.page) : 1;
  const limit = Number(query.limit) > 0 ? Number(query.limit) : 10;
  return { page, limit, skip: (page - 1) * limit };
};

const upcomingPublicTripMatch = () => ({
  status: { $in: ['active', 'pending'] },
  is_public: true,
});

// Groups trips by destination (city + country). No pagination here: the
// result is merged with curated destinations and paginated in memory.
const destinationGroupStages = (): any[] => [
  {
    $sort: { createdAt: -1 },
  },
  {
    $group: {
      _id: {
        city: { $toLower: '$city' },
        country: { $toLower: '$country' },
      },
      trip_id: { $first: '$_id' },
      city: { $first: '$city' },
      country: { $first: '$country' },
      cover_image: { $first: '$cover_image' },
      location: { $first: '$location' },
      travelling_users: { $addToSet: '$user' },
      score: { $sum: { $ifNull: ['$preferenceScore', 0] } },
    },
  },
  {
    $addFields: {
      travelling_soon: { $size: '$travelling_users' },
    },
  },
  {
    $sort: { score: -1, travelling_soon: -1 },
  },
  { $limit: 200 },
  {
    $project: {
      _id: '$trip_id',
      city: 1,
      country: 1,
      cover_image: 1,
      travelling_soon: 1,
      location: {
        lat: { $arrayElemAt: ['$location.coordinates', 1] },
        lng: { $arrayElemAt: ['$location.coordinates', 0] },
      },
    },
  },
];

const destinationKey = (city?: string, country?: string) =>
  `${(city || '').trim().toLowerCase()}|${(country || '').trim().toLowerCase()}`;

/**
 * Home feed card. Legacy keys (city, country, cover_image, travelling_soon,
 * location) are kept; name / image / travellersCount are the documented keys.
 */
const buildFeedItems = async (
  tripGroups: any[],
  destinationFilter: Record<string, unknown>,
  page: number,
  limit: number
) => {
  // all curated destinations enrich trip cards; only the flagged ones top the list up
  const allDestinations = await Destination.find({ status: 'active' })
    .select('name slug city country description image rating reviewCount category lat lng travellersCount isTrending isRecommended')
    .sort({ travellersCount: -1 })
    .lean();
  const destinations = allDestinations.filter(d =>
    Object.entries(destinationFilter).every(([key, value]) => (d as any)[key] === value)
  );
  const destinationByKey = new Map(allDestinations.map(d => [destinationKey(d.city, d.country), d]));

  const items: any[] = tripGroups.map(group => {
    const dest = destinationByKey.get(destinationKey(group.city, group.country));
    const image = group.cover_image || dest?.image || null;
    return {
      _id: group._id,
      source: 'trip',
      trip_id: group._id,
      destination_id: dest?._id ?? null,
      name: dest?.name || group.city,
      city: group.city,
      country: group.country,
      image,
      cover_image: image,
      description: dest?.description ?? null,
      rating: dest?.rating ?? null,
      // community size for the destination: curated base count + users with live trips
      travellersCount: (dest?.travellersCount || 0) + group.travelling_soon,
      travelling_soon: group.travelling_soon,
      location: group.location,
    };
  });

  // top up with curated destinations that no trip covers yet
  const covered = new Set(items.map(item => destinationKey(item.city, item.country)));
  for (const dest of destinations) {
    if (covered.has(destinationKey(dest.city, dest.country))) continue;
    items.push({
      _id: dest._id,
      source: 'destination',
      trip_id: null,
      destination_id: dest._id,
      name: dest.name,
      city: dest.city,
      country: dest.country,
      image: dest.image,
      cover_image: dest.image,
      description: dest.description,
      rating: dest.rating,
      travellersCount: dest.travellersCount,
      travelling_soon: dest.travellersCount,
      location: { lat: dest.lat, lng: dest.lng },
    });
  }

  const total = items.length;
  return {
    data: items.slice((page - 1) * limit, page * limit),
    pagination: {
      page,
      limit,
      total,
      totalPage: Math.max(1, Math.ceil(total / limit)),
    },
  };
};

const formatDestinationResult = (result: any[], page: number, limit: number) => {
  const data = result[0]?.data || [];
  const total = result[0]?.totalCount?.[0]?.count || 0;
  return {
    data,
    pagination: {
      page,
      limit,
      total,
      totalPage: Math.max(1, Math.ceil(total / limit)),
    },
  };
};

const getRecommendedPlacesFromDB = async (
  user: JwtPayload,
  query: Record<string, any>
) => {
  const { page, limit } = getPagination(query);
  const userId = new Types.ObjectId(user.id);

  const [currentUser, userTrips] = await Promise.all([
    User.findById(userId).select('interests city country').lean(),
    Trip.find(
      { user: userId, status: { $ne: 'deleted' } },
      { travel_type: 1, looking_for: 1, city: 1, country: 1 }
    ).lean(),
  ]);

  const travelTypes = [
    ...new Set(userTrips.flatMap(trip => trip.travel_type || [])),
  ];
  const lookingFor = [
    ...new Set(userTrips.flatMap(trip => trip.looking_for || [])),
  ];
  const interests = currentUser?.interests || [];
  const preferenceValues = [
    ...new Set([...travelTypes, ...lookingFor, ...interests]),
  ];
  const userDestinations = [
    ...new Set(
      userTrips
        .filter(trip => trip.city && trip.country)
        .map(trip => `${trip.city}|${trip.country}`.toLowerCase())
    ),
  ];

  const matchStage: Record<string, unknown> = {
    ...upcomingPublicTripMatch(),
    user: { $ne: userId },
  };

  if (userDestinations.length) {
    matchStage.$expr = {
      $not: {
        $in: [
          {
            $toLower: {
              $concat: ['$city', '|', '$country'],
            },
          },
          userDestinations,
        ],
      },
    };
  }

  const groups = await Trip.aggregate([
    { $match: matchStage },
    {
      $addFields: {
        preferenceScore: preferenceValues.length
          ? {
              $add: [
                {
                  $size: {
                    $setIntersection: [
                      { $ifNull: ['$travel_type', []] },
                      preferenceValues,
                    ],
                  },
                },
                {
                  $size: {
                    $setIntersection: [
                      { $ifNull: ['$looking_for', []] },
                      preferenceValues,
                    ],
                  },
                },
              ],
            }
          : 0,
      },
    },
    ...destinationGroupStages(),
  ]);

  return buildFeedItems(groups, { isRecommended: true }, page, limit);
};

const getTrendingDestinationsFromDB = async (query: Record<string, any>) => {
  const { page, limit } = getPagination(query);
  const groups = await Trip.aggregate([
    { $match: upcomingPublicTripMatch() },
    { $addFields: { preferenceScore: 0 } },
    ...destinationGroupStages(),
  ]);
  return buildFeedItems(groups, { isTrending: true }, page, limit);
};

const getPopularEventsFromDB = async (query: Record<string, any>) => {
  const { page, limit } = getPagination(query);
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  const eventQuery = new QueryBuilder(
    Event.find({
      status: 'active',
      date: { $gte: today },
    })
      .select(
        '_id title category city country date startTime cover_image total_joined max_joiners'
      )
      .sort({ total_joined: -1, date: 1 }),
    query
  )
    .filter()
    .paginate();

  let [events, pagination] = await Promise.all([
    eventQuery.modelQuery.lean(),
    eventQuery.getPaginationInfo(),
  ]);

  events = await Promise.all(
    events.map(async (event: any) => {
      const going_users = (
        await JoinEvent.find({ event: event._id }, { user: 1 })
          .populate('user', 'name image')
          .limit(3)
          .lean()
      ).map((joinEvent: any) => joinEvent.user);
      return {
        ...event,
        going_users,
      };
    })
  );

  return {
    data: events,
    pagination: {
      ...pagination,
      page,
      limit,
    },
  };
};

const getRecentTravelersFromDB = async (
  user: JwtPayload,
  query: Record<string, any>
) => {
  const { page, limit, skip } = getPagination(query);
  const userId = new Types.ObjectId(user.id);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const blocks = await Block.find(
    { $or: [{ blockedBy: userId }, { blocked: userId }] },
    { blockedBy: 1, blocked: 1 }
  ).lean();
  const hiddenUserIds = [
    userId,
    ...blocks.map(b => (String(b.blockedBy) === String(userId) ? b.blocked : b.blockedBy)),
  ];

  const result = await Trip.aggregate([
    {
      $match: {
        ...upcomingPublicTripMatch(),
        user: { $nin: hiddenUserIds },
        $or: [
          { start_date: { $gte: today } },
          // { end_date: { $gte: today } },
          // { start_date: { $exists: false } },
          // { start_date: null },
        ],
      },
    },
    { $sort: { createdAt: -1 } },
    {
      $group: {
        _id: '$user',
        trip: { $first: '$$ROOT' },
      },
    },
    { $sort: { 'trip.createdAt': -1 } },
    {
      $lookup: {
        from: 'matchactions',
        let: { travelerId: '$_id' },
        pipeline: [
          {
            $match: {
              $expr: {
                $and: [
                  { $eq: ['$user', userId] },
                  { $eq: ['$match_user', '$$travelerId'] },
                ],
              },
            },
          },
          { $limit: 1 },
        ],
        as: 'existingMatch',
      },
    },
    {
      $match: { existingMatch: { $size: 0 } },
    },
    {
      $lookup: {
        from: 'users',
        localField: '_id',
        foreignField: '_id',
        as: 'user',
        pipeline: [
          {
            $match: {
              status: 'active',
              verified: true,
              show_up_coming_trips: { $ne: false },
            },
          },
          {
            $project: {
              _id: 1,
              name: 1,
              image: 1,
              city: 1,
              country: 1,
              identity_verified: 1,
            },
          },
        ],
      },
    },
    { $unwind: '$user' },
    {
      $facet: {
        data: [
          { $skip: skip },
          { $limit: limit },
          {
            $project: {
              _id: '$user._id',
              name: '$user.name',
              image: '$user.image',
              avatar: '$user.image',
              identity_verified: { $ifNull: ['$user.identity_verified', false] },
              destination: {
                $trim: {
                  input: {
                    $concat: [
                      { $ifNull: ['$trip.city', ''] },
                      ', ',
                      { $ifNull: ['$trip.country', ''] },
                    ],
                  },
                  chars: ', ',
                },
              },
              date: '$trip.start_date',
              from_city: '$user.city',
              from_country: '$user.country',
              to_city: '$trip.city',
              to_country: '$trip.country',
              trip_id: '$trip._id',
              start_date: '$trip.start_date',
              end_date: '$trip.end_date',
              createdAt: '$trip.createdAt',
            },
          },
        ],
        totalCount: [{ $count: 'count' }],
      },
    },
  ]);

  return formatDestinationResult(result, page, limit);
};

// ---------- notification settings ----------
const DEFAULT_NOTIFICATION_SETTINGS = {
  all_notifications: true,
  matches: true,
  messages: true,
  events: true,
  offer_and_updates: true,
  email_notifications: true,
};

const getNotificationSettingsFromDB = async (user: JwtPayload) => {
  const found = await User.findById(user.id).select('notifications_settings').lean();
  if (!found) {
    throw new ApiError(StatusCodes.NOT_FOUND, "User doesn't exist!", 'USER_NOT_FOUND');
  }
  return { ...DEFAULT_NOTIFICATION_SETTINGS, ...(found.notifications_settings || {}) };
};
const NOTIFICATION_SETTING_KEYS = [
  'all_notifications',
  'matches',
  'messages',
  'events',
  'offer_and_updates',
  'email_notifications',
];

// aliases used by the mobile client
const NOTIFICATION_SETTING_ALIASES: Record<string, string> = {
  push_notifications: 'all_notifications',
  match_alerts: 'matches',
};

const updateNotificationSettingsToDB = async (
  user: JwtPayload,
  payload: Record<string, unknown>
) => {
  const $set: Record<string, boolean> = {};
  for (const [rawKey, value] of Object.entries(payload || {})) {
    const key = NOTIFICATION_SETTING_ALIASES[rawKey] ?? rawKey;
    if (NOTIFICATION_SETTING_KEYS.includes(key) && typeof value === 'boolean') {
      $set[`notifications_settings.${key}`] = value;
    }
  }
  if (!Object.keys($set).length) {
    throw new ApiError(StatusCodes.BAD_REQUEST, 'No valid notification settings provided');
  }

  const updated = await User.findByIdAndUpdate(user.id, { $set }, { new: true })
    .select('notifications_settings')
    .lean();
  if (!updated) {
    throw new ApiError(StatusCodes.NOT_FOUND, "User doesn't exist!", 'USER_NOT_FOUND');
  }
  return { ...DEFAULT_NOTIFICATION_SETTINGS, ...(updated.notifications_settings || {}) };
};

// ---------- account deletion ----------
const deleteAccountFromDB = async (user: JwtPayload, password?: string) => {
  const isExistUser = await User.findById(user.id).select('+password');
  if (!isExistUser || isExistUser.status === 'delete') {
    throw new ApiError(StatusCodes.NOT_FOUND, "User doesn't exist!");
  }
  if (password && !(await User.isMatchPassword(password, isExistUser.password))) {
    throw new ApiError(StatusCodes.BAD_REQUEST, 'Password is incorrect!');
  }

  const userId = isExistUser._id;
  const files = [isExistUser.image, ...(isExistUser.gallery || [])].filter(
    (f): f is string => !!f && !/^https?:\/\//.test(f)
  );

  // Soft delete + anonymize personal data. Freeing the email lets the person
  // register again later; the record is kept for referential integrity.
  await User.updateOne(
    { _id: userId },
    {
      $set: {
        status: 'delete',
        email: `deleted_${userId}_${Date.now()}@deleted.invalid`,
        name: 'Deleted User',
        image: 'https://i.ibb.co/z5YHLV9/profile.png',
        gallery: [],
        bio: null,
        contact: null,
        city: null,
        country: null,
        date_of_birth: null,
        age: null,
        interests: [],
        languages: [],
        allow_match_suggestions: false,
        allow_all_events_invitations: false,
      },
      $unset: { location: 1 },
    }
  );

  const joined = await JoinEvent.find({ user: userId }, { event: 1 }).lean();
  await Promise.all([
    Friends.deleteMany({ $or: [{ user: userId }, { friend: userId }] }),
    MatchAction.deleteMany({ $or: [{ user: userId }, { match_user: userId }] }),
    JoinEvent.deleteMany({ user: userId }),
    joined.length
      ? Event.updateMany(
          { _id: { $in: joined.map(j => j.event) }, total_joined: { $gt: 0 } },
          { $inc: { total_joined: -1 } }
        )
      : Promise.resolve(),
    Trip.updateMany({ user: userId }, { $set: { status: 'deleted' } }),
    Event.updateMany({ author: userId }, { $set: { status: 'deleted' } }),
  ]);

  files.forEach(file => {
    try {
      unlinkFile(file);
    } catch {
      /* ignore missing files */
    }
  });

  return null;
};

// ---------- friends & blocking ----------
const PUBLIC_USER_FIELDS = 'name image age city country identity_verified';

const getFriendsFromDB = async (user: JwtPayload, query: Record<string, any>) => {
  const friendQuery = new QueryBuilder(
    Friends.find({ user: user.id }, { friend: 1, createdAt: 1 }),
    query
  )
    .sort()
    .paginate()
    .populate(['friend'], { friend: PUBLIC_USER_FIELDS });

  const [data, pagination, pendingRequests] = await Promise.all([
    friendQuery.modelQuery.lean(),
    friendQuery.getPaginationInfo(),
    MatchAction.countDocuments({ match_user: user.id, type: 'Connect', status: 'pending' }),
  ]);

  return {
    data: (data as any[]).filter(item => item.friend),
    pagination,
    pendingRequests,
  };
};

const getBlockedMembersFromDB = async (user: JwtPayload, query: Record<string, any>) => {
  const blockQuery = new QueryBuilder(
    Block.find({ blockedBy: user.id }, { blocked: 1, chatId: 1, createdAt: 1 }),
    query
  )
    .sort()
    .paginate()
    .populate(['blocked'], { blocked: PUBLIC_USER_FIELDS });

  const [data, pagination] = await Promise.all([
    blockQuery.modelQuery.lean(),
    blockQuery.getPaginationInfo(),
  ]);

  return {
    data: (data as any[]).filter(item => item.blocked),
    pagination,
  };
};

// Toggles block/unblock. Blocking is stored per chat, so a chat is created if needed.
const toggleBlockUserToDB = async (user: JwtPayload, targetId: string) => {
  if (user.id === targetId) {
    throw new ApiError(StatusCodes.BAD_REQUEST, "You can't block yourself!");
  }
  const target = await User.findById(targetId, { _id: 1 }).lean();
  if (!target) {
    throw new ApiError(StatusCodes.NOT_FOUND, "User doesn't exist!", 'USER_NOT_FOUND');
  }

  const existing = await Block.findOne({ blockedBy: user.id, blocked: targetId });
  if (existing) {
    await Block.deleteOne({ _id: existing._id });
    return { message: 'User unblocked successfully', is_blocked: false };
  }

  const chat: any = await ChatService.createChatToDB([
    new Types.ObjectId(user.id),
    new Types.ObjectId(targetId),
  ]);
  await Block.create({ chatId: chat._id, blockedBy: user.id, blocked: targetId });
  return { message: 'User blocked successfully', is_blocked: true };
};

export const UserService = {
  getNotificationSettingsFromDB,
  updateNotificationSettingsToDB,
  deleteAccountFromDB,
  getFriendsFromDB,
  getBlockedMembersFromDB,
  toggleBlockUserToDB,
  createUserToDB,
  getUserProfileFromDB,
  deleteGalleryPhotoFromDB,
  updateProfileToDB,
  completeOnboardingToDB,
  getMatchUsersFromDB,
  getSingleUserDetailsFromDB,
  createMatchActionToDB,
  getAllConnectionRequestsFromDB,
  acceptOrRejectConnectionRequests,
  getRecommendedPlacesFromDB,
  getTrendingDestinationsFromDB,
  getPopularEventsFromDB,
  getRecentTravelersFromDB,
};
