export class AppError extends Error {
  constructor(public message: string, public status: number = 400) {
    super(message);
    this.name = 'AppError';
  }
}

export class ValidationError extends AppError {
  constructor(message: string) {
    super(message, 400);
    this.name = 'ValidationError';
  }
}

export class AuthError extends AppError {
  constructor(message: string = 'Unauthorized / غير مصرح بالدخول') {
    super(message, 401);
    this.name = 'AuthError';
  }
}

export class ForbiddenError extends AppError {
  constructor(message: string = 'Access Denied / غير مسموح بالوصول') {
    super(message, 403);
    this.name = 'ForbiddenError';
  }
}

export class ContextAuthorizationError extends Error {
  constructor(public code: string, message: string) {
    super(message);
    this.name = 'ContextAuthorizationError';
  }
}

