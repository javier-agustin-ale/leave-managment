import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { AuthService } from '../../core/auth/auth.service';
import { Role } from '../../core/models/models';

type NavigationIcon = 'space' | 'approvals' | 'availability' | 'users';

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
  imports: [RouterLink, RouterLinkActive, RouterOutlet],
  templateUrl: './shell.html',
  styleUrl: './shell.css',
})
export class Shell {
  private readonly authService = inject(AuthService);

  protected readonly isSidebarOpen = signal(false);
  protected readonly currentUser = this.authService.currentUser;
  protected readonly roleLabel = computed(() => {
    const role = this.authService.userRole();
    return role ? ROLE_LABELS[role] : 'Guest';
  });
  protected readonly navigationItems = computed<NavigationItem[]>(() => {
    const role = this.authService.userRole();
    const items: NavigationItem[] = [
      { label: 'My Space', route: '/my-space', icon: 'space' },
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
        label: 'Manage Users',
        route: '/admin/users',
        icon: 'users',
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

  protected toggleSidebar(): void {
    this.isSidebarOpen.update((isOpen) => !isOpen);
  }

  protected closeSidebar(): void {
    this.isSidebarOpen.set(false);
  }

  protected signOut(): void {
    this.closeSidebar();
    this.authService.logout().subscribe({
      error: (error: unknown) => console.error('Failed to clear the authentication cookie', error),
    });
  }
}
