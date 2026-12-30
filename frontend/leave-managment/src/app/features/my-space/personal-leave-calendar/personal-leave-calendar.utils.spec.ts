import { LeaveRequest } from '../../../core/models/models';
import { buildPersonalCalendarWeeks } from './personal-leave-calendar.utils';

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
    workingDays: 3,
    reason: null,
    reviewerComment: null,
    status,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  };
}

describe('buildPersonalCalendarWeeks', () => {
  it('keeps multi-week requests continuous across month boundaries and does not duplicate requests', () => {
    const request = makeRequest('cross-month', 'APPROVED', '2026-04-30', '2026-05-04');
    const weeks = buildPersonalCalendarWeeks(2026, 4, [request, { ...request }], '2026-05-01');
    const segments = weeks.flatMap((week) =>
      week.events.filter((event) => event.request.id === request.id),
    );

    expect(segments).toHaveLength(2);
    expect(segments[0]).toMatchObject({
      startColumn: 3,
      endColumn: 6,
      continuesBefore: false,
      continuesAfter: true,
    });
    expect(segments[1]).toMatchObject({
      startColumn: 0,
      endColumn: 0,
      continuesBefore: true,
      continuesAfter: false,
    });
    expect(
      weeks.flatMap((week) => week.dates).find((day) => day.date === '2026-05-01'),
    ).toMatchObject({
      isCurrentMonth: true,
      isToday: true,
    });
  });

  it('includes pending requests and excludes rejected and cancelled requests', () => {
    const weeks = buildPersonalCalendarWeeks(2026, 4, [
      makeRequest('approved', 'APPROVED', '2026-05-05', '2026-05-05'),
      makeRequest('pending', 'PENDING', '2026-05-06', '2026-05-06'),
      makeRequest('rejected', 'REJECTED', '2026-05-07', '2026-05-07'),
      makeRequest('cancelled', 'CANCELLED', '2026-05-08', '2026-05-08'),
    ]);

    expect(weeks.flatMap((week) => week.events.map((event) => event.request.id))).toEqual([
      'approved',
      'pending',
    ]);
  });

  it('marks public holidays by their ISO calendar date', () => {
    const holiday = {
      date: '2026-05-04',
      localName: 'May Day',
      name: 'Labor Day',
    };
    const weeks = buildPersonalCalendarWeeks(2026, 4, [], '2026-05-01', [holiday]);

    expect(
      weeks.flatMap((week) => week.dates).find((day) => day.date === holiday.date),
    ).toMatchObject({ holiday });
    expect(
      weeks.flatMap((week) => week.dates).find((day) => day.date === '2026-05-05')?.holiday,
    ).toBeNull();
  });
});
