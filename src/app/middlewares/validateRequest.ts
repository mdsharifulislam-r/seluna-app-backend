import { NextFunction, Request, Response } from 'express';
import { AnyZodObject, ZodEffects } from 'zod';

type Options = {
  /** replace req.body with the parsed (coerced / stripped) body */
  assignBody?: boolean;
};

const validateRequest =
  (schema: AnyZodObject | ZodEffects<AnyZodObject>, options: Options = {}) =>
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const parsed: any = await schema.parseAsync({
        body: req.body ?? {},
        params: req.params,
        query: req.query,
        cookies: req.cookies,
      });
      if (options.assignBody && parsed?.body) {
        req.body = parsed.body;
      }
      next();
    } catch (error) {
      next(error);
    }
  };

export default validateRequest;
