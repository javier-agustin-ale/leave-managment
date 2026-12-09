import { BadGatewayException, Injectable } from '@nestjs/common';
import type { CompanySettings } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service.js';

export interface AvailableCountry {
  countryCode: string;
  name: string;
}

export interface PublicHoliday {
  date: string;
  localName: string;
  name: string;
}

interface NagerHoliday extends PublicHoliday {
  global: boolean;
  counties: string[] | null;
}

const API_BASE_URL = 'https://date.nager.at/api/v3';
const SETTINGS_ID = 'default';

@Injectable()
export class HolidaysService {
  private availableCountriesCache: AvailableCountry[] | undefined;
  private readonly publicHolidaysCache = new Map<string, PublicHoliday[]>();

  constructor(private readonly prisma: PrismaService) {}

  async getAvailableCountries(): Promise<AvailableCountry[]> {
    if (this.availableCountriesCache) {
      return this.availableCountriesCache;
    }

    const data = await this.fetchJson(`${API_BASE_URL}/AvailableCountries`);
    if (
      !Array.isArray(data) ||
      !data.every(
        (country) =>
          this.isRecord(country) &&
          typeof country.countryCode === 'string' &&
          typeof country.name === 'string',
      )
    ) {
      throw new BadGatewayException('Nager.Date returned invalid country data');
    }

    this.availableCountriesCache = data.map((country) => ({
      countryCode: country.countryCode,
      name: country.name,
    }));
    return this.availableCountriesCache;
  }

  getSettings(): Promise<CompanySettings> {
    return this.prisma.companySettings.upsert({
      where: { id: SETTINGS_ID },
      update: {},
      create: {
        id: SETTINGS_ID,
        countryCode: 'DE',
        countryName: 'Germany',
      },
    });
  }

  updateSettings(dto: {
    countryCode: string;
    countryName: string;
  }): Promise<CompanySettings> {
    return this.prisma.companySettings.upsert({
      where: { id: SETTINGS_ID },
      update: {
        countryCode: dto.countryCode,
        countryName: dto.countryName,
      },
      create: {
        id: SETTINGS_ID,
        countryCode: dto.countryCode,
        countryName: dto.countryName,
      },
    });
  }

  async getPublicHolidays(
    year: number,
    countryCode?: string,
  ): Promise<PublicHoliday[]> {
    const selectedCountryCode =
      countryCode ?? (await this.getSettings()).countryCode;
    const cacheKey = `${selectedCountryCode}-${year}`;
    const cachedHolidays = this.publicHolidaysCache.get(cacheKey);
    if (cachedHolidays) {
      return cachedHolidays;
    }

    const data = await this.fetchJson(
      `${API_BASE_URL}/PublicHolidays/${year}/${encodeURIComponent(selectedCountryCode)}`,
    );
    if (
      !Array.isArray(data) ||
      !data.every((holiday) => this.isNagerHoliday(holiday))
    ) {
      throw new BadGatewayException('Nager.Date returned invalid holiday data');
    }

    const holidays = (data as NagerHoliday[])
      .filter((holiday) => holiday.global || holiday.counties === null)
      .map(({ date, localName, name }) => ({ date, localName, name }));
    this.publicHolidaysCache.set(cacheKey, holidays);
    return holidays;
  }

  private async fetchJson(url: string): Promise<unknown> {
    let response: Response;
    try {
      response = await fetch(url);
    } catch {
      throw new BadGatewayException('Unable to reach the Nager.Date API');
    }

    if (!response.ok) {
      throw new BadGatewayException(
        `Nager.Date API returned HTTP ${response.status}`,
      );
    }

    try {
      return (await response.json()) as unknown;
    } catch {
      throw new BadGatewayException('Nager.Date returned invalid JSON');
    }
  }

  private isNagerHoliday(value: unknown): value is NagerHoliday {
    return (
      this.isRecord(value) &&
      typeof value.date === 'string' &&
      typeof value.localName === 'string' &&
      typeof value.name === 'string' &&
      typeof value.global === 'boolean' &&
      (value.counties === null ||
        (Array.isArray(value.counties) &&
          value.counties.every((county) => typeof county === 'string')))
    );
  }

  private isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null;
  }
}
