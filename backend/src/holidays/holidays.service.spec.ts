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

  it('returns and caches national and selected-region v4 holidays', async () => {
    fetchMock.mockResolvedValue(
      new Response(
        JSON.stringify([
          {
            date: '2026-01-01',
            name: 'New Year',
            countryCode: 'DE',
            nationalHoliday: true,
            subdivisionCodes: null,
            holidayTypes: ['Public'],
          },
          {
            date: '2026-02-01',
            name: 'Baden-Württemberg Day',
            countryCode: 'DE',
            nationalHoliday: false,
            subdivisionCodes: ['DE-BW'],
            holidayTypes: ['Public'],
          },
          {
            date: '2026-03-01',
            name: 'Bavarian Day',
            countryCode: 'DE',
            nationalHoliday: false,
            subdivisionCodes: ['DE-BY'],
            holidayTypes: ['Public'],
          },
          {
            date: '2026-05-01',
            name: 'Labour Day',
            countryCode: 'DE',
            nationalHoliday: true,
            subdivisionCodes: null,
            holidayTypes: ['Public'],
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
    await expect(
      service.getPublicHolidays('company-id', 2026, 'DE', 'DE-BY'),
    ).resolves.toEqual(expected);
    await expect(
      service.getPublicHolidays('company-id', 2026, 'DE', 'DE-BY'),
    ).resolves.toEqual(expected);

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock).toHaveBeenCalledWith(
      'https://nagerholidays.com/api/v4/Holidays/DE/2026',
    );
  });

  it('uses the legacy holiday endpoint and normalizes historical holiday data', async () => {
    fetchMock.mockResolvedValue(
      new Response(
        JSON.stringify([
          {
            date: '2024-01-01',
            localName: 'Neujahr',
            name: "New Year's Day",
            countryCode: 'DE',
            global: true,
            counties: null,
            types: ['Public'],
          },
          {
            date: '2024-01-06',
            localName: 'Heilige Drei Könige',
            name: 'Epiphany',
            countryCode: 'DE',
            global: false,
            counties: ['DE-BW', 'DE-BY'],
            types: ['Public'],
          },
          {
            date: '2024-03-08',
            localName: 'Internationaler Frauentag',
            name: "Women's Day",
            countryCode: 'DE',
            global: false,
            counties: ['DE-BE'],
            types: ['Public'],
          },
        ]),
        { status: 200 },
      ),
    );

    await expect(
      service.getPublicHolidays('company-id', 2024, 'DE', 'DE-BY'),
    ).resolves.toEqual([
      {
        date: '2024-01-01',
        localName: 'Neujahr',
        name: "New Year's Day",
      },
      {
        date: '2024-01-06',
        localName: 'Heilige Drei Könige',
        name: 'Epiphany',
      },
    ]);

    expect(fetchMock).toHaveBeenCalledWith(
      'https://date.nager.at/api/v3/PublicHolidays/2024/DE',
    );
  });

  it('creates settings for the current company when they are missing', async () => {
    const settings = {
      id: 'company-id',
      companyId: 'company-id',
      countryCode: 'DE',
      countryName: 'Germany',
      updatedAt: new Date('2026-01-01T00:00:00.000Z'),
    };
    upsertSettings.mockResolvedValue(settings);

    await expect(service.getSettings('company-id')).resolves.toEqual(settings);
    expect(upsertSettings).toHaveBeenCalledWith({
      where: { companyId: 'company-id' },
      update: {},
      create: {
        id: 'company-id',
        companyId: 'company-id',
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

  it('fetches available countries and derives regions from v4 subdivisions', async () => {
    fetchMock
      .mockResolvedValueOnce(
        new Response(JSON.stringify([{ countryCode: 'DE', name: 'Germany' }]), {
          status: 200,
        }),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify([
            {
              date: '2026-06-04',
              name: 'Corpus Christi',
              countryCode: 'AT',
              nationalHoliday: false,
              subdivisionCodes: ['AT-1', 'AT-2'],
              holidayTypes: ['Public'],
            },
          ]),
          { status: 200 },
        ),
      );

    await expect(service.getAvailableCountries()).resolves.toEqual([
      { countryCode: 'DE', name: 'Germany' },
    ]);
    await expect(service.getAvailableRegions('AT')).resolves.toEqual([
      { regionCode: 'AT-1', name: 'AT-1' },
      { regionCode: 'AT-2', name: 'AT-2' },
    ]);

    expect(fetchMock).toHaveBeenNthCalledWith(
      1,
      'https://nagerholidays.com/api/v4/Countries/Available',
    );
    expect(fetchMock).toHaveBeenNthCalledWith(
      2,
      `https://nagerholidays.com/api/v4/Holidays/AT/${new Date().getUTCFullYear()}`,
    );
  });

  it('uses the configured region when listing holidays', async () => {
    upsertSettings.mockResolvedValue({
      id: 'company-id',
      companyId: 'company-id',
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
            name: 'New Year',
            countryCode: 'DE',
            nationalHoliday: true,
            subdivisionCodes: null,
            holidayTypes: ['Public'],
          },
          {
            date: '2026-02-01',
            name: 'Bavarian Day',
            countryCode: 'DE',
            nationalHoliday: false,
            subdivisionCodes: ['DE-BY'],
            holidayTypes: ['Public'],
          },
          {
            date: '2026-03-01',
            name: 'Berlin Day',
            countryCode: 'DE',
            nationalHoliday: false,
            subdivisionCodes: ['DE-BE'],
            holidayTypes: ['Public'],
          },
        ]),
        { status: 200 },
      ),
    );

    await expect(
      service.getPublicHolidays('company-id', 2026),
    ).resolves.toEqual([
      { date: '2026-01-01', localName: 'New Year', name: 'New Year' },
      { date: '2026-02-01', localName: 'Bavarian Day', name: 'Bavarian Day' },
    ]);
  });
});
