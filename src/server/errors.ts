/** An error whose message is safe to show to whoever made the request. */
export class AppError extends Error {
    constructor(name: string, readonly statusCode: number, message: string, readonly details: unknown = {}) {
        super(message);
        this.name = name;
    }
}

export class BadRequestError extends AppError {
    constructor(message: string, details?: unknown) {
        super('BadRequest', 400, message, details);
    }
}

export class UnauthorizedError extends AppError {
    constructor() {
        super('Unauthorized', 401, 'You are not allowed to access this resource');
    }
}

export class NotFoundError extends AppError {
    constructor(resourceName: string, resourceValue: unknown) {
        super('NotFound', 404, `${resourceName} ${resourceValue} not found`, { resourceName, resourceValue });
    }
}

export class NotImplementedError extends AppError {
    constructor(what: string) {
        super('NotImplemented', 501, `${what} is not implemented`);
    }
}

export class ServiceUnavailableError extends AppError {
    constructor(serviceName: string) {
        super('ServiceUnavailable', 503, `The ${serviceName} is not available right now`);
    }
}

/**
 * The response for any error. Only an AppError, or a request the web framework refused,
 * is described: anything else could give away how the service works, so `unexpected` is
 * set and it should be logged.
 */
export function toErrorResponse(error: unknown) {
    const body = (message: string, details: unknown = {}) => ({ success: false, message, error: details, data: {} });
    if(error instanceof AppError) {
        return { statusCode: error.statusCode, body: body(error.message, error.details), unexpected: false };
    }
    const { statusCode, message } = (error ?? {}) as { statusCode?: unknown, message?: unknown };
    if(typeof statusCode === 'number' && statusCode >= 400 && statusCode < 500) {
        return { statusCode, body: body(String(message)), unexpected: false };
    }
    return { statusCode: 500, body: body('Something went wrong'), unexpected: true };
}
