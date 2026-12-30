import { Routes } from '@angular/router';
import { authGuard } from './core/auth/auth.guard';
import { roleGuard } from './core/auth/role.guard';

export const routes: Routes = [
  {
    path: 'login',
    title: 'Sign In · TimeOff',
    loadComponent: () => import('./features/auth/login/login').then((module) => module.LoginPage),
  },
  {
    path: 'change-password',
    title: 'Change Your Password · TimeOff',
    canActivate: [authGuard],
    loadComponent: () =>
      import('./features/auth/change-password/change-password').then(
        (module) => module.ChangePasswordPage,
      ),
  },
  {
    path: '',
    canActivate: [authGuard],
    loadComponent: () => import('./layout/shell/shell').then((module) => module.Shell),
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'my-space' },
      {
        path: 'settings/notifications',
        title: 'Notification Preferences',
        data: {
          description: 'Choose how you receive your leave request updates.',
        },
        loadComponent: () =>
          import('./features/settings/notification-preferences').then(
            (module) => module.NotificationPreferences,
          ),
      },
      {
        path: 'my-space',
        canActivate: [roleGuard(['EMPLOYEE', 'TEAM_LEADER'])],
        title: 'My Space',
        data: {
          description: 'Keep your leave requests, upcoming time away, and balance in one place.',
        },
        loadComponent: () =>
          import('./features/my-space/my-space').then((module) => module.MySpace),
      },
      {
        path: 'team-approvals',
        canActivate: [roleGuard(['TEAM_LEADER'])],
        title: 'Team Approvals',
        data: {
          description: 'Review and manage time-off requests from your direct reports',
        },
        loadComponent: () =>
          import('./features/team-approvals/team-approvals').then((module) => module.TeamApprovals),
      },
      {
        path: 'admin',
        children: [
          { path: '', pathMatch: 'full', redirectTo: 'availability' },
          {
            path: 'availability',
            canActivate: [roleGuard(['ADMINISTRATOR'])],
            title: 'Company Availability',
            data: {
              description: 'See approved time away across the company at a glance.',
            },
            loadComponent: () =>
              import('./features/admin/availability/availability').then(
                (module) => module.AdminAvailability,
              ),
          },
          {
            path: 'analytics',
            canActivate: [roleGuard(['ADMINISTRATOR'])],
            loadChildren: () =>
              import('./features/admin/analytics/analytics.routes').then(
                (module) => module.ANALYTICS_ROUTES,
              ),
          },
          {
            path: 'users',
            canActivate: [roleGuard(['ADMINISTRATOR'])],
            title: 'Manage Users',
            data: {
              description: 'Manage employee accounts, roles, and team assignments.',
            },
            loadComponent: () =>
              import('./features/admin/users/users').then((module) => module.AdminUsers),
          },
          {
            path: 'password-reset-requests',
            canActivate: [roleGuard(['ADMINISTRATOR'])],
            title: 'Password Reset Requests',
            data: {
              description:
                'Review employee password reset requests and generate temporary passwords.',
            },
            loadComponent: () =>
              import('./features/admin/password-reset-requests/password-reset-requests').then(
                (module) => module.AdminPasswordResetRequests,
              ),
          },
          {
            path: 'integrations',
            canActivate: [roleGuard(['ADMINISTRATOR'])],
            title: 'Integrations & Configuration',
            data: {
              description: 'Configure connected services and company-wide settings.',
            },
            loadComponent: () =>
              import('./features/admin/integrations/integrations').then(
                (module) => module.AdminIntegrations,
              ),
          },
          {
            path: 'leader-approvals',
            canActivate: [roleGuard(['ADMINISTRATOR'])],
            title: 'Leader Approvals',
            data: {
              description: 'Review leave requests from top-level team leaders.',
            },
            loadComponent: () =>
              import('./features/team-approvals/team-approvals').then(
                (module) => module.TeamApprovals,
              ),
          },
        ],
      },
    ],
  },
  { path: '**', redirectTo: 'login' },
];
