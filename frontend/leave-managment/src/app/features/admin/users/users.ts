import { HttpErrorResponse } from '@angular/common/http';
import { Component, HostListener, computed, inject, signal } from '@angular/core';
import { FormField, disabled, email, form, min, required } from '@angular/forms/signals';
import { finalize } from 'rxjs';
import { AdminUser, Role } from '../../../core/models/models';
import {
  CreateUserPayload,
  UpdateUserPayload,
  UsersService,
} from '../../../core/services/users.service';

type RoleFilter = Role | 'ALL';

interface UserDraft {
  firstName: string;
  lastName: string;
  email: string;
  role: Role;
  annualVacationAllowance: number;
  childCount: number;
  teamLeaderId: string;
  isActive: boolean;
}

const EMPTY_DRAFT: UserDraft = {
  firstName: '',
  lastName: '',
  email: '',
  role: 'EMPLOYEE',
  annualVacationAllowance: 20,
  childCount: 0,
  teamLeaderId: '',
  isActive: true,
};

@Component({
  selector: 'app-admin-users',
  imports: [FormField],
  templateUrl: './users.html',
})
export class AdminUsers {
  private readonly usersService = inject(UsersService);

  protected readonly users = signal<AdminUser[] | null>(null);
  protected readonly isLoading = signal(true);
  protected readonly loadError = signal<string | null>(null);
  protected readonly searchTerm = signal('');
  protected readonly roleFilter = signal<RoleFilter>('ALL');
  protected readonly showInactive = signal(false);
  protected readonly editingUser = signal<AdminUser | null>(null);
  protected readonly userDraft = signal<UserDraft>({ ...EMPTY_DRAFT });
  protected readonly isUserModalOpen = signal(false);
  protected readonly isSubmitting = signal(false);
  protected readonly submitError = signal<string | null>(null);
  protected readonly successMessage = signal<string | null>(null);
  protected readonly temporaryPassword = signal<string | null>(null);
  protected readonly copyMessage = signal<string | null>(null);
  protected readonly deactivatingUserId = signal<string | null>(null);

  protected readonly userForm = form(this.userDraft, (path) => {
    required(path.firstName, { message: 'Enter the employee’s first name.' });
    required(path.lastName, { message: 'Enter the employee’s last name.' });
    required(path.email, { message: 'Enter an email address.' });
    email(path.email, { message: 'Enter a valid email address.' });

    min(path.annualVacationAllowance, 0, {
      message: 'Vacation quota cannot be negative.',
    });

    min(path.childCount, 0, {
      message: 'Number of children cannot be negative.',
    });

    disabled(path.email, { when: () => this.editingUser() !== null });
  });

  protected readonly visibleUsers = computed(() => {
    const users = this.users();

    if (!users) {
      return [];
    }

    const search = this.searchTerm().trim().toLocaleLowerCase();
    const role = this.roleFilter();

    return users.filter((user) => {
      const matchesSearch =
        !search ||
        user.fullName.toLocaleLowerCase().includes(search) ||
        user.email.toLocaleLowerCase().includes(search);

      return (
        (this.showInactive() || this.isActive(user)) &&
        (role === 'ALL' || user.role === role) &&
        matchesSearch
      );
    });
  });

  protected readonly assignableLeaders = computed(
    () =>
      this.users()?.filter(
        (user) =>
          this.isActive(user) && user.role === 'TEAM_LEADER' && user.id !== this.editingUser()?.id,
      ) ?? [],
  );

  constructor() {
    this.refreshUsers();
  }

  protected refreshUsers(): void {
    this.isLoading.set(true);
    this.loadError.set(null);

    this.usersService
      .getUsers()
      .pipe(finalize(() => this.isLoading.set(false)))
      .subscribe({
        next: (users) => this.users.set(users),
        error: (error: unknown) => {
          this.loadError.set(this.getErrorMessage(error));
        },
      });
  }

  protected openCreateModal(): void {
    this.editingUser.set(null);
    this.userDraft.set({ ...EMPTY_DRAFT });
    this.submitError.set(null);
    this.isUserModalOpen.set(true);
  }

  protected openEditModal(user: AdminUser): void {
    const nameParts = user.fullName.trim().split(/\s+/);
    const firstName = nameParts.shift() ?? '';

    this.editingUser.set(user);

    this.userDraft.set({
      firstName,
      lastName: nameParts.join(' '),
      email: user.email,
      role: user.role,
      annualVacationAllowance: user.annualVacationAllowance,
      childCount: user.childCount,
      teamLeaderId: user.teamLeaderId ?? '',
      isActive: this.isActive(user),
    });

    this.submitError.set(null);
    this.isUserModalOpen.set(true);
  }

  protected closeUserModal(): void {
    if (this.isSubmitting()) {
      return;
    }

    this.isUserModalOpen.set(false);
    this.submitError.set(null);
  }

