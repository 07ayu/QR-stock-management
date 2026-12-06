import {
  ExceptionFilter,
  Catch,
  ArgumentsHost,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { Request, Response } from 'express';

@Catch()
export class GlobalExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(GlobalExceptionFilter.name);

  catch(exception: unknown, host: ArgumentsHost) {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    const request = ctx.getRequest<Request>();

    const correlationId =
      (request as any).correlationId ||
      request.headers['x-correlation-id'] ||
      'unknown';

    const isHttpException = exception instanceof HttpException;
    const status = isHttpException
      ? exception.getStatus()
      : HttpStatus.INTERNAL_SERVER_ERROR;

    let message: string | string[] = 'Internal server error';
    let error = 'Internal Server Error';

    if (isHttpException) {
      const res = exception.getResponse();
      if (typeof res === 'string') {
        message = res;
      } else if (typeof res === 'object' && res !== null) {
        const resObj = res as Record<string, any>;
        message = resObj.message ?? exception.message;
        error = resObj.error ?? exception.name;
      }
    } else {
      // Unhandled / non-HTTP exception (e.g. database error, unexpected runtime crash)
      const err = exception as Error;
      this.logger.error(
        `[${correlationId}] Unhandled Exception on ${request.method} ${request.url}: ${err?.message || exception}`,
        err?.stack,
      );

      const isProduction = process.env.NODE_ENV === 'production';
      message = isProduction
        ? 'An internal server error occurred.'
        : err?.message || 'Internal server error';
      error = err?.name || 'Internal Server Error';
    }

    const payload = {
      statusCode: status,
      message,
      error,
      timestamp: new Date().toISOString(),
      path: request.url,
      correlationId,
    };

    response.status(status).json(payload);
  }
}
