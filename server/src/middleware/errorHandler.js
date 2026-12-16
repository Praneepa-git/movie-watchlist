import { MovieValidationError } from '../utils/movieValidation.js';

export default function errorHandler(error, req, res, next) {
  // Let Express finish a response safely if an error occurs after headers were sent.
  if (res.headersSent) {
    return next(error);
  }

  if (error.type === 'entity.parse.failed') {
    return res.status(400).json({ success: false, message: 'Invalid JSON request body' });
  }

  if (error instanceof MovieValidationError) {
    return res.status(400).json({ success: false, message: error.message });
  }

  if (error.status === 404) {
    return res.status(404).json({ success: false, message: error.message });
  }

  const statusCode = Number.isInteger(error.status) && error.status >= 400 && error.status < 500
    ? error.status
    : 500;

  // Log diagnostic details on the server without exposing paths or stack traces to clients.
  if (statusCode === 500) {
    console.error(error);
  }

  res.status(statusCode).json({
    success: false,
    message: statusCode === 500 ? 'Internal server error' : 'Invalid request',
  });
}
