import { z } from 'zod';

/**
 * multipart/form-data sends everything as strings. These helpers accept the
 * JSON body form *and* the multipart form of the same field.
 */

/** string[] from: ["a","b"] | '["a","b"]' | "a,b" | "a" | repeated fields */
export const formStringArray = (label: string) =>
  z.preprocess(
    value => {
      if (Array.isArray(value)) return value;
      if (typeof value === 'string') {
        const trimmed = value.trim();
        if (!trimmed) return [];
        if (trimmed.startsWith('[')) {
          try {
            return JSON.parse(trimmed);
          } catch {
            return value;
          }
        }
        return trimmed
          .split(',')
          .map(v => v.trim())
          .filter(Boolean);
      }
      return value;
    },
    z.array(z.string({ invalid_type_error: `${label} must be a list of strings` }), {
      required_error: `${label} is required`,
      invalid_type_error: `${label} must be a list of strings`,
    })
  );

/** boolean from: true | "true" | "1" | false | "false" | "0" (z.coerce.boolean turns "false" into true) */
export const formBoolean = (label: string) =>
  z.preprocess(
    value => {
      if (typeof value === 'string') {
        const v = value.trim().toLowerCase();
        if (['true', '1', 'yes'].includes(v)) return true;
        if (['false', '0', 'no'].includes(v)) return false;
      }
      return value;
    },
    z.boolean({ required_error: `${label} is required`, invalid_type_error: `${label} must be true or false` })
  );
