import { Request } from 'express';
import fs from 'fs';
import { StatusCodes } from 'http-status-codes';
import multer, { FileFilterCallback } from 'multer';
import path from 'path';
import ApiError from '../../errors/ApiError';

interface FileUpload {
  name: string;
  type?: string[];
  maxCount?: number;
}

const fileUploadHandler = (customFile: FileUpload[] = []) => {
  const fileTypeArray: Required<FileUpload>[] = [
    {
      name: 'image',
      type: ['image/jpeg', 'image/png', 'image/jpg', 'image/webp', 'image/heic'],
      maxCount: 3,
    },
    {
      name: 'media',
      type: [
        'video/mp4',
        'video/ogg',
        'video/webm',
        'audio/mpeg',
        'audio/ogg',
        'audio/webm',
        'audio/wav',
      ],
      maxCount: 3,
    },
    {
      name: 'doc',
      type: ['application/pdf'],
      maxCount: 3,
    },
  ];

  // merge custom config (a custom entry replaces a default with the same name,
  // e.g. { name: 'image', maxCount: 1 })
  if (customFile.length) {
    for (const el of customFile) {
      const existing = fileTypeArray.find(f => f.name === el.name);
      const entry = {
        name: el.name,
        // custom fields (e.g. gallery) accept images unless types are given
        type: el.type?.length
          ? el.type
          : existing?.type ?? ['image/jpeg', 'image/png', 'image/jpg', 'image/webp', 'image/heic'],
        maxCount: el.maxCount ?? existing?.maxCount ?? 3,
      };
      if (existing) Object.assign(existing, entry);
      else fileTypeArray.push(entry);
    }
  }

  const baseUploadDir = path.join(process.cwd(), 'uploads');
  if (!fs.existsSync(baseUploadDir)) {
    fs.mkdirSync(baseUploadDir, { recursive: true });
  }

  const createDir = (dirPath: string) => {
    if (!fs.existsSync(dirPath)) {
      fs.mkdirSync(dirPath, { recursive: true });
    }
  };

  const storage = multer.diskStorage({
    destination: (req, file, cb) => {
      const config = fileTypeArray.find(
        f => f.name === file.fieldname
      );

      if (!config) {
        return cb(
          new ApiError(StatusCodes.BAD_REQUEST, 'Invalid file field'),
          ''
        );
      }

      const uploadDir = path.join(baseUploadDir, config.name);
      createDir(uploadDir);
      cb(null, uploadDir);
    },

    filename: (req, file, cb) => {
      // URL-safe name: letters, digits and dashes only, plus a unique suffix
      const ext = path.extname(file.originalname).toLowerCase().replace(/[^a-z0-9.]/g, '').slice(0, 10);
      const base =
        path
          .basename(file.originalname, path.extname(file.originalname))
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/^-+|-+$/g, '')
          .slice(0, 40) || 'file';
      const name = `${base}-${Date.now()}-${Math.round(Math.random() * 1e6)}`;

      cb(null, name + ext);
    },
  });

  const fileFilter = (req: Request, file: Express.Multer.File, cb: FileFilterCallback) => {
    const config = fileTypeArray.find(
      f => f.name === file.fieldname
    );

    if (!config) {
      return cb(
        new ApiError(StatusCodes.BAD_REQUEST, `Invalid file field "${file.fieldname}"`, 'INVALID_FILE')
      );
    }

    if (config.type.includes('*') || config.type.includes(file.mimetype)) {
      return cb(null, true);
    }

    cb(
      new ApiError(
        StatusCodes.BAD_REQUEST,
        `Only supports ${config.type.join(', ')}`,
        'INVALID_FILE'
      )
    );
  };

  return multer({
    storage,
    fileFilter,
    limits: {
      fileSize: Number(process.env.MAX_UPLOAD_MB || 20) * 1024 * 1024,
      files: 20,
    },
  }).fields(
    fileTypeArray.map(f => ({
      name: f.name,
      maxCount: f.maxCount,
    }))
  );
};

export default fileUploadHandler;
