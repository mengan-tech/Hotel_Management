import { ArgumentsHost, Catch, ExceptionFilter } from '@nestjs/common';
import { PrismaClientKnownRequestError } from '@prisma/client/runtime/library';
import type { Response } from 'express';

const PHRASE: Record<number, string> = {
  400: 'Bad Request',
  404: 'Not Found',
  409: 'Conflict',
  500: 'Internal Server Error',
};

// Turns Prisma's database errors into the same JSON shape Nest uses.
@Catch(PrismaClientKnownRequestError)
export class PrismaExceptionFilter implements ExceptionFilter {
  catch(exception: PrismaClientKnownRequestError, host: ArgumentsHost) {
    const response = host.switchToHttp().getResponse<Response>();
    const { statusCode, message } = this.toHttp(exception);

    response.status(statusCode).json({
      statusCode,
      message,
      error: PHRASE[statusCode],
    });
  }

  private toHttp(exception: PrismaClientKnownRequestError) {
    switch (exception.code) {
      case 'P2002': {
        const target = exception.meta?.target;
        const field = Array.isArray(target) ? target.join(', ') : 'value';
        return { statusCode: 409, message: `${field} is already in use` };
      }
      case 'P2025':
        return { statusCode: 404, message: 'Record not found' };
      case 'P2003':
        return { statusCode: 409, message: 'Related record is still in use' };
      default:
        return { statusCode: 500, message: 'Database error' };
    }
  }
}
