import { ConfigService } from '@nestjs/config';
import { beforeEach, describe, expect, it } from 'vitest';
import { LeaveRequestSlackTemplates } from './leave-request-slack.templates.js';

describe('LeaveRequestSlackTemplates', () => {
  let templates: LeaveRequestSlackTemplates;

  beforeEach(() => {
    templates = new LeaveRequestSlackTemplates(
      new ConfigService({ FRONTEND_ORIGIN: 'https://timeoff.example.test' }),
    );
  });

  it('formats a created request and builds its link from configured origin', () => {
    const result = templates.leaveRequestCreated({
      requestId: 'request-123',
      employeeName: 'Ada Lovelace',
      leaveType: 'VACATION',
      startDate: new Date('2026-07-01T00:00:00.000Z'),
      endDate: new Date('2026-07-03T00:00:00.000Z'),
      workingDays: 2.5,
      employeeComment: '  Visiting family\nand friends. ',
      teamLeaderName: 'Grace Hopper',
    });

    expect(result).toEqual({
      subject: 'New leave request',
      text: [
        'Employee: Ada Lovelace',
        'Leave type: Vacation',
        'Start date: 2026-07-01',
        'End date: 2026-07-03',
        'Requested days: 2.5 days',
        'Employee comment: Visiting family and friends.',
        'Team Leader responsible: Grace Hopper',
      ].join('\n'),
      links: [
        {
          label: 'View request in TimeOff',
          url: 'https://timeoff.example.test/team-approvals?requestId=request-123',
        },
      ],
    });
  });

  it('omits a blank employee comment and formats a single requested day', () => {
    const result = templates.leaveRequestCreated({
      requestId: 'request-123',
      employeeName: 'Ada Lovelace',
      leaveType: 'SICK',
      startDate: new Date('2026-07-01T00:00:00.000Z'),
      endDate: new Date('2026-07-01T00:00:00.000Z'),
      workingDays: 1,
      employeeComment: ' \n ',
      teamLeaderName: 'Grace Hopper',
    });

    expect(result.text).toContain('Leave type: Sick leave');
    expect(result.text).toContain('Requested days: 1 day');
    expect(result.text).not.toContain('Employee comment:');
  });

  it.each([
    ['approved', 'Approved'],
    ['rejected', 'Rejected'],
  ] as const)(
    'formats a %s decision with the decision-maker and no unrelated personal data',
    (status, decision) => {
      const request = {
        employeeName: 'Ada Lovelace',
        leaveType: 'VACATION' as const,
        startDate: new Date('2026-07-01T00:00:00.000Z'),
        endDate: new Date('2026-07-03T00:00:00.000Z'),
        teamLeaderName: 'Grace Hopper',
      };
      const result =
        status === 'approved'
          ? templates.leaveRequestApproved(request)
          : templates.leaveRequestRejected(request);

      expect(result.subject).toBe(`Leave request ${status}`);
      expect(result.text).toContain('Employee: Ada Lovelace');
      expect(result.text).toContain('Leave period: 2026-07-01 to 2026-07-03');
      expect(result.text).toContain(`Decision: ${decision}`);
      expect(result.text).toContain('Team Leader: Grace Hopper');
      expect(result.text).not.toContain('employee@example.com');
      expect(result).not.toHaveProperty('links');
    },
  );
});
