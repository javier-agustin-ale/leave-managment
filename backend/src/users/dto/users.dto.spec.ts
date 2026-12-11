import { Role } from '@prisma/client';
import { validateSync } from 'class-validator';
import { describe, expect, it } from 'vitest';
import { CreateUserDto } from './create-user.dto.js';
import { UpdateUserDto } from './update-user.dto.js';

describe('User DTO child counts', () => {
  it('accepts a non-negative integer child count when creating a user', () => {
    const dto = Object.assign(new CreateUserDto(), {
      email: 'employee@example.com',
      password: 'password123',
      fullName: 'Example Employee',
      role: Role.EMPLOYEE,
      childCount: 2,
    });

    expect(validateSync(dto)).toHaveLength(0);
  });

  it.each([-1, 1.5])(
    'rejects invalid child count %s when updating a user',
    (childCount) => {
      const dto = Object.assign(new UpdateUserDto(), { childCount });
      expect(validateSync(dto)).not.toHaveLength(0);
    },
  );
});
