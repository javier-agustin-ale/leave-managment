import { TestBed } from '@angular/core/testing';
import { LeaveRequest } from '../../../core/models/models';
import { PersonalLeaveCalendar } from './personal-leave-calendar';

function firstMondayOfCurrentMonth(): string {
  const now = new Date();
  for (let day = 1; day <= 7; day += 1) {
    const date = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), day));
    if (date.getUTCDay() === 1) {
      return date.toISOString().slice(0, 10);
    }
  }
  throw new Error('No Monday found in the current month');
}

function makeRequest(
  id: string,
  status: LeaveRequest['status'],
  startDate: string,
  endDate: string,
): LeaveRequest {
  return {
    id,
    userId: 'user-id',
    type: 'VACATION',
    startDate: `${startDate}T00:00:00.000Z`,
    endDate: `${endDate}T00:00:00.000Z`,
    startAfternoon: false,
    endMorning: false,
    workingDays: 2,
    reason: null,
    reviewerComment: null,
    status,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  };
}

describe('PersonalLeaveCalendar', () => {
  it('shows approved decision details and pending approval details on selection', () => {
    const approvedStart = firstMondayOfCurrentMonth();
    const approved = {
      ...makeRequest('approved', 'APPROVED', approvedStart, approvedStart),
      reviewer: { id: 'reviewer-id', fullName: 'Alex Reviewer' },
      reviewedAt: '2026-01-15T12:00:00.000Z',
      reviewerComment: 'Enjoy your time off.',
    };
    const pendingStart = new Date(`${approvedStart}T00:00:00.000Z`);
    pendingStart.setUTCDate(pendingStart.getUTCDate() + 1);
    const pendingDate = pendingStart.toISOString().slice(0, 10);
    const fixture = TestBed.createComponent(PersonalLeaveCalendar);
    fixture.componentRef.setInput('requests', [
      approved,
      makeRequest('pending', 'PENDING', pendingDate, pendingDate),
    ]);
    fixture.detectChanges();

    const approvedEntry = fixture.nativeElement.querySelector(
      'button[aria-label^="Vacation, approved"]',
    ) as HTMLButtonElement;
    approvedEntry.click();
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('Alex Reviewer');
    expect(fixture.nativeElement.textContent).toContain('Decision date');
    expect(fixture.nativeElement.textContent).toContain('Enjoy your time off.');

    const pendingEntry = fixture.nativeElement.querySelector(
      'button[aria-label^="Vacation, pending"]',
    ) as HTMLButtonElement;
    pendingEntry.click();
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('This request is awaiting approval.');
    expect(fixture.nativeElement.textContent).not.toContain('Alex Reviewer');
    expect(fixture.nativeElement.textContent).not.toContain('Enjoy your time off.');
  });

  it('navigates months and returns to the current month with Today', () => {
    const fixture = TestBed.createComponent(PersonalLeaveCalendar);
    fixture.componentRef.setInput('requests', []);
    fixture.detectChanges();
    const originalMonth = fixture.nativeElement.querySelector('h2').textContent.trim();

    const nextMonthButton = fixture.nativeElement.querySelector(
      'button[aria-label="Next month"]',
    ) as HTMLButtonElement;
    nextMonthButton.click();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('h2').textContent.trim()).not.toBe(originalMonth);

    const todayButton = Array.from(
      fixture.nativeElement.querySelectorAll('button') as NodeListOf<HTMLButtonElement>,
    ).find((button) => button.textContent?.trim() === 'Today');
    todayButton?.click();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('h2').textContent.trim()).toBe(originalMonth);
  });
});
