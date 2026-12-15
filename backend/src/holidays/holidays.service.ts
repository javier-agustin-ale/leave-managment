import {
  BadGatewayException,
  BadRequestException,
  Injectable,
} from '@nestjs/common';
import type { CompanySettings } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service.js';

export interface AvailableCountry {
  countryCode: string;
  name: string;
}

export interface AvailableRegion {
  regionCode: string;
  name: string;
}

export interface PublicHoliday {
  date: string;
  localName: string;
  name: string;
}

interface NagerHoliday {
  date: string;
  name: string;
  localName?: string;
  countryCode: string;
  nationalHoliday?: boolean;
  subdivisionCodes?: string[] | null;
  holidayTypes: string[];
}

interface LegacyNagerHoliday {
  date: string;
  name: string;
  localName: string;
  countryCode: string;
  global: boolean;
  counties: string[] | null;
  types: string[];
}

interface NagerCountry {
  countryCode: string;
  name: string;
}

const API_BASE_URL = 'https://nagerholidays.com/api/v4';
const LEGACY_API_BASE_URL = 'https://date.nager.at/api/v3';
const V4_FIRST_SUPPORTED_HOLIDAY_YEAR = 2025;
const GERMAN_STATES: AvailableRegion[] = [
  { regionCode: 'DE-BW', name: 'Baden-Württemberg' },
  { regionCode: 'DE-BY', name: 'Bavaria' },
  { regionCode: 'DE-BE', name: 'Berlin' },
  { regionCode: 'DE-BB', name: 'Brandenburg' },
  { regionCode: 'DE-HB', name: 'Bremen' },
  { regionCode: 'DE-HH', name: 'Hamburg' },
  { regionCode: 'DE-HE', name: 'Hesse' },
  { regionCode: 'DE-MV', name: 'Mecklenburg-Vorpommern' },
  { regionCode: 'DE-NI', name: 'Lower Saxony' },
  { regionCode: 'DE-NW', name: 'North Rhine-Westphalia' },
  { regionCode: 'DE-RP', name: 'Rhineland-Palatinate' },
  { regionCode: 'DE-SL', name: 'Saarland' },
  { regionCode: 'DE-SN', name: 'Saxony' },
  { regionCode: 'DE-ST', name: 'Saxony-Anhalt' },
  { regionCode: 'DE-SH', name: 'Schleswig-Holstein' },
  { regionCode: 'DE-TH', name: 'Thuringia' },
];

@Injectable()
export class HolidaysService {
  private availableCountriesCache: AvailableCountry[] | undefined;
  private readonly availableRegionsCache = new Map<string, AvailableRegion[]>();
  private readonly nagerHolidaysCache = new Map<string, NagerHoliday[]>();
  private readonly publicHolidaysCache = new Map<string, PublicHoliday[]>();

  constructor(private readonly prisma: PrismaService) {}

  async getAvailableCountries(): Promise<AvailableCountry[]> {
    if (this.availableCountriesCache) {
      return this.availableCountriesCache;
    }

    const data = await this.fetchJson(`${API_BASE_URL}/Countries/Available`);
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

    this.availableCountriesCache = (data as NagerCountry[]).map((country) => ({
      countryCode: country.countryCode,
      name: country.name,
    }));
    return this.availableCountriesCache;
  }

  async getAvailableRegions(countryCode: string): Promise<AvailableRegion[]> {
    const cachedRegions = this.availableRegionsCache.get(countryCode);
    if (cachedRegions) {
      return cachedRegions;
    }

    if (countryCode === 'DE') {
      this.availableRegionsCache.set(countryCode, GERMAN_STATES);
      return GERMAN_STATES;
    }

    const year = new Date().getUTCFullYear();
    const holidays = await this.getNagerHolidays(year, countryCode);
    const regionCodes = new Set<string>();
    for (const holiday of holidays) {
      for (const regionCode of holiday.subdivisionCodes ?? []) {
        regionCodes.add(regionCode);
      }
    }

    const regions = [...regionCodes]
      .sort()
      .map((regionCode) => ({ regionCode, name: regionCode }));
    this.availableRegionsCache.set(countryCode, regions);
    return regions;
  }

  getSettings(companyId: string): Promise<CompanySettings> {
    return this.prisma.companySettings.upsert({
      where: { companyId },
      update: {},
      create: {
        id: companyId,
        companyId,
        countryCode: 'DE',
        countryName: 'Germany',
        regionCode: null,
      },
    });
  }

