import { NextFunction, Request, Response } from 'express';
import { StatusCodes } from 'http-status-codes';
import catchAsync from '../../../shared/catchAsync';
import {
  getMultipleFilesPath,
  getSingleFilePath,
} from '../../../shared/getFilePath';
import sendResponse from '../../../shared/sendResponse';
import { UserService } from './user.service';
import ApiError from '../../../errors/ApiError';
import { jwtHelper } from '../../../helpers/jwtHelper';
import config from '../../../config';
import { Secret } from 'jsonwebtoken';

const createUser = catchAsync(
  async (req: Request, res: Response, next: NextFunction) => {
    const { ...userData } = req.body;
    const result = await UserService.createUserToDB(userData);

    sendResponse(res, {
      success: true,
      statusCode: StatusCodes.OK,
      message: 'User created successfully',
      data: result,
    });
  },
);

const getUserProfile = catchAsync(async (req: Request, res: Response) => {
  const user = req.user;
  const result = await UserService.getUserProfileFromDB(user);

  sendResponse(res, {
    success: true,
    statusCode: StatusCodes.OK,
    message: 'Profile data retrieved successfully',
    data: result,
  });
});

//update profile
const updateProfile = catchAsync(
  async (req: Request, res: Response, next: NextFunction) => {
    const user = req.user;
    // files decide image / new gallery photos; JSON can never set file paths
    const result = await UserService.updateProfileToDB(user, req.body, {
      image: getSingleFilePath(req.files, 'image'),
      gallery: getMultipleFilesPath(req.files, 'gallery'),
    });

    sendResponse(res, {
      success: true,
      statusCode: StatusCodes.OK,
      message: 'Profile updated successfully',
      data: result,
    });
  },
);

const deleteGalleryPhoto = catchAsync(async (req: Request, res: Response) => {
  const result = await UserService.deleteGalleryPhotoFromDB(req.user, req.body.image);
  sendResponse(res, {
    success: true,
    statusCode: StatusCodes.OK,
    message: 'Photo removed from your gallery',
    data: result,
  });
});

const uploadFile = catchAsync(async (req: Request, res: Response) => {
  const file = getSingleFilePath(req.files, 'image');
  return sendResponse(res, {
    success: true,
    statusCode: StatusCodes.OK,
    message: 'File uploaded successfully',
    data: file,
  });
});

const completeOnboarding = catchAsync(async (req: Request, res: Response) => {
  // the access token proves ownership: it must belong to :id
  if (String(req.user?.id) !== String(req.params.id)) {
    throw new ApiError(
      StatusCodes.FORBIDDEN,
      "You can only complete your own onboarding",
      'FORBIDDEN',
    );
  }

  const payload = req.body;
  payload.gallery = getMultipleFilesPath(req.files, 'gallery') || [];

  const result = await UserService.completeOnboardingToDB(
    req.params.id as string,
    payload,
  );
  return sendResponse(res, {
    success: true,
    statusCode: StatusCodes.OK,
    message: 'Onboarding completed successfully',
    data: result,
  });
});

const getMatchUsers = catchAsync(async (req: Request, res: Response) => {
  const user = req.user;
  const result = await UserService.getMatchUsersFromDB(user, req.query);
  return sendResponse(res, {
    success: true,
    statusCode: StatusCodes.OK,
    message: 'Match users retrieved successfully',
    data: result,
  });
});

const getSingleUserDetails = catchAsync(async (req: Request, res: Response) => {
  const result = await UserService.getSingleUserDetailsFromDB(
    req.params.id as string,
  );
  return sendResponse(res, {
    success: true,
    statusCode: StatusCodes.OK,
    message: 'User details retrieved successfully',
    data: result,
  });
});

const createMatchAction = catchAsync(async (req: Request, res: Response) => {
  const user = req.user;
  req.body.user = user.id;
  req.body.match_user = req.params.id as string;
  const result = await UserService.createMatchActionToDB(req.body);
  return sendResponse(res, {
    success: true,
    statusCode: StatusCodes.OK,
    message: result.is_match ? "It's a match!" : 'Match action created successfully',
    data: result,
  });
});

const getNotificationSettings = catchAsync(
  async (req: Request, res: Response) => {
    const result = await UserService.getNotificationSettingsFromDB(req.user);
    return sendResponse(res, {
      success: true,
      statusCode: StatusCodes.OK,
      message: 'Notification settings retrieved successfully',
      data: result,
    });
  },
);

