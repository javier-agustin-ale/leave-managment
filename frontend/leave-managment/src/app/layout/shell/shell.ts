import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { AuthService } from '../../core/auth/auth.service';
import { Role } from '../../core/models/models';
import { LeaveRequestsService } from '../../core/services/leave-requests.service';
import { PasswordResetsService } from '../../core/services/password-resets.service';
import { ChangePasswordPage } from '../../features/auth/change-password/change-password';

type NavigationIcon =
  'space' | 'approvals' | 'availability' | 'analytics' | 'users' | 'integrations' | 'settings';

interface NavigationItem {
  label: string;
  route: string;
  icon: NavigationIcon;
  roles?: readonly Role[];
}

const ROLE_LABELS: Record<Role, string> = {
  EMPLOYEE: 'Employee',
  TEAM_LEADER: 'Team Leader',
  ADMINISTRATOR: 'Administrator',
};

@Component({
  selector: 'app-shell',
  imports: [RouterLink, RouterLinkActive, RouterOutlet, ChangePasswordPage],
  templateUrl: './shell.html',
  styleUrl: './shell.css',
})
export class Shell {
  private readonly authService = inject(AuthService);
  private readonly leaveRequestsService = inject(LeaveRequestsService);
  private readonly passwordResetsService = inject(PasswordResetsService);

  protected readonly isSidebarOpen = signal(false);
  protected readonly isAccountMenuOpen = signal(false);
  protected readonly isChangePasswordModalOpen = signal(false);

  protected readonly currentUser = this.authService.currentUser;
  protected readonly teamPendingRequestCount = this.leaveRequestsService.teamPendingRequestCount;
  protected readonly adminPendingRequestCount = this.leaveRequestsService.adminPendingRequestCount;
  protected readonly pendingPasswordResetRequestCount =
    this.passwordResetsService.pendingRequestCount;

  protected readonly roleLabel = computed(() => {
    const role = this.authService.userRole();
    return role ? ROLE_LABELS[role] : 'Guest';
  });

  protected readonly navigationItems = computed<NavigationItem[]>(() => {
    const role = this.authService.userRole();
    const items: NavigationItem[] = [
      {
        label: 'Notification Preferences',
        route: '/settings/notifications',
        icon: 'settings',
      },
      {
        label: 'My Space',
        route: '/my-space',
        icon: 'space',
        roles: ['EMPLOYEE', 'TEAM_LEADER'],
      },
      {
        label: 'Team Approvals',
        route: '/team-approvals',
        icon: 'approvals',
        roles: ['TEAM_LEADER'],
      },
      {
        label: 'Company Availability',
        route: '/admin/availability',
        icon: 'availability',
        roles: ['ADMINISTRATOR'],
      },
      {
        label: 'Company Analytics',
        route: '/admin/analytics',
        icon: 'analytics',
        roles: ['ADMINISTRATOR'],
      },
      {
        label: 'Manage Users',
        route: '/admin/users',
        icon: 'users',
        roles: ['ADMINISTRATOR'],
      },
      {
        label: 'Password Resets',
        route: '/admin/password-reset-requests',
        icon: 'users',
        roles: ['ADMINISTRATOR'],
      },
      {
        label: 'Integrations & Config',
        route: '/admin/integrations',
        icon: 'integrations',
        roles: ['ADMINISTRATOR'],
      },
      {
        label: 'Leader Approvals',
        route: '/admin/leader-approvals',
        icon: 'approvals',
        roles: ['ADMINISTRATOR'],
      },
    ];

    return items.filter((item) => !item.roles || (role !== null && item.roles.includes(role)));
  });

  protected readonly userInitials = computed(() => {
    const fullName = this.currentUser()?.fullName;
    if (!fullName) {
      return 'U';
    }

    return fullName
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => part.charAt(0))
      .join('')
      .toUpperCase();
  });

  constructor() {
    if (this.authService.userRole() === 'TEAM_LEADER') {
      this.leaveRequestsService.getTeamPendingRequests().subscribe({
        next: (requests) => this.leaveRequestsService.setTeamPendingRequestCount(requests.length),
        error: (error: unknown) =>
          console.error('Failed to load pending team request count', error),
      });
    } else if (this.authService.userRole() === 'ADMINISTRATOR') {
      this.leaveRequestsService.getAdminPendingRequests().subscribe({
        next: (requests) => this.leaveRequestsService.setAdminPendingRequestCount(requests.length),
        error: (error: unknown) =>
          console.error('Failed to load pending leader request count', error),
      });
      this.passwordResetsService.getPendingRequests().subscribe({
        error: (error: unknown) =>
          console.error('Failed to load pending password reset request count', error),
      });
    }
  }

  protected toggleSidebar(): void {
    this.isSidebarOpen.update((isOpen) => !isOpen);
  }

  protected closeSidebar(): void {
    this.isSidebarOpen.set(false);
  }

  protected toggleAccountMenu(): void {
    this.isAccountMenuOpen.update((isOpen) => !isOpen);
  }

  protected openChangePasswordModal(): void {
    this.isAccountMenuOpen.set(false);
    this.isChangePasswordModalOpen.set(true);
  }

  protected closeChangePasswordModal(): void {
    this.isChangePasswordModalOpen.set(false);
  }

  protected signOut(): void {
    this.closeSidebar();
    this.isAccountMenuOpen.set(false);
    this.authService.logout().subscribe({
      error: (error: unknown) => console.error('Failed to clear the authentication cookie', error),
    });
  }
}
