import { DatePipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, computed, effect, inject, signal } from '@angular/core';
import { finalize } from 'rxjs';
import {
  AvailabilityStatus,
  LeaveType,
  TeamLeaderSummary,
  User,
  UserAvailability,
} from '../../../core/models/models';
import { CompanyAvailabilityParams, UsersService } from '../../../core/services/users.service';

type StatusFilter = AvailabilityStatus | 'ALL';
type DateFilter = 'startDate' | 'endDate';

function todayDateInputValue(): string {
  const date = new Date();
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

@Component({
  selector: 'app-admin-availability',
  imports: [DatePipe],
  templateUrl: './availability.html',
})
export class AdminAvailability {
  private readonly usersService = inject(UsersService);
  private readonly refreshToken = signal(0);

  protected readonly startDate = signal(todayDateInputValue());
  protected readonly endDate = signal(todayDateInputValue());
  protected readonly statusFilter = signal<StatusFilter>('ALL');
  protected readonly teamLeaderFilter = signal('');
  protected readonly availability = signal<UserAvailability[] | null>(null);
  protected readonly isLoading = signal(true);
  protected readonly loadError = signal<string | null>(null);
  protected readonly teamLeaders = signal<TeamLeaderSummary[]>([]);
  protected readonly isTeamLeadersLoading = signal(true);
  protected readonly teamLeadersError = signal<string | null>(null);

  protected readonly availabilityParams = computed<CompanyAvailabilityParams>(() => {
    const status = this.statusFilter();
    const teamLeaderId = this.teamLeaderFilter();
    return {
      startDate: this.startDate(),
      endDate: this.endDate(),
      ...(status === 'ALL' ? {} : { status }),
      ...(teamLeaderId ? { teamLeaderId } : {}),
    };
  });
  protected readonly presentCount = computed(
    () => this.availability()?.filter((person) => person.presenceStatus === 'PRESENT').length ?? 0,
  );
  protected readonly absentCount = computed(
    () => this.availability()?.filter((person) => person.presenceStatus === 'ABSENT').length ?? 0,
  );

  private readonly availabilityEffect = effect((onCleanup) => {
    const params = this.availabilityParams();
    this.refreshToken();
    this.isLoading.set(true);
    this.loadError.set(null);
    this.availability.set(null);

    const subscription = this.usersService
      .getCompanyAvailability(params)
      .pipe(finalize(() => this.isLoading.set(false)))
      .subscribe({
        next: (availability) => this.availability.set(availability),
        error: (error: unknown) => {
          this.loadError.set(this.getErrorMessage(error));
        },
      });

    onCleanup(() => subscription.unsubscribe());
  });

  constructor() {
    this.loadTeamLeaders();
  }

  protected setDateFilter(filter: DateFilter, event: Event): void {
    const input = event.target;
    if (!(input instanceof HTMLInputElement)) {
      return;
    }

    if (filter === 'startDate') {
      this.startDate.set(input.value);
    } else {
      this.endDate.set(input.value);
    }
  }

  protected setStatusFilter(status: StatusFilter): void {
    this.statusFilter.set(status);
  }

  protected setTeamLeaderFilter(event: Event): void {
    const select = event.target;
    if (select instanceof HTMLSelectElement) {
      this.teamLeaderFilter.set(select.value);
    }
  }

  protected resetFilters(): void {
    this.startDate.set(todayDateInputValue());
    this.endDate.set(todayDateInputValue());
    this.statusFilter.set('ALL');
    this.teamLeaderFilter.set('');
  }

  protected refreshAvailability(): void {
    this.refreshToken.update((token) => token + 1);
  }

  protected refreshTeamLeaders(): void {
    this.loadTeamLeaders();
  }

  protected roleClass(role: User['role']): string {
    switch (role) {
      case 'ADMINISTRATOR':
        return 'bg-purple-50 text-purple-700 ring-purple-200';
      case 'TEAM_LEADER':
        return 'bg-indigo-50 text-indigo-700 ring-indigo-200';
      case 'EMPLOYEE':
        return 'bg-slate-100 text-slate-700 ring-slate-200';
    }
  }

  protected roleLabel(role: User['role']): string {
    switch (role) {
      case 'ADMINISTRATOR':
        return 'Administrator';
      case 'TEAM_LEADER':
        return 'Team Leader';
      case 'EMPLOYEE':
        return 'Employee';
    }
  }

  protected leaveTypeLabel(type: LeaveType): string {
    switch (type) {
      case 'VACATION':
        return 'Vacation';
      case 'PERSONAL':
        return 'Personal day';
      case 'SICK':
        return 'Sick leave';
    }
  }

  protected userInitials(fullName: string): string {
    return (
      fullName
        .trim()
        .split(/\s+/)
        .slice(0, 2)
        .map((part) => part.charAt(0))
        .join('')
        .toUpperCase() || 'U'
    );
  }

  private loadTeamLeaders(): void {
    this.isTeamLeadersLoading.set(true);
    this.teamLeadersError.set(null);
    this.usersService
      .getUsers()
      .pipe(finalize(() => this.isTeamLeadersLoading.set(false)))
      .subscribe({
        next: (users) => {
          this.teamLeaders.set(
            users
              .filter((user) => user.role === 'TEAM_LEADER' && user.isActive !== false)
              .map(({ id, fullName }) => ({ id, fullName })),
          );
        },
        error: (error: unknown) => {
          this.teamLeadersError.set(this.getErrorMessage(error));
        },
      });
  }

  private getErrorMessage(error: unknown): string {
    if (error instanceof HttpErrorResponse) {
      const responseMessage =
        typeof error.error === 'object' && error.error !== null ? error.error['message'] : null;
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
