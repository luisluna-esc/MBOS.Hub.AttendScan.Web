import { Routes } from '@angular/router';
import { authGuard } from './core/auth/auth.guard';

export const routes: Routes = [
  {
    path: 'login',
    loadComponent: () => import('./features/auth/login/login').then((m) => m.Login),
  },
  {
    path: '',
    canActivate: [authGuard],
    loadComponent: () => import('./layout/shell/shell').then((m) => m.Shell),
    children: [
      {
        path: '',
        pathMatch: 'full',
        loadComponent: () => import('./features/dashboard/home/home').then((m) => m.Home),
      },
      {
        path: 'scan',
        loadComponent: () => import('./features/attendance/scanner/scanner').then((m) => m.Scanner),
      },
      {
        path: 'attendance',
        loadComponent: () =>
          import('./features/attendance/attendance-list/attendance-list').then((m) => m.AttendanceList),
      },
      {
        path: 'persons',
        loadComponent: () => import('./features/persons/persons-list/persons-list').then((m) => m.PersonsList),
      },
      {
        path: 'events',
        loadComponent: () => import('./features/events/events-list/events-list').then((m) => m.EventsList),
      },
      {
        path: 'admin/roles',
        loadComponent: () => import('./features/admin/roles/roles-list/roles-list').then((m) => m.RolesList),
      },
      {
        path: 'admin/permissions',
        loadComponent: () =>
          import('./features/admin/permissions/permissions-list/permissions-list').then((m) => m.PermissionsList),
      },
      {
        path: 'admin/users',
        loadComponent: () => import('./features/admin/users/users-list/users-list').then((m) => m.UsersList),
      },
    ],
  },
  {
    path: '**',
    loadComponent: () =>
      import('./shared/components/error-state/error-state').then((m) => m.ErrorState),
    data: { code: 404 },
  },
];
