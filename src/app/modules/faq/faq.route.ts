import express, { Request, Response } from 'express';
import { StatusCodes } from 'http-status-codes';
import { Model, Schema, model } from 'mongoose';
import { z } from 'zod';
import { USER_ROLES } from '../../../enums/user';
import ApiError from '../../../errors/ApiError';
import catchAsync from '../../../shared/catchAsync';
import sendResponse from '../../../shared/sendResponse';
import auth from '../../middlewares/auth';
import validateRequest from '../../middlewares/validateRequest';
import { objectIdParam } from '../../middlewares/validateObjectId';

// ---------- model ----------
export type IFaq = {
  question: string;
  answer: string;
  category: string;
  order: number;
  status: 'active' | 'deleted';
  isSeed?: boolean;
};

const faqSchema = new Schema<IFaq, Model<IFaq>>(
  {
    question: { type: String, required: true },
    answer: { type: String, required: true },
    category: { type: String, default: 'general' },
    order: { type: Number, default: 0 },
    status: { type: String, enum: ['active', 'deleted'], default: 'active' },
    isSeed: { type: Boolean, select: false },
  },
  { timestamps: true }
);

export const Faq = model<IFaq, Model<IFaq>>('Faq', faqSchema);

// ---------- routes ----------
const router = express.Router();
router.param('id', objectIdParam());

const faqBody = z.object({
  question: z.string({ required_error: 'Question is required' }).trim().min(1),
  answer: z.string({ required_error: 'Answer is required' }).trim().min(1),
  category: z.string().trim().optional(),
  order: z.coerce.number().optional(),
});

// GET /faq — public, ordered list (Help & Support screen)
router.get(
  '/',
  catchAsync(async (req: Request, res: Response) => {
    const filter: Record<string, unknown> = { status: 'active' };
    if (typeof req.query.category === 'string') filter.category = req.query.category;
    const data = await Faq.find(filter)
      .select('question answer category order')
      .sort({ order: 1, createdAt: 1 })
      .lean();
    sendResponse(res, {
      success: true,
      statusCode: StatusCodes.OK,
      message: 'FAQs retrieved successfully',
      data,
      meta: {
        support: {
          // public support address only; never fall back to the SMTP sender
          email: process.env.EMAIL_SUPPORT?.trim() || null,
          responseTime: 'within 24 hours',
        },
      },
    });
  })
);

// admin CRUD
router.post(
  '/',
  auth(USER_ROLES.ADMIN, USER_ROLES.SUPER_ADMIN),
  validateRequest(z.object({ body: faqBody }), { assignBody: true }),
  catchAsync(async (req: Request, res: Response) => {
    const faq = await Faq.create(req.body);
    sendResponse(res, {
      success: true,
      statusCode: StatusCodes.CREATED,
      message: 'FAQ created successfully',
      data: faq,
    });
  })
);

router
  .route('/:id')
  .patch(
    auth(USER_ROLES.ADMIN, USER_ROLES.SUPER_ADMIN),
    validateRequest(z.object({ body: faqBody.partial() }), { assignBody: true }),
    catchAsync(async (req: Request, res: Response) => {
      const faq = await Faq.findByIdAndUpdate(req.params.id, req.body, { new: true });
      if (!faq) throw new ApiError(StatusCodes.NOT_FOUND, 'FAQ not found', 'NOT_FOUND');
      sendResponse(res, {
        success: true,
        statusCode: StatusCodes.OK,
        message: 'FAQ updated successfully',
        data: faq,
      });
    })
  )
  .delete(
    auth(USER_ROLES.ADMIN, USER_ROLES.SUPER_ADMIN),
    catchAsync(async (req: Request, res: Response) => {
      const faq = await Faq.findByIdAndUpdate(req.params.id, { status: 'deleted' }, { new: true });
      if (!faq) throw new ApiError(StatusCodes.NOT_FOUND, 'FAQ not found', 'NOT_FOUND');
      sendResponse(res, {
        success: true,
        statusCode: StatusCodes.OK,
        message: 'FAQ deleted successfully',
        data: null,
      });
    })
  );

export const FaqRoutes = router;
