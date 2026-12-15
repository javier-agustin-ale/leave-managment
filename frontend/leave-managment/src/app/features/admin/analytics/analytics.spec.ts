import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { environment } from '../../../../environments/environment';
import { CompanyAnalyticsResponse, LeaveType } from '../../../core/models/models';
import { AdminAnalytics } from './analytics';

function makeAnalytics(year: number): CompanyAnalyticsResponse {
  const categories: LeaveType[] = [
    'VACATION',
    'SICK',
    'CHILD_SICK',
    'EDUCATIONAL_LEAVE',
    'FAMILY_CARE',
    'PERSONAL',
  ];
  const emptyCategoryTotals = (): Record<LeaveType, number> => ({
    VACATION: 0,
    SICK: 0,
    CHILD_SICK: 0,
    EDUCATIONAL_LEAVE: 0,
    FAMILY_CARE: 0,
    PERSONAL: 0,
  });

  return {
    year,
    previousYear: year - 1,
    generatedAt: `${year}-06-01T00:00:00.000Z`,
    reportingPeriod: {
      startDate: `${year}-01-01`,
      endDate: `${year}-06-01`,
      isPartialYear: true,
    },
    comparisonPeriod: {
      selectedYearStartDate: `${year}-01-01`,
      selectedYearEndDate: `${year}-06-01`,
      previousYearStartDate: `${year - 1}-01-01`,
      previousYearEndDate: `${year - 1}-06-01`,
      isPartial: true,
    },
    categories,
    kpis: {
      totalApprovedAbsenceDays: 10.5,
      averageMonthlyAbsenceDays: 1.75,
      mostCommonAbsenceCategory: 'VACATION',
      previousYearTotalAbsenceDays: 8,
    },
    monthlyAbsenceTrends: Array.from({ length: 12 }, (_, index) => ({
      month: index + 1,
      employeeDaysByLeaveType: emptyCategoryTotals(),
    })),
    absenceByCategory: categories.map((leaveType) => ({
      leaveType,
      employeeDays: leaveType === 'VACATION' ? 10.5 : 0,
      percentageOfTotal: leaveType === 'VACATION' ? 100 : 0,
    })),
    yearComparison: Array.from({ length: 12 }, (_, index) => ({
      month: index + 1,
      selectedYearEmployeeDays: 0,
      previousYearEmployeeDays: 0,
      selectedPeriodIncluded: index < 6,
      previousPeriodIncluded: index < 6,
    })),
  };
}

describe('AdminAnalytics', () => {
  let httpTestingController: HttpTestingController;
  const endpoint = `${environment.apiUrl}/analytics/company`;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [AdminAnalytics],
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    httpTestingController = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpTestingController.verify();
  });

  it('renders the dashboard structure and KPI data for the current UTC year', () => {
    const fixture = TestBed.createComponent(AdminAnalytics);
    fixture.detectChanges();

    const year = new Date().getUTCFullYear();
    const request = httpTestingController.expectOne(`${endpoint}?year=${year}`);
    expect(request.request.method).toBe('GET');
    request.flush(makeAnalytics(year));
    fixture.detectChanges();

    const page = fixture.nativeElement as HTMLElement;
    expect(page.querySelector('h1')?.textContent).toContain('Company Analytics');
    expect(page.querySelector('[aria-label="Reporting year"]')?.textContent).toContain(
      String(year),
    );
    expect(page.textContent).toContain('Total Absence Days');
    expect(page.textContent).toContain('Average Monthly Absences');
    expect(page.textContent).toContain('Most Common Category');
    expect(page.textContent).toContain('Previous Year');
    expect(page.textContent).toContain('10.5');
    expect(page.textContent).toContain('Vacation');
    expect(page.querySelector('#monthly-trends-title')?.textContent).toContain(
      'Monthly Absence Trends',
    );
    expect(page.querySelector('#category-absence-title')?.textContent).toContain(
      'Absence by Category',
    );
    expect(page.querySelector('#year-comparison-title')?.textContent).toContain('Year Comparison');
    expect(page.querySelectorAll('canvas')).toHaveLength(3);
  });

  it('reloads analytics from the year arrow controls', () => {
    const fixture = TestBed.createComponent(AdminAnalytics);
    fixture.detectChanges();

    const year = new Date().getUTCFullYear();
    httpTestingController.expectOne(`${endpoint}?year=${year}`).flush(makeAnalytics(year));
    fixture.detectChanges();

    const previousButton = fixture.nativeElement.querySelector(
      '[aria-label="Previous reporting year"]',
    ) as HTMLButtonElement;
    const nextButton = fixture.nativeElement.querySelector(
      '[aria-label="Next reporting year"]',
    ) as HTMLButtonElement;
    expect(nextButton.disabled).toBe(true);

    previousButton.click();
    fixture.detectChanges();

    const request = httpTestingController.expectOne(`${endpoint}?year=${year - 1}`);
    request.flush(makeAnalytics(year - 1));
    fixture.detectChanges();
    expect(
      fixture.nativeElement.querySelector('[aria-label="Reporting year"]')?.textContent,
    ).toContain(String(year - 1));

    nextButton.click();
    fixture.detectChanges();
    httpTestingController.expectOne(`${endpoint}?year=${year}`).flush(makeAnalytics(year));
    fixture.detectChanges();
    expect(
      fixture.nativeElement.querySelector('[aria-label="Reporting year"]')?.textContent,
    ).toContain(String(year));
  });
});
