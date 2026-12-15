import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { environment } from '../../../../environments/environment';
import { CompanyHolidayLocation } from './company-holiday-location';

const endpoint = `${environment.apiUrl}/holidays`;

describe('CompanyHolidayLocation', () => {
  let fixture: ComponentFixture<CompanyHolidayLocation>;
  let httpTestingController: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [CompanyHolidayLocation],
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    fixture = TestBed.createComponent(CompanyHolidayLocation);
    httpTestingController = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpTestingController.verify();
  });

  it('searches and saves the company country and region', () => {
    fixture.detectChanges();
    httpTestingController.expectOne(`${endpoint}/settings`).flush({
      id: 'default',
      countryCode: 'DE',
      countryName: 'Germany',
      regionCode: null,
    });
    httpTestingController
      .expectOne(`${endpoint}/regions?countryCode=DE`)
      .flush([{ regionCode: 'DE-BY', name: 'Bavaria' }]);
    fixture.detectChanges();

    Array.from(fixture.nativeElement.querySelectorAll('button') as NodeListOf<HTMLButtonElement>)
      .find((button) => button.textContent?.includes('Change Country & State'))
      ?.click();
    fixture.detectChanges();

    httpTestingController.expectOne(`${endpoint}/countries`).flush([
      { countryCode: 'DE', name: 'Germany' },
      { countryCode: 'US', name: 'United States' },
    ]);
    httpTestingController
      .expectOne(`${endpoint}/regions?countryCode=DE`)
      .flush([{ regionCode: 'DE-BY', name: 'Bavaria' }]);
    fixture.detectChanges();

    const countrySearch = fixture.nativeElement.querySelector(
      '#holiday-country-search',
    ) as HTMLInputElement;
    countrySearch.value = 'united';
    countrySearch.dispatchEvent(new Event('input', { bubbles: true }));
    fixture.detectChanges();

    const countrySelect = fixture.nativeElement.querySelector(
      '#holiday-country',
    ) as HTMLSelectElement;
    countrySelect.value = 'US';
    countrySelect.dispatchEvent(new Event('change', { bubbles: true }));
    fixture.detectChanges();
    httpTestingController
      .expectOne(`${endpoint}/regions?countryCode=US`)
      .flush([{ regionCode: 'US-CA', name: 'US-CA' }]);
    fixture.detectChanges();

    const regionSelect = fixture.nativeElement.querySelector(
      '#holiday-region',
    ) as HTMLSelectElement;
    regionSelect.value = 'US-CA';
    regionSelect.dispatchEvent(new Event('change', { bubbles: true }));
    fixture.detectChanges();
    Array.from(fixture.nativeElement.querySelectorAll('button') as NodeListOf<HTMLButtonElement>)
      .find((button) => button.textContent?.includes('Save location'))
      ?.click();
    fixture.detectChanges();

    const updateRequest = httpTestingController.expectOne(`${endpoint}/settings`);
    expect(updateRequest.request.method).toBe('PATCH');
    expect(updateRequest.request.body).toEqual({
      countryCode: 'US',
      countryName: 'United States',
      regionCode: 'US-CA',
    });
    updateRequest.flush({
      id: 'default',
      countryCode: 'US',
      countryName: 'United States',
      regionCode: 'US-CA',
    });
    fixture.detectChanges();

    httpTestingController
      .expectOne(`${endpoint}/regions?countryCode=US`)
      .flush([{ regionCode: 'US-CA', name: 'US-CA' }]);
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('Company holiday location updated.');
    expect(fixture.nativeElement.textContent).toContain('United States (US)');
  });
});
