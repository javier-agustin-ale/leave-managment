import { hash } from 'bcrypt';
import { PrismaClient, Role } from '@prisma/client';

const prisma = new PrismaClient();
const saltRounds = 10;

async function seed() {
  const adminPassword = await hash('Admin123!', saltRounds);
  const leaderPassword = await hash('Leader123!', saltRounds);
  const employeePassword = await hash('Employee123!', saltRounds);

  await prisma.companySettings.upsert({
    where: { id: 'default' },
    update: {},
    create: {
      id: 'default',
      countryCode: 'DE',
      countryName: 'Germany',
      regionCode: null,
    },
  });

  await prisma.user.upsert({
    where: { email: 'admin@company.com' },
    update: {
      fullName: 'System Administrator',
      password: adminPassword,
      role: Role.ADMINISTRATOR,
      teamLeaderId: null,
      isActive: true,
    },
    create: {
      email: 'admin@company.com',
      fullName: 'System Administrator',
      password: adminPassword,
      role: Role.ADMINISTRATOR,
    },
  });

  const leader = await prisma.user.upsert({
    where: { email: 'leader@company.com' },
    update: {
      fullName: 'Team Leader',
      password: leaderPassword,
      role: Role.TEAM_LEADER,
      teamLeaderId: null,
      isActive: true,
    },
    create: {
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
        fullName,
        password: employeePassword,
        role: Role.EMPLOYEE,
        teamLeaderId: leader.id,
        isActive: true,
      },
      create: {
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
