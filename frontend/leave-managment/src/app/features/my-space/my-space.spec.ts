import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { environment } from '../../../environments/environment';
import { MySpace } from './my-space';

function firstMondayOfYear(year: number): string {
  for (let day = 1; day <= 7; day += 1) {
    const date = new Date(Date.UTC(year, 0, day));
    if (date.getUTCDay() === 1) {
      return date.toISOString().slice(0, 10);
    }
  }
  throw new Error(`No Monday found in the first week of ${year}`);
}

function addOneDay(dateValue: string): string {
  const date = new Date(`${dateValue}T00:00:00.000Z`);
  date.setUTCDate(date.getUTCDate() + 1);
  return date.toISOString().slice(0, 10);
}

describe('MySpace holiday previews', () => {
  let httpTestingController: HttpTestingController;
  const leaveEndpoint = `${environment.apiUrl}/leave-requests`;
  const holidaysEndpoint = `${environment.apiUrl}/holidays`;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [MySpace],
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    httpTestingController = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpTestingController.verify();
  });

  function createPage() {
    const fixture = TestBed.createComponent(MySpace);
    fixture.detectChanges();
    httpTestingController
      .expectOne(`${leaveEndpoint}/my-balance`)
      .flush({ allowance: 20, used: 0, pending: 0, available: 20 });
    httpTestingController.expectOne(`${leaveEndpoint}/my-requests`).flush([]);
    fixture.detectChanges();
    return fixture;
  }

  it('fetches current-year holidays and excludes them in the live request preview', () => {
    const fixture = createPage();
    const requestButton = Array.from(
      fixture.nativeElement.querySelectorAll('button') as NodeListOf<HTMLButtonElement>,
    ).find((button) => button.textContent?.includes('Request Leave'));
    requestButton?.click();
    fixture.detectChanges();

    const year = new Date().getUTCFullYear();
    const holidayDate = firstMondayOfYear(year);
    httpTestingController.expectOne(`${holidaysEndpoint}?year=${year}`).flush([
      {
        date: holidayDate,
        localName: 'Regional holiday',
        name: 'Public holiday',
      },
    ]);
    fixture.detectChanges();

    const startDate = fixture.nativeElement.querySelector('#startDate') as HTMLInputElement;
    startDate.value = holidayDate;
    startDate.dispatchEvent(new Event('input', { bubbles: true }));
    const endDate = fixture.nativeElement.querySelector('#endDate') as HTMLInputElement;
    endDate.value = addOneDay(holidayDate);
    endDate.dispatchEvent(new Event('input', { bubbles: true }));
    fixture.detectChanges();

    const feedback = fixture.nativeElement.querySelector(
      '[aria-live="polite"].rounded-xl',
    ) as HTMLElement;
    expect(feedback.textContent).toContain('1 working day');
    expect(feedback.textContent).toContain('weekends and 1 public holiday excluded');
    const submitButton = fixture.nativeElement.querySelector(
      'button[type="submit"]',
    ) as HTMLButtonElement;
    expect(submitButton.disabled).toBe(false);
  });

  it('fetches another holiday year when a request crosses into it', () => {
    const fixture = createPage();
    const requestButton = Array.from(
      fixture.nativeElement.querySelectorAll('button') as NodeListOf<HTMLButtonElement>,
    ).find((button) => button.textContent?.includes('Request Leave'));
    requestButton?.click();
    fixture.detectChanges();

    const year = new Date().getUTCFullYear();
    httpTestingController.expectOne(`${holidaysEndpoint}?year=${year}`).flush([]);

    const startDate = fixture.nativeElement.querySelector('#startDate') as HTMLInputElement;
    startDate.value = `${year}-12-30`;
    startDate.dispatchEvent(new Event('input', { bubbles: true }));
    const endDate = fixture.nativeElement.querySelector('#endDate') as HTMLInputElement;
    endDate.value = `${year + 1}-01-02`;
    endDate.dispatchEvent(new Event('input', { bubbles: true }));
    fixture.detectChanges();

    httpTestingController.expectOne(`${holidaysEndpoint}?year=${year + 1}`).flush([]);
  });
});
