import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { HolidaysService } from './holidays.service.js';
import { PrismaService } from '../prisma/prisma.service.js';

describe('HolidaysService', () => {
  const upsertSettings = vi.fn();
  const fetchMock = vi.fn<typeof fetch>();
  let service: HolidaysService;

  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubGlobal('fetch', fetchMock);
    service = new HolidaysService({
      companySettings: { upsert: upsertSettings },
    } as unknown as PrismaService);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('returns and caches national and selected-region holidays', async () => {
    fetchMock.mockResolvedValue(
      new Response(
        JSON.stringify([
          {
            date: '2026-01-01',
            localName: 'New Year',
            name: 'New Year',
            global: true,
            counties: null,
          },
          {
            date: '2026-02-01',
            localName: 'Baden-Württemberg Day',
            name: 'Baden-Württemberg Day',
            global: false,
            counties: ['DE-BW'],
          },
          {
            date: '2026-03-01',
            localName: 'Bavarian Day',
            name: 'Bavarian Day',
            global: false,
            counties: ['DE-BY'],
          },
          {
            date: '2026-05-01',
            localName: 'Labour Day',
            name: 'Labour Day',
            global: false,
            counties: null,
          },
        ]),
        { status: 200 },
      ),
    );

    const expected = [
      { date: '2026-01-01', localName: 'New Year', name: 'New Year' },
      { date: '2026-03-01', localName: 'Bavarian Day', name: 'Bavarian Day' },
      { date: '2026-05-01', localName: 'Labour Day', name: 'Labour Day' },
    ];
    await expect(service.getPublicHolidays(2026, 'DE', 'DE-BY')).resolves.toEqual(
      expected,
    );
    await expect(service.getPublicHolidays(2026, 'DE', 'DE-BY')).resolves.toEqual(
      expected,
    );

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock).toHaveBeenCalledWith(
      'https://date.nager.at/api/v3/PublicHolidays/2026/DE',
    );
  });

  it('creates default company settings when they are missing', async () => {
    const settings = {
      id: 'default',
      countryCode: 'DE',
      countryName: 'Germany',
      updatedAt: new Date('2026-01-01T00:00:00.000Z'),
    };
    upsertSettings.mockResolvedValue(settings);

    await expect(service.getSettings()).resolves.toEqual(settings);
    expect(upsertSettings).toHaveBeenCalledWith({
      where: { id: 'default' },
      update: {},
      create: {
        id: 'default',
        countryCode: 'DE',
        countryName: 'Germany',
        regionCode: null,
      },
    });
  });

  it('offers named German states', async () => {
    const regions = await service.getAvailableRegions('DE');

    expect(regions).toContainEqual({ regionCode: 'DE-BY', name: 'Bavaria' });
    expect(regions).toContainEqual({ regionCode: 'DE-BE', name: 'Berlin' });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('uses the configured region when listing holidays', async () => {
    upsertSettings.mockResolvedValue({
      id: 'default',
      countryCode: 'DE',
      countryName: 'Germany',
      regionCode: 'DE-BY',
      updatedAt: new Date('2026-01-01T00:00:00.000Z'),
    });
    fetchMock.mockResolvedValue(
      new Response(
        JSON.stringify([
          {
            date: '2026-01-01',
            localName: 'New Year',
            name: 'New Year',
            global: true,
            counties: null,
          },
          {
            date: '2026-02-01',
            localName: 'Bavarian Day',
            name: 'Bavarian Day',
            global: false,
            counties: ['DE-BY'],
          },
          {
            date: '2026-03-01',
            localName: 'Berlin Day',
            name: 'Berlin Day',
            global: false,
            counties: ['DE-BE'],
          },
        ]),
        { status: 200 },
      ),
    );

    await expect(service.getPublicHolidays(2026)).resolves.toEqual([
      { date: '2026-01-01', localName: 'New Year', name: 'New Year' },
      { date: '2026-02-01', localName: 'Bavarian Day', name: 'Bavarian Day' },
    ]);
  });
});
