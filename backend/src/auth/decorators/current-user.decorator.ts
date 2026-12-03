import { createParamDecorator } from '@nestjs/common';
import { AuthenticatedUser } from '../interfaces/authenticated-user.interface.js';

export const CurrentUser = createParamDecorator<unknown, AuthenticatedUser>(
  (_data, context) =>
    context.switchToHttp().getRequest<{ user: AuthenticatedUser }>().user,
);
