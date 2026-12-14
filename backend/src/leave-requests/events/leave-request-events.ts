export interface LeaveRequestEvent {
  companyId: string;
  leaveRequestId: string;
}

export class LeaveRequestCreatedEvent implements LeaveRequestEvent {
  static readonly eventName = 'leave-request.created';

  constructor(
    readonly companyId: string,
    readonly leaveRequestId: string,
  ) {}
}

export class LeaveRequestApprovedEvent implements LeaveRequestEvent {
  static readonly eventName = 'leave-request.approved';

  constructor(
    readonly companyId: string,
    readonly leaveRequestId: string,
  ) {}
}

export class LeaveRequestRejectedEvent implements LeaveRequestEvent {
  static readonly eventName = 'leave-request.rejected';

  constructor(
    readonly companyId: string,
    readonly leaveRequestId: string,
  ) {}
}
