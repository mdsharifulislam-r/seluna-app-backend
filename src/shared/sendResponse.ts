import { Response } from 'express';

type IPagination = {
  page: number;
  limit: number;
  totalPage: number;
  total: number;
  [key: string]: unknown;
};

type IData<T> = {
  success: boolean;
  statusCode: number;
  message?: string;
  pagination?: IPagination;
  data?: T;
  /** extra fields merged into `meta` (e.g. pendingRequests, unreadCount) */
  meta?: Record<string, unknown>;
};

const sendResponse = <T>(res: Response, data: IData<T>) => {
  const meta =
    data.pagination || data.meta
      ? { ...(data.pagination || {}), ...(data.meta || {}) }
      : undefined;
  const resData = {
    success: data.success,
    message: data.message,
    // `pagination` is kept for backwards compatibility; `meta` carries the same
    // values (plus any extras) and is the documented key going forward.
    pagination: data.pagination,
    meta,
    data: data.data,
  };
  res.status(data.statusCode).json(resData);
};

export default sendResponse;
