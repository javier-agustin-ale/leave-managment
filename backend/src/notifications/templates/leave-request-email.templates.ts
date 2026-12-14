import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { LeaveType } from '@prisma/client';
import { LEAVE_TYPE_LABELS } from './leave-type-labels.js';

interface LeaveRequestTemplateDetails {
  requestId: string;
  leaveType: LeaveType;
  startDate: Date;
  endDate: Date;
}

interface CreatedLeaveRequestTemplateDetails extends LeaveRequestTemplateDetails {
  employeeName: string;
  workingDays: number;
  employeeComment: string | null;
}

interface DecisionLeaveRequestTemplateDetails extends LeaveRequestTemplateDetails {
  teamLeaderName: string;
}

interface EmailTemplateContent {
  subject: string;
  text: string;
  html: string;
}

interface EmailTemplateField {
  label: string;
  value: string;
}

@Injectable()
export class LeaveRequestEmailTemplates {
  private readonly frontendOrigin: string;

  constructor(config: ConfigService) {
    this.frontendOrigin = config.getOrThrow<string>('FRONTEND_ORIGIN');
  }

  leaveRequestCreated(
    request: CreatedLeaveRequestTemplateDetails,
  ): EmailTemplateContent {
    const fields: EmailTemplateField[] = [
      { label: 'Employee', value: request.employeeName },
      { label: 'Leave type', value: LEAVE_TYPE_LABELS[request.leaveType] },
      { label: 'Start date', value: this.formatDate(request.startDate) },
      { label: 'End date', value: this.formatDate(request.endDate) },
      { label: 'Requested days', value: this.formatDays(request.workingDays) },
    ];
    const comment = request.employeeComment?.trim();
    if (comment) {
      fields.push({ label: 'Comment', value: comment });
    }

    return this.render(
      'New leave request',
      'A new leave request needs your review.',
      fields,
      'Review request',
      this.requestUrl('/team-approvals', request.requestId),
    );
  }

  leaveRequestApproved(
    request: DecisionLeaveRequestTemplateDetails,
  ): EmailTemplateContent {
    return this.leaveRequestDecision(request, 'Approved');
  }

  leaveRequestRejected(
    request: DecisionLeaveRequestTemplateDetails,
  ): EmailTemplateContent {
    return this.leaveRequestDecision(request, 'Rejected');
  }

  private leaveRequestDecision(
    request: DecisionLeaveRequestTemplateDetails,
    decision: 'Approved' | 'Rejected',
  ): EmailTemplateContent {
    return this.render(
      `Your leave request was ${decision.toLowerCase()}`,
      `Your leave request was ${decision.toLowerCase()}.`,
      [
        { label: 'Decision', value: decision },
        {
          label: 'Leave period',
          value: `${this.formatDate(request.startDate)} – ${this.formatDate(request.endDate)}`,
        },
        { label: 'Team Leader', value: request.teamLeaderName },
      ],
      'View your request in TimeOff',
      this.requestUrl('/my-space'),
    );
  }

  private render(
    subject: string,
    introduction: string,
    fields: EmailTemplateField[],
    actionLabel: string,
    actionUrl: string,
  ): EmailTemplateContent {
    const text = [
      subject,
      '',
      introduction,
      '',
      ...fields.map(({ label, value }) => `${label}: ${value}`),
      '',
      `${actionLabel}: ${actionUrl}`,
    ].join('\n');

    const rows = fields
      .map(
        ({ label, value }) => `
          <tr>
            <th align="left" scope="row" style="padding: 12px 16px; color: #475569; font-size: 14px; font-weight: 500; vertical-align: top;">${this.escapeHtml(label)}</th>
            <td align="right" style="padding: 12px 16px; color: #0f172a; font-size: 14px; font-weight: 600; vertical-align: top; white-space: pre-wrap; overflow-wrap: anywhere;">${this.escapeHtml(value)}</td>
          </tr>`,
      )
      .join('');

    const html = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <style>
      @media only screen and (max-width: 600px) {
        .email-container { width: 100% !important; }
        .email-content { padding: 24px 18px !important; }
        .email-title { font-size: 24px !important; }
      }
    </style>
  </head>
  <body style="margin: 0; padding: 0; background-color: #f1f5f9; font-family: Arial, Helvetica, sans-serif; color: #0f172a;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="width: 100%; background-color: #f1f5f9;">
      <tr>
        <td align="center" style="padding: 32px 12px;">
          <table role="presentation" class="email-container" width="600" cellspacing="0" cellpadding="0" style="width: 100%; max-width: 600px; background-color: #ffffff; border: 1px solid #e2e8f0; border-radius: 16px;">
            <tr>
              <td class="email-content" style="padding: 36px;">
                <p style="margin: 0 0 24px; color: #4f46e5; font-size: 14px; font-weight: 700; letter-spacing: 0.04em;">TIMEOFF</p>
                <h1 class="email-title" style="margin: 0 0 12px; color: #0f172a; font-size: 28px; line-height: 1.25;">${this.escapeHtml(subject)}</h1>
                <p style="margin: 0 0 24px; color: #475569; font-size: 16px; line-height: 1.6;">${this.escapeHtml(introduction)}</p>
                <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="width: 100%; border-collapse: collapse; border: 1px solid #e2e8f0; border-radius: 12px;">
                  ${rows}
                </table>
                <table role="presentation" cellspacing="0" cellpadding="0" style="margin-top: 28px;">
                  <tr>
                    <td align="center" bgcolor="#4f46e5" style="border-radius: 10px;">
                      <a href="${this.escapeHtml(actionUrl)}" style="display: inline-block; padding: 13px 20px; color: #ffffff; font-size: 14px; font-weight: 700; text-decoration: none;">${this.escapeHtml(actionLabel)}</a>
                    </td>
                  </tr>
                </table>
                <p style="margin: 28px 0 0; color: #64748b; font-size: 12px; line-height: 1.5;">This is an automated notification from TimeOff.</p>
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`;

    return { subject, text, html };
  }

  private requestUrl(path: string, requestId?: string): string {
    const url = new URL(path, this.frontendOrigin);
    if (requestId) {
      url.searchParams.set('requestId', requestId);
    }
    return url.toString();
  }

  private formatDate(date: Date): string {
    return new Intl.DateTimeFormat('en-US', {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
      timeZone: 'UTC',
    }).format(date);
  }

  private formatDays(days: number): string {
    const count = new Intl.NumberFormat('en-US', {
      maximumFractionDigits: 2,
    }).format(days);
    return `${count} ${days === 1 ? 'day' : 'days'}`;
  }

  private escapeHtml(value: string): string {
    return value
      .replaceAll('&', '&amp;')
      .replaceAll('<', '&lt;')
      .replaceAll('>', '&gt;')
      .replaceAll('"', '&quot;')
      .replaceAll("'", '&#39;');
  }
}
