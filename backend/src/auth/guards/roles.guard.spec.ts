import { ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Role } from '@prisma/client';
import { describe, expect, it, vi } from 'vitest';
import { Roles } from '../decorators/roles.decorator.js';
import { RolesGuard } from './roles.guard.js';

describe('RolesGuard', () => {
  const handler = vi.fn();
  class PublicController {}

  @Roles(Role.TEAM_LEADER)
  class TeamLeaderController {}

  function createContext(
    role: Role | undefined,
    controller: Function,
  ): ExecutionContext {
    return {
      getHandler: () => handler,
      getClass: () => controller,
      switchToHttp: () => ({
        getRequest: () => (role === undefined ? {} : { user: { role } }),
      }),
    } as unknown as ExecutionContext;
  }

  it('allows requests with no role metadata', () => {
    const guard = new RolesGuard(new Reflector());

    expect(guard.canActivate(createContext(undefined, PublicController))).toBe(
      true,
    );
  });

  it('allows users with a required role and denies other users', () => {
    const guard = new RolesGuard(new Reflector());

    expect(
      guard.canActivate(createContext(Role.TEAM_LEADER, TeamLeaderController)),
    ).toBe(true);
    expect(
      guard.canActivate(createContext(Role.EMPLOYEE, TeamLeaderController)),
    ).toBe(false);
    expect(
      guard.canActivate(createContext(undefined, TeamLeaderController)),
    ).toBe(false);
  });
});
