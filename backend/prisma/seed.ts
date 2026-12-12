import { hash } from 'bcrypt';
import { PrismaClient, Role } from '@prisma/client';

const prisma = new PrismaClient();
const saltRounds = 10;
const DEFAULT_COMPANY_ID = '00000000-0000-4000-8000-000000000001';

async function seed() {
  const adminPassword = await hash('Admin123!', saltRounds);
  const leaderPassword = await hash('Leader123!', saltRounds);
  const employeePassword = await hash('Employee123!', saltRounds);
  const company = await prisma.company.upsert({
    where: { slug: 'default' },
    update: {},
    create: {
      id: DEFAULT_COMPANY_ID,
      name: 'Default Company',
      slug: 'default',
    },
  });

  await prisma.companySettings.upsert({
    where: { companyId: company.id },
    update: {},
    create: {
      id: company.id,
      companyId: company.id,
      countryCode: 'DE',
      countryName: 'Germany',
      regionCode: null,
    },
  });

  await prisma.user.upsert({
    where: { email: 'admin@company.com' },
    update: {
      companyId: company.id,
      fullName: 'System Administrator',
      password: adminPassword,
      role: Role.ADMINISTRATOR,
      teamLeaderId: null,
      isActive: true,
    },
    create: {
      companyId: company.id,
      email: 'admin@company.com',
      fullName: 'System Administrator',
      password: adminPassword,
      role: Role.ADMINISTRATOR,
    },
  });

  const leader = await prisma.user.upsert({
    where: { email: 'leader@company.com' },
    update: {
      companyId: company.id,
      fullName: 'Team Leader',
      password: leaderPassword,
      role: Role.TEAM_LEADER,
      teamLeaderId: null,
      isActive: true,
    },
    create: {
      companyId: company.id,
      email: 'leader@company.com',
      fullName: 'Team Leader',
      password: leaderPassword,
      role: Role.TEAM_LEADER,
    },
  });

  for (const [email, fullName] of [
    ['employee1@company.com', 'Employee One'],
    ['employee2@company.com', 'Employee Two'],
  ]) {
    await prisma.user.upsert({
      where: { email },
      update: {
        companyId: company.id,
        fullName,
        password: employeePassword,
        role: Role.EMPLOYEE,
        teamLeaderId: leader.id,
        isActive: true,
      },
      create: {
        companyId: company.id,
        email,
        fullName,
        password: employeePassword,
        role: Role.EMPLOYEE,
        teamLeaderId: leader.id,
      },
    });
  }

  console.info('Seeded administrator, team leader, and two employees.');
}

try {
  await seed();
} finally {
  await prisma.$disconnect();
}
