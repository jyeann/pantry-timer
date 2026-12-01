// Response helpers and the HTTP error type (design.md API error shape, Rules 38, 98).
import { errorMessage } from '../../src/shared/copy.js';

export class HttpError extends Error {
  /**
   * @param {number} status
   * @param {string} code API error code
   * @param {{params?: object, fields?: object, headers?: Record<string, string>, message?: string, context?: string}} [extra]
   *   message: an already-built copy.js string; context: picks a context-specific copy.js message (e.g. 'signin')
   */
  constructor(status, code, extra = {}) {
    super(code);
    this.name = 'HttpError';
    this.status = status;
    this.code = code;
    this.params = extra.params;
    this.fields = extra.fields;
    this.headers = extra.headers;
    this.publicMessage = extra.message;
    this.context = extra.context;
  }
}

/**
 * @param {import('node:http').ServerResponse} res
 * @param {number} status
 * @param {unknown} body
 * @param {Record<string, string>} [headers]
 */
export function sendJson(res, status, body, headers = {}) {
  const text = JSON.stringify(body);
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Content-Length': Buffer.byteLength(text), ...headers });
  res.end(res.req?.method === 'HEAD' ? undefined : text);
}

/** Error body `{error:{code,message,params?,fields?}}` with the message from copy.js (Rule 38). */
export function errorBody(code, params, fields, { message, context } = {}) {
  const error = { code, message: message ?? errorMessage(code, params, context) };
  if (params !== undefined) error.params = params;
  if (fields !== undefined) error.fields = fields;
  return { error };
}

/**
 * @param {import('node:http').ServerResponse} res
 * @param {HttpError} err
 */
export function sendError(res, err) {
  sendJson(res, err.status, errorBody(err.code, err.params, err.fields, { message: err.publicMessage, context: err.context }), err.headers);
}

/**
 * @param {import('node:http').ServerResponse} res
 * @param {number} status
 * @param {Buffer} body
 * @param {string} type
 */
export function sendBuffer(res, status, body, type) {
  res.writeHead(status, { 'Content-Type': type, 'Content-Length': body.length });
  res.end(res.req?.method === 'HEAD' ? undefined : body);
}

/** Redirect to a constant or already-validated root-relative path. */
export function sendRedirect(res, location, status = 303) {
  res.writeHead(status, { Location: location, 'Content-Length': 0 });
  res.end();
}
