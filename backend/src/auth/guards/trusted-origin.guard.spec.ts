import { ExecutionContext, ForbiddenException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { describe, expect, it } from 'vitest';
import { TrustedOriginGuard } from './trusted-origin.guard.js';

describe('TrustedOriginGuard', () => {
  const trustedOrigin = 'http://localhost:4200';
  const guard = new TrustedOriginGuard(
    new ConfigService({ FRONTEND_ORIGIN: trustedOrigin }),
  );

  function createContext(method: string, origin?: string): ExecutionContext {
    return {
      switchToHttp: () => ({
        getRequest: () => ({
          method,
          get: (header: string) =>
            header.toLowerCase() === 'origin' ? origin : undefined,
        }),
      }),
    } as ExecutionContext;
  }

  it('allows safe methods without an Origin header', () => {
    expect(guard.canActivate(createContext('GET'))).toBe(true);
    expect(guard.canActivate(createContext('HEAD'))).toBe(true);
  });

  it('allows state-changing requests from the configured frontend origin', () => {
    expect(guard.canActivate(createContext('POST', trustedOrigin))).toBe(true);
  });

  it('rejects state-changing requests with a missing or untrusted origin', () => {
    expect(() => guard.canActivate(createContext('POST'))).toThrow(
      ForbiddenException,
    );
    expect(() =>
      guard.canActivate(createContext('DELETE', 'https://attacker.example')),
    ).toThrow(ForbiddenException);
  });
});
