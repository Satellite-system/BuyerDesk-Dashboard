/** Wrap async route handlers so rejections reach the error handler. */
export const ah = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

export const httpError = (status, message, extra = {}) => Object.assign(new Error(message), { status, ...extra });

export function notFound(req, res) {
  res.status(404).json({ error: `Not found: ${req.method} ${req.originalUrl}` });
}

// eslint-disable-next-line no-unused-vars
export function errorHandler(err, req, res, _next) {
  let status = err.status || 500;
  let message = err.message || 'Server error';
  if (err.name === 'ValidationError') {
    status = 400;
    message = Object.values(err.errors).map((e) => e.message).join(' · ');
  } else if (err.name === 'CastError') {
    status = 400;
    message = `Invalid ${err.path}`;
  } else if (err.code === 'LIMIT_FILE_SIZE') {
    status = 413;
    message = 'File is too large (max 10 MB)';
  } else if (err.type === 'entity.too.large') {
    status = 413;
    message = 'Request is too large';
  }
  if (status >= 500) console.error(err);
  res.status(status).json({ error: message, ...(err.data ? { data: err.data } : {}) });
}
