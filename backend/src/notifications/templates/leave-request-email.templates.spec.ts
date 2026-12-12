import { ConfigService } from '@nestjs/config';
import { beforeEach, describe, expect, it } from 'vitest';
import { LeaveRequestEmailTemplates } from './leave-request-email.templates.js';

describe('LeaveRequestEmailTemplates', () => {
  let templates: LeaveRequestEmailTemplates;

  beforeEach(() => {
    templates = new LeaveRequestEmailTemplates(
      new ConfigService({ FRONTEND_ORIGIN: 'https://timeoff.example.test' }),
    );
  });

  it('renders a new request with requested details, optional comment, and review link', () => {
    const result = templates.leaveRequestCreated({
      requestId: 'request-123',
      employeeName: 'Ada Lovelace',
      leaveType: 'VACATION',
      startDate: new Date('2026-07-01T00:00:00.000Z'),
      endDate: new Date('2026-07-03T00:00:00.000Z'),
      workingDays: 2.5,
      employeeComment: 'Visiting family.',
    });

    expect(result.subject).toBe('New leave request');
    expect(result.text).toContain('Employee: Ada Lovelace');
    expect(result.text).toContain('Leave type: Vacation');
    expect(result.text).toContain('Start date: July 1, 2026');
    expect(result.text).toContain('End date: July 3, 2026');
    expect(result.text).toContain('Requested days: 2.5 days');
    expect(result.text).toContain('Comment: Visiting family.');
    expect(result.text).toContain(
      'https://timeoff.example.test/team-approvals?requestId=request-123',
    );
    expect(result.html).toContain('Review request');
    expect(result.html).toContain(
      'https://timeoff.example.test/team-approvals?requestId=request-123',
    );
    expect(result.html).toContain('<meta name="viewport"');
    expect(result.html).toContain('@media only screen and (max-width: 600px)');
  });

  it('omits a blank comment and escapes user-provided HTML', () => {
    const result = templates.leaveRequestCreated({
      requestId: 'request-123',
      employeeName: '<img src=x onerror=alert(1)>',
      leaveType: 'SICK',
      startDate: new Date('2026-07-01T00:00:00.000Z'),
      endDate: new Date('2026-07-01T00:00:00.000Z'),
      workingDays: 1,
      employeeComment: '  \n ',
    });

    expect(result.text).toContain('Requested days: 1 day');
    expect(result.text).not.toContain('Comment:');
    expect(result.html).toContain('&lt;img src=x onerror=alert(1)&gt;');
    expect(result.html).not.toContain('<img src=x');
  });

  it.each([
    ['approved', 'Approved'],
    ['rejected', 'Rejected'],
  ] as const)(
    'renders a request %s notification with decision details and employee link',
    (status, decision) => {
      const request = {
        requestId: 'request-123',
        leaveType: 'PERSONAL' as const,
        startDate: new Date('2026-07-01T00:00:00.000Z'),
        endDate: new Date('2026-07-03T00:00:00.000Z'),
        teamLeaderName: 'Grace Hopper',
      };
      const result =
        status === 'approved'
          ? templates.leaveRequestApproved(request)
          : templates.leaveRequestRejected(request);

      expect(result.subject).toBe(`Your leave request was ${status}`);
      expect(result.text).toContain(`Decision: ${decision}`);
      expect(result.text).toContain(
        'Leave period: July 1, 2026 – July 3, 2026',
      );
      expect(result.text).toContain('Team Leader: Grace Hopper');
      expect(result.text).toContain('https://timeoff.example.test/my-space');
      expect(result.html).toContain('View your request in TimeOff');
      expect(result.html).not.toContain('employee@example.com');
    },
  );
});
