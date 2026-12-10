import { DatePipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import {
  Component,
  HostListener,
  computed,
  effect,
  inject,
  signal,
} from '@angular/core';
import { FormField, disabled, form, required } from '@angular/forms/signals';
import { finalize } from 'rxjs';
import {
  CreateLeaveRequestPayload,
  LeaveRequestsService,
} from '../../core/services/leave-requests.service';
import {
  HolidaysService,
  PublicHoliday,
} from '../../core/services/holidays.service';
import {
  LeaveRequest,
  LeaveStatus,
  TeamLeaderSummary,
  LeaveType,
  VacationBalance,
} from '../../core/models/models';
import { calculateWorkingDays } from '../../shared/utils/working-days.util';

interface LeaveRequestDraft {
  type: LeaveType;
  startDate: string;
  endDate: string;
  reason: string;
  backupTeamLeaderId: string;
}

const EMPTY_DRAFT: LeaveRequestDraft = {
  type: 'VACATION',
  startDate: '',
  endDate: '',
  reason: '',
  backupTeamLeaderId: '',
};

@Component({
  selector: 'app-my-space',
  imports: [DatePipe, FormField],
  templateUrl: './my-space.html',
})
export class MySpace {
  private readonly leaveRequestsService = inject(LeaveRequestsService);
  private readonly holidaysService = inject(HolidaysService);
  private readonly loadingHolidayYears = new Set<number>();
  private readonly holidayRetryToken = signal(0);

  protected readonly balance = signal<VacationBalance | null>(null);
  protected readonly requests = signal<LeaveRequest[]>([]);
  protected readonly isBalanceLoading = signal(true);
  protected readonly isRequestsLoading = signal(true);
  protected readonly balanceError = signal<string | null>(null);
  protected readonly requestsError = signal<string | null>(null);
  protected readonly isRequestModalOpen = signal(false);
  protected readonly isSubmitting = signal(false);
  protected readonly submitError = signal<string | null>(null);
  protected readonly backupReviewers = signal<TeamLeaderSummary[]>([]);
  protected readonly isBackupReviewersLoading = signal(false);
  protected readonly backupReviewersError = signal<string | null>(null);
  protected readonly successMessage = signal<string | null>(null);
  protected readonly cancellingRequestId = signal<string | null>(null);
  protected readonly confirmingRequestId = signal<string | null>(null);
  protected readonly holidayDates = signal<Set<string>>(new Set());
  protected readonly loadedHolidayYears = signal<Set<number>>(new Set());
  protected readonly isLoadingHolidays = signal(false);
  protected readonly holidayError = signal<string | null>(null);
  protected readonly requestDraft = signal<LeaveRequestDraft>({
    ...EMPTY_DRAFT,
  });
  protected readonly requestForm = form(this.requestDraft, (path) => {
    required(path.startDate, { message: 'Choose a start date.' });
    required(path.endDate, { message: 'Choose an end date.' });
    disabled(path.backupTeamLeaderId, {
      when: () =>
        this.isBackupReviewersLoading() || this.backupReviewers().length === 0,
    });
  });
  protected readonly sortedRequests = computed(() =>
    [...this.requests()].sort(
      (left, right) =>
        new Date(right.createdAt).getTime() -
        new Date(left.createdAt).getTime(),
    ),
  );
  protected readonly previewWorkingDays = computed(() => {
    const { startDate, endDate } = this.requestDraft();
    return calculateWorkingDays(startDate, endDate, this.holidayDates());
  });
  protected readonly hasValidDateRange = computed(() => {
    const { startDate, endDate } = this.requestDraft();
    return Boolean(startDate && endDate && endDate >= startDate);
  });
  protected readonly publicHolidayCount = computed(() => {
    const { startDate, endDate } = this.requestDraft();
    if (!this.hasValidDateRange()) {
      return 0;
    }

    return [...this.holidayDates()].filter((date) => {
      if (date < startDate || date > endDate) {
        return false;
      }
      const weekday = new Date(`${date}T00:00:00.000Z`).getUTCDay();
      return weekday !== 0 && weekday !== 6;
    }).length;
  });
  protected readonly requestHolidayDataReady = computed(() =>
    this.requestHolidayYears().every((year) => this.loadedHolidayYears().has(year)),
  );
  protected readonly exceedsBalance = computed(() => {
    const draft = this.requestDraft();
    const available = this.balance()?.available;
    return (
      draft.type === 'VACATION' &&
      available !== undefined &&
      this.hasValidDateRange() &&
      this.previewWorkingDays() > available
    );
  });
  protected readonly canSubmit = computed(
    () => {
      const draft = this.requestDraft();
      return (
        this.requestForm().valid() &&
        this.hasValidDateRange() &&
        this.requestHolidayDataReady() &&
        this.previewWorkingDays() > 0 &&
        !this.exceedsBalance() &&
        (draft.type !== 'VACATION' || this.balance() !== null) &&
        !this.isSubmitting()
      );
    },
  );

  private readonly requestHolidayEffect = effect(() => {
    if (!this.isRequestModalOpen()) {
      return;
    }

    this.holidayRetryToken();
    for (const year of this.requestHolidayYears()) {
      this.loadHolidayYear(year);
    }
  });

  constructor() {
    this.refreshData();
  }

  protected refreshData(): void {
    this.loadBalance();
    this.loadRequests();
  }

  protected openRequestModal(): void {
    this.requestDraft.set({ ...EMPTY_DRAFT });
    this.submitError.set(null);
    this.loadBackupReviewers();
    this.isRequestModalOpen.set(true);
  }

  protected retryBackupReviewers(): void {
    this.loadBackupReviewers();
  }

  protected closeRequestModal(): void {
    if (!this.isSubmitting()) {
      this.isRequestModalOpen.set(false);
      this.submitError.set(null);
    }
  }

  protected submitRequest(event: SubmitEvent): void {
    event.preventDefault();
    this.requestForm().markAsTouched();

    if (!this.canSubmit()) {
      return;
    }

    const draft = this.requestDraft();
    const payload: CreateLeaveRequestPayload = {
      type: draft.type,
      startDate: draft.startDate,
      endDate: draft.endDate,
      ...(draft.reason.trim() ? { reason: draft.reason.trim() } : {}),
      ...(draft.backupTeamLeaderId
        ? { backupTeamLeaderId: draft.backupTeamLeaderId }
        : {}),
    };

    this.submitError.set(null);
    this.isSubmitting.set(true);
    this.leaveRequestsService
      .createRequest(payload)
      .pipe(finalize(() => this.isSubmitting.set(false)))
      .subscribe({
        next: () => {
          this.isRequestModalOpen.set(false);
          this.successMessage.set('Your leave request has been submitted.');
          this.refreshData();
        },
        error: (error: unknown) => {
          this.submitError.set(this.getErrorMessage(error));
        },
      });
  }

  protected requestCancellation(request: LeaveRequest): void {
    if (request.status !== 'PENDING') {
      return;
    }

    this.confirmingRequestId.update((currentId) =>
      currentId === request.id ? null : request.id,
    );
  }

  protected cancelRequest(request: LeaveRequest): void {
    if (request.status !== 'PENDING') {
      return;
    }

    this.cancellingRequestId.set(request.id);
    this.leaveRequestsService
      .cancelRequest(request.id)
      .pipe(finalize(() => this.cancellingRequestId.set(null)))
      .subscribe({
        next: () => {
          this.confirmingRequestId.set(null);
          this.successMessage.set('Your leave request has been cancelled.');
          this.refreshData();
        },
        error: (error: unknown) => {
          this.requestsError.set(this.getErrorMessage(error));
          this.confirmingRequestId.set(null);
        },
      });
  }

  protected dismissSuccessMessage(): void {
    this.successMessage.set(null);
  }

  protected retryPublicHolidays(): void {
    this.holidayError.set(null);
    this.holidayRetryToken.update((token) => token + 1);
  }

  protected dismissCancellationConfirmation(): void {
    this.confirmingRequestId.set(null);
  }

  protected typeLabel(type: LeaveType): string {
    switch (type) {
      case 'VACATION':
        return 'Vacation';
      case 'PERSONAL':
        return 'Personal Day';
      case 'SICK':
        return 'Sick Leave';
    }
  }

  protected typeClass(type: LeaveType): string {
    switch (type) {
      case 'VACATION':
        return 'bg-indigo-50 text-indigo-700';
      case 'PERSONAL':
        return 'bg-violet-50 text-violet-700';
      case 'SICK':
        return 'bg-sky-50 text-sky-700';
    }
  }

  protected statusClass(status: LeaveStatus): string {
    switch (status) {
      case 'PENDING':
        return 'bg-amber-50 text-amber-700';
      case 'APPROVED':
        return 'bg-emerald-50 text-emerald-700';
      case 'REJECTED':
        return 'bg-rose-50 text-rose-700';
      case 'CANCELLED':
        return 'bg-slate-100 text-slate-600';
    }
  }

  protected trackRequest(_index: number, request: LeaveRequest): string {
    return request.id;
  }

  @HostListener('document:keydown.escape')
  protected onEscape(): void {
    if (this.isRequestModalOpen()) {
      this.closeRequestModal();
    }
  }

  private loadBalance(): void {
    this.isBalanceLoading.set(true);
    this.balanceError.set(null);
    this.leaveRequestsService
      .getMyBalance()
      .pipe(finalize(() => this.isBalanceLoading.set(false)))
      .subscribe({
        next: (balance) => this.balance.set(balance),
        error: (error: unknown) => {
          this.balanceError.set(this.getErrorMessage(error));
        },
      });
  }

  private loadBackupReviewers(): void {
    this.isBackupReviewersLoading.set(true);
    this.backupReviewersError.set(null);
    this.leaveRequestsService
      .getBackupReviewers()
      .pipe(finalize(() => this.isBackupReviewersLoading.set(false)))
      .subscribe({
        next: (reviewers) => this.backupReviewers.set(reviewers),
        error: (error: unknown) => {
          this.backupReviewersError.set(this.getErrorMessage(error));
        },
      });
  }

  private requestHolidayYears(): number[] {
    const draft = this.requestDraft();
    const years = [draft.startDate, draft.endDate]
      .filter((date) => /^\d{4}-\d{2}-\d{2}$/.test(date))
      .map((date) => Number(date.slice(0, 4)))
      .filter((year) => year >= 1 && year <= 9999);

    return years.length > 0
      ? [...new Set(years)]
      : [new Date().getUTCFullYear()];
  }

  private loadHolidayYear(year: number): void {
    if (
      this.loadedHolidayYears().has(year) ||
      this.loadingHolidayYears.has(year)
    ) {
      return;
    }

    this.loadingHolidayYears.add(year);
    this.isLoadingHolidays.set(true);
    this.holidayError.set(null);
    this.holidaysService
      .getPublicHolidays(year)
      .pipe(
        finalize(() => {
          this.loadingHolidayYears.delete(year);
          this.isLoadingHolidays.set(this.loadingHolidayYears.size > 0);
        }),
      )
      .subscribe({
        next: (holidays: PublicHoliday[]) => {
          const nextDates = new Set(this.holidayDates());
          for (const holiday of holidays) {
            nextDates.add(holiday.date);
          }
          this.holidayDates.set(nextDates);
          this.loadedHolidayYears.update((years) => new Set(years).add(year));
        },
        error: (error: unknown) => {
          this.holidayError.set(this.getErrorMessage(error));
        },
      });
  }

  private loadRequests(): void {
    this.isRequestsLoading.set(true);
    this.requestsError.set(null);
    this.leaveRequestsService
      .getMyRequests()
      .pipe(finalize(() => this.isRequestsLoading.set(false)))
      .subscribe({
        next: (requests) => this.requests.set(requests),
        error: (error: unknown) => {
          this.requestsError.set(this.getErrorMessage(error));
        },
      });
  }

  private getErrorMessage(error: unknown): string {
    if (error instanceof HttpErrorResponse) {
      const responseMessage =
        typeof error.error === 'object' && error.error !== null
          ? error.error['message']
          : null;
      if (typeof responseMessage === 'string') {
        return responseMessage;
      }
      if (
        Array.isArray(responseMessage) &&
        responseMessage.every((message: unknown) => typeof message === 'string')
      ) {
        return responseMessage.join(' ');
      }
      if (error.status === 0) {
        return 'We couldn’t reach the server. Check your connection and try again.';
      }
    }

    return 'Something went wrong. Please try again.';
  }
}
