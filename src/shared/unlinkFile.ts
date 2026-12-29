import fs from 'fs';
import path from 'path';

const UPLOADS_ROOT = path.resolve(process.cwd(), 'uploads');

/**
 * Deletes an uploaded file given its stored path (e.g. "/image/a.jpg").
 * Only ever touches files inside ./uploads: absolute URLs, "..", or any path
 * that resolves outside the upload folder are ignored.
 */
const unlinkFile = (file?: string | null) => {
  if (!file || typeof file !== 'string' || /^[a-z]+:\/\//i.test(file)) return;
  const filePath = path.resolve(UPLOADS_ROOT, '.' + path.posix.normalize('/' + file.replace(/\\/g, '/')));
  if (!filePath.startsWith(UPLOADS_ROOT + path.sep)) return;
  try {
    if (fs.existsSync(filePath) && fs.statSync(filePath).isFile()) fs.unlinkSync(filePath);
  } catch {
    // best effort: a missing or locked file must not break the request
  }
};

export default unlinkFile;