  updateSettings(
    companyId: string,
    dto: {
      countryCode: string;
      countryName: string;
      regionCode?: string | null;
    },
  ): Promise<CompanySettings> {
    if (dto.regionCode && !dto.regionCode.startsWith(`${dto.countryCode}-`)) {
      throw new BadRequestException(
        'The selected region does not belong to the selected country',
      );
    }

    return this.prisma.companySettings.upsert({
      where: { companyId },
      update: {
        countryCode: dto.countryCode,
        countryName: dto.countryName,
        regionCode: dto.regionCode ?? null,
      },
      create: {
        id: companyId,
        companyId,
        countryCode: dto.countryCode,
        countryName: dto.countryName,
        regionCode: dto.regionCode ?? null,
      },
    });
  }

  async getPublicHolidays(
    companyId: string,
    year: number,
    countryCode?: string,
    regionCode?: string,
  ): Promise<PublicHoliday[]> {
    let selectedCountryCode = countryCode;
    let selectedRegionCode = regionCode;
    if (selectedCountryCode === undefined) {
      const settings = await this.getSettings(companyId);
      selectedCountryCode = settings.countryCode;
      selectedRegionCode ??= settings.regionCode ?? undefined;
    }

    const cacheKey = `${selectedCountryCode}-${selectedRegionCode ?? 'national'}-${year}`;
    const cachedHolidays = this.publicHolidaysCache.get(cacheKey);
    if (cachedHolidays) {
      return cachedHolidays;
    }

    const nagerHolidays = await this.getNagerHolidays(
      year,
      selectedCountryCode,
    );
    const holidays = nagerHolidays
      .filter(
        (holiday) =>
          holiday.nationalHoliday === true ||
          holiday.subdivisionCodes === null ||
          (selectedRegionCode !== undefined &&
            holiday.subdivisionCodes?.includes(selectedRegionCode)),
      )
      .map(({ date, localName, name }) => ({
        date,
        localName: localName || name,
        name,
      }));
    this.publicHolidaysCache.set(cacheKey, holidays);
    return holidays;
  }

  private async getNagerHolidays(
    year: number,
    countryCode: string,
  ): Promise<NagerHoliday[]> {
    const cacheKey = `${countryCode}-${year}`;
    const cachedHolidays = this.nagerHolidaysCache.get(cacheKey);
    if (cachedHolidays) {
      return cachedHolidays;
    }

    if (year < V4_FIRST_SUPPORTED_HOLIDAY_YEAR) {
      const data = await this.fetchJson(
        `${LEGACY_API_BASE_URL}/PublicHolidays/${year}/${encodeURIComponent(countryCode)}`,
      );
      if (
        !Array.isArray(data) ||
        !data.every((holiday) => this.isLegacyNagerHoliday(holiday))
      ) {
        throw new BadGatewayException(
          'Nager.Date returned invalid historical holiday data',
        );
      }

      const holidays = (data as LegacyNagerHoliday[]).map((holiday) => ({
        date: holiday.date,
        name: holiday.name,
        localName: holiday.localName,
        countryCode: holiday.countryCode,
        nationalHoliday: holiday.global,
        subdivisionCodes: holiday.counties,
        holidayTypes: holiday.types,
      }));
      this.nagerHolidaysCache.set(cacheKey, holidays);
      return holidays;
    }

    const data = await this.fetchJson(
      `${API_BASE_URL}/Holidays/${encodeURIComponent(countryCode)}/${year}`,
    );
    if (
      !Array.isArray(data) ||
      !data.every((holiday) => this.isNagerHoliday(holiday))
    ) {
      throw new BadGatewayException('Nager.Date returned invalid holiday data');
    }

    const holidays = data as NagerHoliday[];
    this.nagerHolidaysCache.set(cacheKey, holidays);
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
      typeof value.name === 'string' &&
      typeof value.countryCode === 'string' &&
      (value.nationalHoliday === undefined ||
        typeof value.nationalHoliday === 'boolean') &&
      Array.isArray(value.holidayTypes) &&
      value.holidayTypes.every(
        (holidayType) => typeof holidayType === 'string',
      ) &&
      (value.localName === undefined || typeof value.localName === 'string') &&
      (value.subdivisionCodes === undefined ||
        value.subdivisionCodes === null ||
        (Array.isArray(value.subdivisionCodes) &&
          value.subdivisionCodes.every((code) => typeof code === 'string')))
    );
  }

  private isLegacyNagerHoliday(value: unknown): value is LegacyNagerHoliday {
    return (
      this.isRecord(value) &&
      typeof value.date === 'string' &&
      typeof value.name === 'string' &&
      typeof value.localName === 'string' &&
      typeof value.countryCode === 'string' &&
      typeof value.global === 'boolean' &&
      (value.counties === null ||
        (Array.isArray(value.counties) &&
          value.counties.every((code) => typeof code === 'string'))) &&
      Array.isArray(value.types) &&
      value.types.every((holidayType) => typeof holidayType === 'string')
    );
  }

  private isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null;
  }
}