  protected saveUser(event: SubmitEvent): void {
    event.preventDefault();
    this.userForm().markAsTouched();

    if (this.userForm().invalid() || this.isSubmitting()) {
      return;
    }

    const draft = this.userDraft();
    const fullName = `${draft.firstName.trim()} ${draft.lastName.trim()}`.trim();

    this.submitError.set(null);
    this.isSubmitting.set(true);

    const editingUser = this.editingUser();

    if (editingUser) {
      const payload: UpdateUserPayload = {
        fullName,
        role: draft.role,
        annualVacationAllowance: draft.annualVacationAllowance,
        childCount: draft.childCount,
        teamLeaderId: draft.teamLeaderId || null,
        isActive: draft.isActive,
      };

      this.usersService
        .updateUser(editingUser.id, payload)
        .pipe(finalize(() => this.isSubmitting.set(false)))
        .subscribe({
          next: () => this.finishSave('User changes saved.'),
          error: (error: unknown) => {
            this.submitError.set(this.getErrorMessage(error));
          },
        });

      return;
    }

    const payload: CreateUserPayload = {
      email: draft.email.trim(),
      fullName,
      role: draft.role,
      annualVacationAllowance: draft.annualVacationAllowance,
      childCount: draft.childCount,
      ...(draft.teamLeaderId ? { teamLeaderId: draft.teamLeaderId } : {}),
    };

    this.usersService
      .createUser(payload)
      .pipe(finalize(() => this.isSubmitting.set(false)))
      .subscribe({
        next: (createdUser) =>
          this.finishSave('User created successfully.', createdUser.temporaryPassword),
        error: (error: unknown) => {
          this.submitError.set(this.getErrorMessage(error));
        },
      });
  }

  protected deactivateUser(user: AdminUser): void {
    if (
      !this.isActive(user) ||
      this.deactivatingUserId() !== null ||
      !window.confirm(`Deactivate ${user.fullName}?`)
    ) {
      return;
    }

    this.deactivatingUserId.set(user.id);

    this.usersService
      .deactivateUser(user.id)
      .pipe(finalize(() => this.deactivatingUserId.set(null)))
      .subscribe({
        next: () => {
          this.successMessage.set(`${user.fullName} has been deactivated.`);
          this.temporaryPassword.set(null);
          this.copyMessage.set(null);
          this.refreshUsers();
        },
        error: (error: unknown) => {
          this.loadError.set(this.getErrorMessage(error));
        },
      });
  }

  protected setSearchTerm(event: Event): void {
    const input = event.target;

    if (input instanceof HTMLInputElement) {
      this.searchTerm.set(input.value);
    }
  }

  protected setRoleFilter(event: Event): void {
    const select = event.target;

    if (
      select instanceof HTMLSelectElement &&
      (select.value === 'ALL' ||
        select.value === 'EMPLOYEE' ||
        select.value === 'TEAM_LEADER' ||
        select.value === 'ADMINISTRATOR')
    ) {
      this.roleFilter.set(select.value);
    }
  }

  protected setShowInactive(event: Event): void {
    const input = event.target;

    if (input instanceof HTMLInputElement) {
      this.showInactive.set(input.checked);
    }
  }

  protected dismissSuccessMessage(): void {
    this.successMessage.set(null);
    this.temporaryPassword.set(null);
    this.copyMessage.set(null);
  }

  protected copyTemporaryPassword(): void {
    const password = this.temporaryPassword();

    if (!password) {
      return;
    }

    if (!navigator.clipboard?.writeText) {
      this.copyMessage.set('Select and copy the password manually.');
      return;
    }

    void navigator.clipboard
      .writeText(password)
      .then(() => this.copyMessage.set('Copied to clipboard.'))
      .catch(() => this.copyMessage.set('Select and copy the password manually.'));
  }

  protected isActive(user: AdminUser): boolean {
    return user.isActive !== false;
  }

  protected teamLeaderName(user: AdminUser): string {
    if (user.teamLeader) {
      return user.teamLeader.fullName;
    }

    if (!user.teamLeaderId) {
      return '—';
    }

    return this.users()?.find((candidate) => candidate.id === user.teamLeaderId)?.fullName ?? '—';
  }

  protected roleClass(role: Role): string {
    switch (role) {
      case 'ADMINISTRATOR':
        return 'bg-purple-50 text-purple-700 ring-purple-200';
      case 'TEAM_LEADER':
        return 'bg-indigo-50 text-indigo-700 ring-indigo-200';
      case 'EMPLOYEE':
        return 'bg-slate-100 text-slate-700 ring-slate-200';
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

  @HostListener('document:keydown.escape')
  protected onEscape(): void {
    if (this.isUserModalOpen()) {
      this.closeUserModal();
    }
  }

  private finishSave(message: string, temporaryPassword?: string): void {
    this.isUserModalOpen.set(false);
    this.successMessage.set(message);
    this.temporaryPassword.set(temporaryPassword ?? null);
    this.copyMessage.set(null);
    this.refreshUsers();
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
