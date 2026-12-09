// The one error shape of docs/api/README.md: { error: { code, message, fields? (400), details? (409) } }.
// A route throws an ApiError (or calls next with one); middleware/errors.js turns it into the answer.
export class ApiError extends Error {
  constructor(status, code, message, extra = {}) {
    super(message);
    this.status = status;
    this.code = code;
    this.extra = extra;
  }

  toBody() {
    return { error: { code: this.code, message: this.message, ...this.extra } };
  }
}

// A 400 with one message per field, keyed by the field's name in the request, e.g. { email: 'Nhập e-mail.' }.
export const invalid = (fields, message = 'Thông tin chưa hợp lệ.') =>
  new ApiError(400, 'VALIDATION_ERROR', message, { fields });
export const unauthenticated = (message = 'Bạn cần đăng nhập.') => new ApiError(401, 'UNAUTHENTICATED', message);
export const forbidden = () => new ApiError(403, 'FORBIDDEN', 'Bạn không có quyền làm việc này.');
export const notFound = () => new ApiError(404, 'NOT_FOUND', 'Không tìm thấy.');
// A 409 says why the state refuses the request; `details` holds what the screen needs (a clash: who, when, a free time).
export const conflict = (message, details) =>
  new ApiError(409, 'CONFLICT', message, details === undefined ? {} : { details });
export const tooLarge = (message = 'Dữ liệu gửi lên quá lớn.') => new ApiError(413, 'PAYLOAD_TOO_LARGE', message);
