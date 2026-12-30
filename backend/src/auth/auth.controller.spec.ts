import { RequestMethod } from '@nestjs/common';
import {
  GUARDS_METADATA,
  METHOD_METADATA,
  PATH_METADATA,
} from '@nestjs/common/constants';
import type { Response } from 'express';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthService } from './auth.service.js';
import { AuthController } from './auth.controller.js';
import { JwtAuthGuard } from './guards/jwt-auth.guard.js';

describe('AuthController routes', () => {
  const user = {
    id: 'user-id',
    email: 'employee@example.com',
    fullName: 'Example Employee',
    role: 'EMPLOYEE',
    teamLeaderId: null,
    annualVacationAllowance: 20,
  };

  const login = vi.fn();
  let controller: AuthController;

  beforeEach(() => {
    vi.clearAllMocks();

    controller = new AuthController({
      login,
    } as unknown as AuthService);
  });

  it('exposes a public POST /auth/login endpoint', () => {
    const handler = Object.getOwnPropertyDescriptor(
      AuthController.prototype,
      'login',
    )?.value;

    expect(Reflect.getMetadata(PATH_METADATA, AuthController)).toBe('auth');
    expect(Reflect.getMetadata(PATH_METADATA, handler)).toBe('login');
    expect(Reflect.getMetadata(METHOD_METADATA, handler)).toBe(
      RequestMethod.POST,
    );
    expect(
      Reflect.getMetadata(GUARDS_METADATA, AuthController),
    ).toBeUndefined();
    expect(Reflect.getMetadata(GUARDS_METADATA, handler)).toBeUndefined();
  });

  it('sets a root-path HttpOnly session cookie and omits the token from the response', async () => {
    login.mockResolvedValue({ accessToken: 'signed-token', user });

    const cookie = vi.fn();
    const response = { cookie } as unknown as Response;

    await expect(
      controller.login({ email: user.email, password: 'password' }, response),
    ).resolves.toEqual({ user });

    expect(cookie).toHaveBeenCalledWith(
      'access_token',
      'signed-token',
      expect.objectContaining({
        httpOnly: true,
        secure: process.env.NODE_ENV === 'production',
        sameSite: 'lax',
        path: '/',
      }),
    );

    expect(cookie.mock.calls[0]?.[2]).not.toHaveProperty('maxAge');
    expect(cookie.mock.calls[0]?.[2]).not.toHaveProperty('expires');
  });

  it('exposes a public POST /auth/logout endpoint that clears the root-path cookie', () => {
    const handler = Object.getOwnPropertyDescriptor(
      AuthController.prototype,
      'logout',
    )?.value;

    const clearCookie = vi.fn();
    const response = { clearCookie } as unknown as Response;

    expect(Reflect.getMetadata(PATH_METADATA, handler)).toBe('logout');
    expect(Reflect.getMetadata(METHOD_METADATA, handler)).toBe(
      RequestMethod.POST,
    );

    expect(controller.logout(response)).toEqual({
      message: 'Logged out',
    });

    expect(clearCookie).toHaveBeenCalledWith(
      'access_token',
      expect.objectContaining({
        httpOnly: true,
        secure: process.env.NODE_ENV === 'production',
        sameSite: 'lax',
        path: '/',
      }),
    );
  });

  it('protects GET /auth/me with JwtAuthGuard', () => {
    const handler = Object.getOwnPropertyDescriptor(
      AuthController.prototype,
      'getCurrentUser',
    )?.value;

    expect(Reflect.getMetadata(PATH_METADATA, handler)).toBe('me');
    expect(Reflect.getMetadata(METHOD_METADATA, handler)).toBe(
      RequestMethod.GET,
    );
    expect(Reflect.getMetadata(GUARDS_METADATA, handler)).toContain(
      JwtAuthGuard,
    );
  });
});
