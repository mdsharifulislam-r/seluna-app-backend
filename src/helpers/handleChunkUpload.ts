import { NextFunction, Request, Response } from 'express';
import fs from 'fs';
import multer from 'multer';
import path from 'path';
import { StatusCodes } from 'http-status-codes';
import ApiError from '../errors/ApiError';

const tmpDir = path.join(process.cwd(), 'uploads', 'tmp');
const videoDir = path.join(process.cwd(), 'uploads', 'video');

const chunkUpload = multer({
  dest: tmpDir,
  limits: { fileSize: 20 * 1024 * 1024 },
}).single('chunk');

/**
 * POST /api/v1/upload/chunk (auth required) — multipart:
 *   chunk (file), originalname, chunkIndex, totalChunks
 * Previously `req.file` was always undefined (no multer) and the handler threw
 * outside Express' error handling, crashing the process.
 */
export const handleChunkUpload = (req: Request, res: Response, next: NextFunction) => {
  chunkUpload(req, res, (uploadError?: unknown) => {
    try {
      if (uploadError) return next(uploadError);
      const chunk = req.file;
      if (!chunk) {
        throw new ApiError(StatusCodes.BAD_REQUEST, 'No chunk received (multipart field "chunk")', 'VALIDATION_ERROR');
      }
      const { chunkIndex, totalChunks } = req.body || {};
      // path.basename prevents writing outside uploads/video
      const safeName = path.basename(String(req.body?.originalname || '')).replace(/[^\w.\-]/g, '_');
      if (!safeName || safeName.startsWith('.')) {
        fs.unlink(chunk.path, () => undefined);
        throw new ApiError(StatusCodes.BAD_REQUEST, 'originalname is required', 'VALIDATION_ERROR');
      }

      fs.mkdirSync(videoDir, { recursive: true });
      const filePath = path.join(videoDir, safeName);
      fs.appendFileSync(filePath, fs.readFileSync(chunk.path));
      fs.unlinkSync(chunk.path);

      if (Number(chunkIndex) + 1 === Number(totalChunks)) {
        return res.json({ success: true, message: 'Upload complete', data: `/video/${safeName}` });
      }
      return res.json({ success: true, status: 'chunkReceived', message: 'Chunk received!' });
    } catch (error) {
      next(error);
    }
  });
};
