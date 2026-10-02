// @ts-check
// Every REST response is an ApiResponse (shared/src/types.js): `{ ok: true, data }` or `{ ok: false, error }`.
// Services throw AppError with an ErrorCode; this turns it (and Fastify's own errors) into the envelope.
import { ERROR_CODES, DEFAULT_LOCALE } from '../../shared/src/constants.js';
import { localize } from '../lib/text.js';

/** HTTP status of each ErrorCode. */
const STATUS = {
  UNAUTHORIZED: 401,
  VALIDATION: 400,
  NOT_FOUND: 404,
  INSUFFICIENT_FUNDS: 422,
  REAL_DATA_BLOCKED: 422,
  RESTRICTED: 403,
  CONFLICT: 409,
  RATE_LIMITED: 429,
  INTERNAL: 500,
};

export class AppError extends Error {
  /** @param {string} code one of ERROR_CODES  @param {string} [detail] for the log, not the player */
  constructor(code, detail) {
    super(detail ?? code);
    if (!ERROR_CODES.includes(code)) throw new Error(`Unknown error code ${code}`);
    this.code = code;
  }
}

/** The success envelope. */
export const ok = (data) => ({ ok: true, data });

export function registerErrors(app, { texts }) {
  const fail = (request, reply, code) => {
    const locale = request.player?.locale ?? DEFAULT_LOCALE;
    return reply.status(STATUS[code]).send({ ok: false, error: { code, message: localize(texts.errors[code], locale) } });
  };

  app.setErrorHandler((error, request, reply) => {
    if (error instanceof AppError) return fail(request, reply, error.code);
    if (error.validation || error.code === 'FST_ERR_CTP_INVALID_JSON_BODY' || error.statusCode === 400) {
      return fail(request, reply, 'VALIDATION');
    }
    if (error.statusCode === 401 || String(error.code).startsWith('FST_JWT')) return fail(request, reply, 'UNAUTHORIZED');
    if (error.statusCode === 413 || error.statusCode === 415) return fail(request, reply, 'VALIDATION');
    request.log.error(error);
    return fail(request, reply, 'INTERNAL');
  });

  app.setNotFoundHandler((request, reply) => {
    if (request.url.startsWith('/api')) return fail(request, reply, 'NOT_FOUND');
    return reply.status(STATUS.NOT_FOUND).type('text/plain').send('Not found');
  });
}
