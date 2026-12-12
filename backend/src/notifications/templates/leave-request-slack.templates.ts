import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { LeaveType } from '@prisma/client';
import type { NotificationMessage } from '../notifications.types.js';

type SlackTemplateContent = Pick<
  NotificationMessage,
  'subject' | 'text' | 'links'
>;

interface LeaveRequestTemplateDetails {
  requestId: string;
  employeeName: string;
  leaveType: LeaveType;
  startDate: Date;
  endDate: Date;
}

interface CreatedLeaveRequestTemplateDetails extends LeaveRequestTemplateDetails {
  workingDays: number;
  employeeComment: string | null;
  teamLeaderName: string;
}

interface DecisionLeaveRequestTemplateDetails extends Omit<
  LeaveRequestTemplateDetails,
  'requestId'
> {
  teamLeaderName: string;
}

const LEAVE_TYPE_LABELS: Record<LeaveType, string> = {
  VACATION: 'Vacation',
  SICK: 'Sick leave',
  PERSONAL: 'Personal day',
  CHILD_SICK: 'Child sick leave',
  EDUCATIONAL_LEAVE: 'Educational leave',
  FAMILY_CARE: 'Family care',
};

@Injectable()
export class LeaveRequestSlackTemplates {
  private readonly frontendOrigin: string;

  constructor(config: ConfigService) {
    this.frontendOrigin = config.getOrThrow<string>('FRONTEND_ORIGIN');
  }

  leaveRequestCreated(
    request: CreatedLeaveRequestTemplateDetails,
  ): SlackTemplateContent {
    const lines = [
      `Employee: ${this.inlineText(request.employeeName)}`,
      `Leave type: ${LEAVE_TYPE_LABELS[request.leaveType]}`,
      `Start date: ${this.formatDate(request.startDate)}`,
      `End date: ${this.formatDate(request.endDate)}`,
      `Requested days: ${this.formatDays(request.workingDays)}`,
    ];
    const comment = request.employeeComment?.trim();
    if (comment) {
      lines.push(`Employee comment: ${this.inlineText(comment)}`);
    }
    lines.push(
      `Team Leader responsible: ${this.inlineText(request.teamLeaderName)}`,
    );

    return {
      subject: 'New leave request',
      text: lines.join('\n'),
      links: [
        {
          label: 'View request in TimeOff',
          url: this.requestUrl(request.requestId),
        },
      ],
    };
  }

  leaveRequestApproved(
    request: DecisionLeaveRequestTemplateDetails,
  ): SlackTemplateContent {
    return this.leaveRequestDecision(request, 'Approved');
  }

  leaveRequestRejected(
    request: DecisionLeaveRequestTemplateDetails,
  ): SlackTemplateContent {
    return this.leaveRequestDecision(request, 'Rejected');
  }

  private leaveRequestDecision(
    request: DecisionLeaveRequestTemplateDetails,
    decision: 'Approved' | 'Rejected',
  ): SlackTemplateContent {
    return {
      subject: `Leave request ${decision.toLowerCase()}`,
      text: [
        `Employee: ${this.inlineText(request.employeeName)}`,
        `Leave period: ${this.formatDate(request.startDate)} to ${this.formatDate(request.endDate)}`,
        `Decision: ${decision}`,
        `Team Leader: ${this.inlineText(request.teamLeaderName)}`,
      ].join('\n'),
    };
  }

  private requestUrl(requestId: string): string {
    const url = new URL('/team-approvals', this.frontendOrigin);
    url.searchParams.set('requestId', requestId);
    return url.toString();
  }

  private formatDate(date: Date): string {
    return date.toISOString().slice(0, 10);
  }

  private formatDays(days: number): string {
    const formattedDays = new Intl.NumberFormat('en-US', {
      maximumFractionDigits: 2,
    }).format(days);
    return `${formattedDays} ${days === 1 ? 'day' : 'days'}`;
  }

  private inlineText(value: string): string {
    return value.replace(/\s+/g, ' ').trim();
  }
}
