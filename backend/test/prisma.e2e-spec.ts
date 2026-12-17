import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PrismaService } from '../src/prisma/prisma.service.js';

describe('Prisma database integration (e2e)', () => {
  const prisma = new PrismaService();

  beforeAll(async () => {
    await prisma.$connect();
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it('persists a company and employee and enforces cascade deletion', async () => {
    const suffix = randomUUID();

    const company = await prisma.company.create({
      data: {
        name: 'Integration Test Company',
        slug: `integration-test-${suffix}`,
      },
    });

    let userId: string;

    try {
      const user = await prisma.user.create({
        data: {
          companyId: company.id,
          email: `employee-${suffix}@example.test`,
          password: 'test-password-hash',
          fullName: 'Integration Test Employee',
        },
      });

      userId = user.id;

      const persistedUser = await prisma.user.findUnique({
        where: { id: user.id },
        include: { company: true },
      });

      expect(persistedUser).toMatchObject({
        id: user.id,
        email: user.email,
        company: {
          id: company.id,
          slug: company.slug,
        },
      });
    } finally {
      await prisma.company.delete({
        where: { id: company.id },
      });
    }

    const deletedUser = await prisma.user.findUnique({
      where: { id: userId! },
    });

    expect(deletedUser).toBeNull();
  });
});
