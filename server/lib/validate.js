// @ts-check
// Zod at the edge: every request body, query and parameter is parsed before a service sees it.
import { AppError } from '../plugins/errors.js';

/** Parses `value` with a Zod schema or throws VALIDATION. */
export function parse(schema, value) {
  const result = schema.safeParse(value ?? {});
  if (!result.success) throw new AppError('VALIDATION', result.error.message);
  return result.data;
}
