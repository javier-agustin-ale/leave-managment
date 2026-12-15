import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { environment } from '../../../environments/environment';
import { CompanyAnalyticsResponse } from '../models/models';
import { CompanyAnalyticsService } from './company-analytics.service';

describe('CompanyAnalyticsService', () => {
  let service: CompanyAnalyticsService;
  let httpTestingController: HttpTestingController;
  const endpoint = `${environment.apiUrl}/analytics/company`;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), CompanyAnalyticsService],
    });
    service = TestBed.inject(CompanyAnalyticsService);
    httpTestingController = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpTestingController.verify();
  });

  it('requests analytics for the selected year', () => {
    let response: CompanyAnalyticsResponse | undefined;
    service.getCompanyAnalytics(2026).subscribe((result) => {
      response = result;
    });

    const request = httpTestingController.expectOne(`${endpoint}?year=2026`);
    expect(request.request.method).toBe('GET');
    request.flush({ year: 2026 });

    expect(response?.year).toBe(2026);
  });
});
