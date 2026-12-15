import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { By } from '@angular/platform-browser';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { BaseChartDirective } from 'ng2-charts';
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
    monthlyAbsenceTrends: Array.from({ length: 12 }, (_, index) => {
      const employeeDaysByLeaveType = emptyCategoryTotals();
      if (index === 0) {
        employeeDaysByLeaveType.VACATION = 10.5;
      }

      return { month: index + 1, employeeDaysByLeaveType };
    }),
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
    expect(fixture.nativeElement.textContent).toContain('Loading monthly trends');
    expect(fixture.nativeElement.textContent).toContain('Loading categories');
    expect(fixture.nativeElement.textContent).toContain('Loading year comparison');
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
    const chartDirectives = fixture.debugElement.queryAll(By.directive(BaseChartDirective));
    expect(chartDirectives).toHaveLength(3);
    const monthlyChart = chartDirectives[0].injector.get(BaseChartDirective);
    expect(monthlyChart.data?.labels).toEqual([
      'January',
      'February',
      'March',
      'April',
      'May',
      'June',
      'July',
      'August',
      'September',
      'October',
      'November',
      'December',
    ]);
    expect(monthlyChart.data?.datasets).toHaveLength(makeAnalytics(year).categories.length);
    expect(monthlyChart.data?.datasets[0].data).toEqual([10.5, ...Array(11).fill(0)]);
    expect(monthlyChart.data?.datasets.slice(1).map((dataset) => dataset.data)).toEqual(
      makeAnalytics(year)
        .categories.slice(1)
        .map(() => Array(12).fill(0)),
    );
  });

  it('sorts category bars, preserves zero categories, and reuses category colors', () => {
    const fixture = TestBed.createComponent(AdminAnalytics);
    fixture.detectChanges();

    const year = new Date().getUTCFullYear();
    const report = makeAnalytics(year);
    report.kpis.totalApprovedAbsenceDays = 22.5;
    report.absenceByCategory = report.absenceByCategory.map((category) => {
      if (category.leaveType === 'SICK') {
        return { ...category, employeeDays: 15, percentageOfTotal: 66.7 };
      }
      if (category.leaveType === 'VACATION') {
        return { ...category, employeeDays: 7.5, percentageOfTotal: 33.3 };
      }
      return category;
    });

    httpTestingController.expectOne(`${endpoint}?year=${year}`).flush(report);
    fixture.detectChanges();

    const chartDirectives = fixture.debugElement.queryAll(By.directive(BaseChartDirective));
    const monthlyChart = chartDirectives[0].injector.get(BaseChartDirective);
    const categoryChart = chartDirectives[1].injector.get(BaseChartDirective);
    expect(categoryChart.data?.labels?.[0]).toBe('Sick');
    expect(categoryChart.data?.labels?.[1]).toBe('Vacation');
    expect(categoryChart.data?.labels).toContainEqual(['Educational', 'Leave']);
    expect(categoryChart.data?.datasets[0].data).toEqual([15, 7.5, 0, 0, 0, 0]);

    const sickMonthlyDataset = monthlyChart.data?.datasets.find(
      (dataset) => dataset.label === 'Sick',
    );
    const categoryColors = categoryChart.data?.datasets[0].backgroundColor;
    expect(Array.isArray(categoryColors)).toBe(true);
    if (Array.isArray(categoryColors)) {
      expect(categoryColors[0]).toBe(sickMonthlyDataset?.borderColor);
    }
  });

  it('shows an empty state when the reporting year has no approved absences', () => {
    const fixture = TestBed.createComponent(AdminAnalytics);
    fixture.detectChanges();

    const year = new Date().getUTCFullYear();
    const report = makeAnalytics(year);
    report.kpis.totalApprovedAbsenceDays = 0;
    report.kpis.averageMonthlyAbsenceDays = 0;
    report.kpis.mostCommonAbsenceCategory = null;
    report.absenceByCategory = report.absenceByCategory.map((category) => ({
      ...category,
      employeeDays: 0,
      percentageOfTotal: 0,
    }));

    httpTestingController.expectOne(`${endpoint}?year=${year}`).flush(report);
    fixture.detectChanges();

    const monthlySection = (fixture.nativeElement as HTMLElement)
      .querySelector('#monthly-trends-title')
      ?.closest('section');
    expect(monthlySection?.textContent).toContain(
      `No approved absences for ${year}. Monthly totals are zero.`,
    );
    expect(monthlySection?.querySelector('canvas')).toBeNull();
    const categoryChart = fixture.debugElement
      .queryAll(By.directive(BaseChartDirective))[0]
      .injector.get(BaseChartDirective);
    expect(categoryChart.data?.datasets[0].data).toEqual(
      Array(makeAnalytics(year).categories.length).fill(0),
    );
    expect(fixture.nativeElement.textContent).toContain(
      'returned categories are shown with zero days',
    );
  });

  it('shows an empty state when the API returns no absence categories', () => {
    const fixture = TestBed.createComponent(AdminAnalytics);
    fixture.detectChanges();

    const year = new Date().getUTCFullYear();
    const report = makeAnalytics(year);
    report.absenceByCategory = [];
    httpTestingController.expectOne(`${endpoint}?year=${year}`).flush(report);
    fixture.detectChanges();

    const categorySection = (fixture.nativeElement as HTMLElement)
      .querySelector('#category-absence-title')
      ?.closest('section');
    expect(categorySection?.textContent).toContain(`No category data is available for ${year}.`);
    expect(categorySection?.querySelector('canvas')).toBeNull();
  });

  it('compares grouped employee-day columns over equivalent included periods', () => {
    const fixture = TestBed.createComponent(AdminAnalytics);
    fixture.detectChanges();

    const year = new Date().getUTCFullYear();
    const report = makeAnalytics(year);
    report.yearComparison = Array.from({ length: 12 }, (_, index) => ({
      month: index + 1,
      selectedYearEmployeeDays: index === 0 ? 1.25 : index === 2 ? 3 : index > 2 ? 99 : 0,
      previousYearEmployeeDays: index === 0 ? 2.75 : index > 2 ? 99 : 0,
      selectedPeriodIncluded: index < 3,
      previousPeriodIncluded: index < 3,
    }));

    httpTestingController.expectOne(`${endpoint}?year=${year}`).flush(report);
    fixture.detectChanges();

    const comparisonChart = fixture.debugElement
      .queryAll(By.directive(BaseChartDirective))[2]
      .injector.get(BaseChartDirective);
    expect(comparisonChart.data?.labels).toEqual([
      'Jan',
      'Feb',
      'Mar',
      'Apr',
      'May',
      'Jun',
      'Jul',
      'Aug',
      'Sep',
      'Oct',
      'Nov',
      'Dec',
    ]);
    expect(comparisonChart.data?.datasets.map((dataset) => dataset.label)).toEqual([
      String(year - 1),
      String(year),
    ]);
    expect(comparisonChart.data?.datasets[0].data).toEqual([2.75, 0, 0, ...Array(9).fill(null)]);
    expect(comparisonChart.data?.datasets[1].data).toEqual([1.25, 0, 3, ...Array(9).fill(null)]);
    expect(comparisonChart.data?.datasets[0].backgroundColor).not.toBe(
      comparisonChart.data?.datasets[1].backgroundColor,
    );
    expect(comparisonChart.data?.datasets.every((dataset) => dataset.grouped)).toBe(true);
  });

  it('shows an empty state when the API returns no comparison months', () => {
    const fixture = TestBed.createComponent(AdminAnalytics);
    fixture.detectChanges();

    const year = new Date().getUTCFullYear();
    const report = makeAnalytics(year);
    report.yearComparison = [];
    httpTestingController.expectOne(`${endpoint}?year=${year}`).flush(report);
    fixture.detectChanges();

    const comparisonSection = (fixture.nativeElement as HTMLElement)
      .querySelector('#year-comparison-title')
      ?.closest('section');
    expect(comparisonSection?.textContent).toContain(
      `No comparable monthly employee-day data is available for ${year}.`,
    );
    expect(comparisonSection?.querySelector('canvas')).toBeNull();
  });

  it('shows a retryable error state for a failed monthly analytics request', () => {
    const fixture = TestBed.createComponent(AdminAnalytics);
    fixture.detectChanges();

    const year = new Date().getUTCFullYear();
    httpTestingController.expectOne(`${endpoint}?year=${year}`).flush(
      { message: 'Analytics temporarily unavailable' },
      {
        status: 500,
        statusText: 'Server Error',
      },
    );
    fixture.detectChanges();

    const monthlySection = (fixture.nativeElement as HTMLElement)
      .querySelector('#monthly-trends-title')
      ?.closest('section');
    expect(monthlySection?.querySelector('[role="alert"]')?.textContent).toContain(
      'Analytics temporarily unavailable',
    );
    expect(monthlySection?.querySelector('button')?.textContent).toContain('Try again');
    const categorySection = (fixture.nativeElement as HTMLElement)
      .querySelector('#category-absence-title')
      ?.closest('section');
    expect(categorySection?.querySelector('[role="alert"]')?.textContent).toContain(
      'Analytics temporarily unavailable',
    );
    const comparisonSection = (fixture.nativeElement as HTMLElement)
      .querySelector('#year-comparison-title')
      ?.closest('section');
    expect(comparisonSection?.querySelector('[role="alert"]')?.textContent).toContain(
      'Analytics temporarily unavailable',
    );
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
    let comparisonChart = fixture.debugElement
      .queryAll(By.directive(BaseChartDirective))[2]
      .injector.get(BaseChartDirective);
    expect(comparisonChart.data?.datasets.map((dataset) => dataset.label)).toEqual([
      String(year - 2),
      String(year - 1),
    ]);

    nextButton.click();
    fixture.detectChanges();
    httpTestingController.expectOne(`${endpoint}?year=${year}`).flush(makeAnalytics(year));
    fixture.detectChanges();
    expect(
      fixture.nativeElement.querySelector('[aria-label="Reporting year"]')?.textContent,
    ).toContain(String(year));
    comparisonChart = fixture.debugElement
      .queryAll(By.directive(BaseChartDirective))[2]
      .injector.get(BaseChartDirective);
    expect(comparisonChart.data?.datasets.map((dataset) => dataset.label)).toEqual([
      String(year - 1),
      String(year),
    ]);
  });
});
