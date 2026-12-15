import { AnalyticsDailyUsageBackfillService } from './analytics-daily-usage-backfill.service.js';
import { HolidaysService } from '../holidays/holidays.service.js';
import { PrismaService } from '../prisma/prisma.service.js';

async function main(): Promise<void> {
  const prisma = new PrismaService();
  await prisma.$connect();

  try {
    const backfill = new AnalyticsDailyUsageBackfillService(
      prisma,
      new HolidaysService(prisma),
    );
    const processedRequests = await backfill.backfill();
    console.info(
      `Backfilled daily usage for ${processedRequests} leave requests.`,
    );
  } finally {
    await prisma.$disconnect();
  }
}

void main().catch((error: unknown) => {
  console.error('Analytics daily-usage backfill failed:', error);
  process.exitCode = 1;
});