const updateNotificationSettings = catchAsync(
  async (req: Request, res: Response) => {
    const result = await UserService.updateNotificationSettingsToDB(
      req.user,
      req.body,
    );
    return sendResponse(res, {
      success: true,
      statusCode: StatusCodes.OK,
      message: 'Notification settings updated successfully',
      data: result,
    });
  },
);

const deleteAccount = catchAsync(async (req: Request, res: Response) => {
  await UserService.deleteAccountFromDB(req.user, req.body?.password);
  return sendResponse(res, {
    success: true,
    statusCode: StatusCodes.OK,
    message: 'Account deleted successfully',
    data: null,
  });
});

const getFriends = catchAsync(async (req: Request, res: Response) => {
  const result = await UserService.getFriendsFromDB(req.user, req.query);
  return sendResponse(res, {
    success: true,
    statusCode: StatusCodes.OK,
    message: 'Friends retrieved successfully',
    data: result.data,
    pagination: result.pagination,
    meta: { pendingRequests: result.pendingRequests },
  });
});

const getBlockedMembers = catchAsync(async (req: Request, res: Response) => {
  const result = await UserService.getBlockedMembersFromDB(req.user, req.query);
  return sendResponse(res, {
    success: true,
    statusCode: StatusCodes.OK,
    message: 'Blocked members retrieved successfully',
    data: result.data,
    pagination: result.pagination,
  });
});

const toggleBlockUser = catchAsync(async (req: Request, res: Response) => {
  const result = await UserService.toggleBlockUserToDB(
    req.user,
    req.params.id as string,
  );
  return sendResponse(res, {
    success: true,
    statusCode: StatusCodes.OK,
    message: result.message,
    data: { is_blocked: result.is_blocked },
  });
});

const getAllConnectionRequests = catchAsync(
  async (req: Request, res: Response) => {
    const user = req.user;
    const result = await UserService.getAllConnectionRequestsFromDB(
      user,
      req.query,
    );
    return sendResponse(res, {
      success: true,
      statusCode: StatusCodes.OK,
      message: 'Connection requests retrieved successfully',
      data: result.data,
      pagination: result.pagination,
    });
  },
);

const acceptOrRejectConnectionRequests = catchAsync(
  async (req: Request, res: Response) => {
    const user = req.user;
    const result = await UserService.acceptOrRejectConnectionRequests(
      user,
      req.params.id as string,
      req.body.status,
    );
    return sendResponse(res, {
      success: true,
      statusCode: StatusCodes.OK,
      message: result?.message,
      data: result?.result,
    });
  },
);

const getRecommendedPlaces = catchAsync(async (req: Request, res: Response) => {
  const result = await UserService.getRecommendedPlacesFromDB(
    req.user,
    req.query,
  );
  return sendResponse(res, {
    success: true,
    statusCode: StatusCodes.OK,
    message: 'Recommended places retrieved successfully',
    data: result.data,
    pagination: result.pagination,
  });
});

const getTrendingDestinations = catchAsync(
  async (req: Request, res: Response) => {
    const result = await UserService.getTrendingDestinationsFromDB(req.query);
    return sendResponse(res, {
      success: true,
      statusCode: StatusCodes.OK,
      message: 'Trending destinations retrieved successfully',
      data: result.data,
      pagination: result.pagination,
    });
  },
);

const getPopularEvents = catchAsync(async (req: Request, res: Response) => {
  const result = await UserService.getPopularEventsFromDB(req.query);
  return sendResponse(res, {
    success: true,
    statusCode: StatusCodes.OK,
    message: 'Popular events retrieved successfully',
    data: result.data,
    pagination: result.pagination,
  });
});

const getRecentTravelers = catchAsync(async (req: Request, res: Response) => {
  const result = await UserService.getRecentTravelersFromDB(
    req.user,
    req.query,
  );
  return sendResponse(res, {
    success: true,
    statusCode: StatusCodes.OK,
    message: 'Recent travelers retrieved successfully',
    data: result.data,
    pagination: result.pagination,
  });
});

export const UserController = {
  getNotificationSettings,
  updateNotificationSettings,
  deleteAccount,
  getFriends,
  getBlockedMembers,
  toggleBlockUser,
  createUser,
  getUserProfile,
  updateProfile,
  deleteGalleryPhoto,
  uploadFile,
  completeOnboarding,
  getMatchUsers,
  getSingleUserDetails,
  createMatchAction,
  getAllConnectionRequests,
  acceptOrRejectConnectionRequests,
  getRecommendedPlaces,
  getTrendingDestinations,
  getPopularEvents,
  getRecentTravelers,
};
