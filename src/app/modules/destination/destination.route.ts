import express, { Request, Response } from 'express';
import { StatusCodes } from 'http-status-codes';
import { z } from 'zod';
import { USER_ROLES } from '../../../enums/user';
import ApiError from '../../../errors/ApiError';
import catchAsync from '../../../shared/catchAsync';
import sendResponse from '../../../shared/sendResponse';
import auth from '../../middlewares/auth';
import validateRequest from '../../middlewares/validateRequest';
import { Destination } from './destination.model';

const router = express.Router();

const listQuerySchema = z.object({
  query: z.object({
    page: z.coerce.number().min(1).optional(),
    limit: z.coerce.number().min(1).max(50).optional(),
    searchTerm: z.string().optional(),
    category: z.enum(['cafes', 'restaurants', 'hotels', 'attractions']).optional(),
    trending: z.enum(['true', 'false']).optional(),
    recommended: z.enum(['true', 'false']).optional(),
  }),
});

const PUBLIC_FIELDS =
  'name slug city country description image images rating reviewCount category lat lng travellersCount isTrending isRecommended';

// GET /destination — curated destinations (paginated)
router.get(
  '/',
  auth(USER_ROLES.USER, USER_ROLES.ADMIN, USER_ROLES.SUPER_ADMIN),
  validateRequest(listQuerySchema),
  catchAsync(async (req: Request, res: Response) => {
    const page = Number(req.query.page) || 1;
    const limit = Number(req.query.limit) || 12;
    const filter: Record<string, unknown> = { status: 'active' };
    if (req.query.category) filter.category = req.query.category;
    if (req.query.trending) filter.isTrending = req.query.trending === 'true';
    if (req.query.recommended) filter.isRecommended = req.query.recommended === 'true';
    if (req.query.searchTerm) {
      const rx = { $regex: String(req.query.searchTerm).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), $options: 'i' };
      filter.$or = [{ name: rx }, { city: rx }, { country: rx }];
    }
    const [data, total] = await Promise.all([
      Destination.find(filter)
        .select(PUBLIC_FIELDS)
        .sort({ travellersCount: -1, name: 1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      Destination.countDocuments(filter),
    ]);
    sendResponse(res, {
      success: true,
      statusCode: StatusCodes.OK,
      message: 'Destinations retrieved successfully',
      data,
      pagination: { page, limit, total, totalPage: Math.max(1, Math.ceil(total / limit)) },
    });
  })
);

// GET /destination/:id — accepts the ObjectId or the slug (e.g. "paris-france")
router.get(
  '/:idOrSlug',
  auth(USER_ROLES.USER, USER_ROLES.ADMIN, USER_ROLES.SUPER_ADMIN),
  catchAsync(async (req: Request, res: Response) => {
    const { idOrSlug } = req.params;
    const filter = /^[a-f0-9]{24}$/i.test(idOrSlug) ? { _id: idOrSlug } : { slug: idOrSlug };
    const destination = await Destination.findOne({ ...filter, status: 'active' })
      .select(PUBLIC_FIELDS)
      .lean();
    if (!destination) {
      throw new ApiError(StatusCodes.NOT_FOUND, 'Destination not found', 'NOT_FOUND');
    }
    sendResponse(res, {
      success: true,
      statusCode: StatusCodes.OK,
      message: 'Destination retrieved successfully',
      data: destination,
    });
  })
);

export const DestinationRoutes = router;
