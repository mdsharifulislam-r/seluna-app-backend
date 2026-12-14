import { NextFunction, Request, Response } from 'express';
import { Secret } from 'jsonwebtoken';
import config from '../../config';
import { jwtHelper } from '../../helpers/jwtHelper';

const tempAuth = () => async (req: Request, res: Response, next: NextFunction) => {
  try {
    const tokenWithBearer = req.headers.authorization;

    if (tokenWithBearer && tokenWithBearer.startsWith('Bearer')) {
      const token = tokenWithBearer.split(' ')[1];
      if (token && token !== 'null') {
        req.user = jwtHelper.verifyToken(
          token,
          config.jwt.jwt_secret as Secret
        );
      }
    }
    next();
  } catch {
    next();
  }
};

export default tempAuth;
