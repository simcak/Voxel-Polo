import { CONFIG } from '../config.js';
import { ENDPOINTS } from '../../shared/src/api.js';
import { ERROR_CODES } from '../../shared/src/constants.js';
import { EXTRA_ENDPOINTS } from './contractRequests.js';

/** The endpoints of the contract plus the ones still waiting in a contract request. */
export const ALL_ENDPOINTS = { ...ENDPOINTS, ...EXTRA_ENDPOINTS };

/** A failed call: `code` is an ErrorCode of the contract; `network` when the server did not answer at all. */
export class ApiError extends Error {
  constructor(code, message = '', { network = false } = {}) {
    super(message || code);
    this.code = ERROR_CODES.includes(code) ? code : 'INTERNAL';
    this.network = network;
  }
}

/**
 * Splits the arguments of a call: `:name` parameters go into the path, the rest is the query (GET, only the keys
 * the endpoint lists) or the JSON body.
 */
export function requestOf(endpoint, args = {}) {
  const used = new Set();
  const path = endpoint.path.replace(/:(\w+)/g, (_, key) => {
    used.add(key);
    return encodeURIComponent(args[key]);
  });
  const rest = Object.fromEntries(Object.entries(args).filter(([k, v]) => !used.has(k) && v !== undefined));
  if (endpoint.method === 'GET') {
    const query = new URLSearchParams(Object.entries(rest).filter(([k]) => endpoint.query?.includes(k)).map(([k, v]) => [k, String(v)]));
    const q = query.toString();
    return { path: `${CONFIG.server.apiPath}${path}${q ? `?${q}` : ''}`, body: undefined };
  }
  return { path: `${CONFIG.server.apiPath}${path}`, body: rest };
}

/**
 * The REST API of the contract (shared/src/api.js), one function per endpoint with the same name:
 * `api.wallet()`, `api.inboxAction({ id, action })`, `api.loanOffers({ amount })`… Each resolves with the `data` of
 * the ApiResponse and rejects with an ApiError. `transport({ method, path, body, headers })` resolves with the
 * ApiResponse (fetch for a server, the mock backend in development). The token goes in as `Authorization: Bearer`.
 */
export function createApi(transport, { token = null, onUnauthorized = null } = {}) {
  const api = {
    token,
    setToken(value) {
      api.token = value;
    },
    async call(name, args = {}, options = {}) {
      const endpoint = ALL_ENDPOINTS[name];
      if (!endpoint) throw new ApiError('NOT_FOUND', name);
      const { path, body } = requestOf(endpoint, args);
      const headers = api.token ? { Authorization: `Bearer ${api.token}` } : {};
      let res;
      try {
        res = await transport({ method: endpoint.method, path, body, headers, ...options });
      } catch (err) {
        throw new ApiError('INTERNAL', err?.message ?? String(err), { network: true });
      }
      if (!res || typeof res.ok !== 'boolean') throw new ApiError('INTERNAL', '', { network: true });
      if (!res.ok) {
        if (res.error?.code === 'UNAUTHORIZED') onUnauthorized?.();
        throw new ApiError(res.error?.code, res.error?.message);
      }
      return res.data;
    },
  };
  for (const name of Object.keys(ALL_ENDPOINTS)) api[name] = (args, options) => api.call(name, args, options);
  return api;
}
