import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { describe, expect, it } from 'vitest';
import { CompanyAnalyticsQueryDto } from './company-analytics-query.dto.js';

describe('CompanyAnalyticsQueryDto', () => {
  it('transforms and accepts an integer reporting year', async () => {
    const query = plainToInstance(CompanyAnalyticsQueryDto, { year: '2025' });

    expect(query.year).toBe(2025);
    await expect(validate(query)).resolves.toHaveLength(0);
  });

  it('rejects fractional and non-numeric years', async () => {
    const fractional = plainToInstance(CompanyAnalyticsQueryDto, {
      year: '2025.5',
    });
    const nonNumeric = plainToInstance(CompanyAnalyticsQueryDto, {
      year: 'latest',
    });

    expect(await validate(fractional)).not.toHaveLength(0);
    expect(await validate(nonNumeric)).not.toHaveLength(0);
  });
});
