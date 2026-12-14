import { StatusCodes } from 'http-status-codes';
import ApiError from '../../../errors/ApiError';
import { googleMapHelper } from '../../../helpers/googleMapHelper';
import unlinkFile from '../../../shared/unlinkFile';
import QueryBuilder from '../../builder/QueryBuilder';
import { IDeal } from './deal.interface';
import { Deal } from './deal.model';

/** Adds the documented aliases: discount, partner, validUntil. */
export const toClientDeal = (deal: any) => {
  if (!deal) return deal;
  const doc = typeof deal.toObject === 'function' ? deal.toObject() : deal;
  return {
    ...doc,
    discount: doc.discount_percent ?? null,
    partner: doc.partner ?? null,
    validUntil: doc.valid_until ?? null,
  };
};

const setLocationFromAddress = async (payload: Partial<IDeal>) => {
  if (!payload.address) return payload;

  const { lat, lng } = await googleMapHelper.getGeoCodeUsingAddress(
    payload.address
  );
  payload.location = {
    type: 'Point',
    coordinates: [lng, lat],
  };
  return payload;
};

const createDealToDB = async (payload: Partial<IDeal>) => {
  if (!payload.image) {
    throw new ApiError(StatusCodes.BAD_REQUEST, 'Image is required');
  }

  await setLocationFromAddress(payload);
  const deal = await Deal.create(payload);
  if (!deal) {
    throw new ApiError(StatusCodes.BAD_REQUEST, 'Failed to create deal');
  }
  return deal;
};

const updateDealToDB = async (id: string, payload: Partial<IDeal>) => {
  const existing = await Deal.findById(id);
  if (!existing || existing.status === 'deleted') {
    throw new ApiError(StatusCodes.NOT_FOUND, 'Deal not found');
  }

  if (payload.address && payload.address !== existing.address) {
    await setLocationFromAddress(payload);
  }

  if (payload.image && existing.image && payload.image !== existing.image) {
    unlinkFile(existing.image);
  }

  const deal = await Deal.findByIdAndUpdate(id, payload, {
    new: true,
    runValidators: true,
  });
  return deal;
};

const deleteDealFromDB = async (id: string) => {
  const deal = await Deal.findByIdAndUpdate(
    id,
    { $set: { status: 'deleted' } },
    { new: true }
  );
  if (!deal) {
    throw new ApiError(StatusCodes.NOT_FOUND, 'Deal not found');
  }
  return deal;
};

const getAllDealsFromDB = async (query: Record<string, any>) => {
  const dealQuery = new QueryBuilder(
    Deal.find({ status: { $ne: 'deleted' } }),
    query
  )
    .search(['title', 'description', 'address', 'coupon_code'])
    .filter()
    .sort()
    .paginate();

  const [deals, pagination] = await Promise.all([
    dealQuery.modelQuery.lean(),
    dealQuery.getPaginationInfo(),
  ]);

  return { deals: deals.map(toClientDeal), pagination };
};

const getDealByIdFromDB = async (id: string) => {
  const deal = await Deal.findOne({ _id: id, status: { $ne: 'deleted' } }).lean();
  if (!deal) {
    throw new ApiError(StatusCodes.NOT_FOUND, 'Deal not found', 'NOT_FOUND');
  }
  return toClientDeal(deal);
};

export const DealServices = {
  createDealToDB,
  updateDealToDB,
  deleteDealFromDB,
  getAllDealsFromDB,
  getDealByIdFromDB,
};
