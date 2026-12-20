// The end of the chain: what no route answered, and every error, in the one error shape. No stack trace ever leaves
// the server; an unexpected error is logged here and answered 500 SERVER_ERROR.
import { ApiError, invalid, notFound, tooLarge } from '../errors.js';

export function notFoundHandler(req, res, next) {
  next(notFound());
}

// Express knows an error handler by its four arguments.
export function errorHandler(err, req, res, next) {
  // An answer already on its way (a stream cut short) is left to Express to close.
  if (res.headersSent) return next(err);
  let error = err;
  if (!(error instanceof ApiError)) {
    if (err?.type === 'entity.parse.failed') error = invalid({}, 'Dữ liệu gửi lên không phải JSON hợp lệ.');
    else if (err?.type === 'entity.too.large') error = tooLarge();
    // A value PostgreSQL cannot store (a NUL byte: 22021 in text, 22P05 in jsonb) is the request's fault, not the
    // server's. The routes refuse it before any query; this is the last net (S1).
    else if (err?.code === '22021' || err?.code === '22P05') error = invalid({});
    else {
      console.error('Unexpected error:', err);
      error = new ApiError(500, 'SERVER_ERROR', 'Máy chủ đang gặp lỗi. Thử lại sau.');
    }
  }
  res.status(error.status).json(error.toBody());
}
