import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { environment } from '../../../environments/environment';
import { HolidaysService } from './holidays.service';

describe('HolidaysService', () => {
  let service: HolidaysService;
  let httpTestingController: HttpTestingController;
  const endpoint = `${environment.apiUrl}/holidays`;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), HolidaysService],
    });
    service = TestBed.inject(HolidaysService);
    httpTestingController = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpTestingController.verify();
  });

  it('gets available countries, settings, and regional options', () => {
    service.getAvailableCountries().subscribe();
    const countries = httpTestingController.expectOne(`${endpoint}/countries`);
    expect(countries.request.method).toBe('GET');
    countries.flush([{ countryCode: 'DE', name: 'Germany' }]);

    service.getSettings().subscribe();
    const settings = httpTestingController.expectOne(`${endpoint}/settings`);
    expect(settings.request.method).toBe('GET');
    settings.flush({
      id: 'default',
      countryCode: 'DE',
      countryName: 'Germany',
      regionCode: 'DE-BY',
    });

    service.getAvailableRegions('DE').subscribe();
    const regions = httpTestingController.expectOne(`${endpoint}/regions?countryCode=DE`);
    expect(regions.request.method).toBe('GET');
    regions.flush([{ regionCode: 'DE-BY', name: 'Bavaria' }]);
  });

  it('updates the company location and fetches holidays by year', () => {
    const payload = {
      countryCode: 'DE',
      countryName: 'Germany',
      regionCode: 'DE-BY',
    };
    service.updateSettings(payload).subscribe();
    const update = httpTestingController.expectOne(`${endpoint}/settings`);
    expect(update.request.method).toBe('PATCH');
    expect(update.request.body).toEqual(payload);
    update.flush({ id: 'default', ...payload });

    service.getPublicHolidays(2026).subscribe();
    const holidays = httpTestingController.expectOne(`${endpoint}?year=2026`);
    expect(holidays.request.method).toBe('GET');
    holidays.flush([{ date: '2026-01-01', localName: 'Neujahr', name: 'New Year' }]);
  });
});
