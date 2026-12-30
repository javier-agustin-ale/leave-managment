import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { environment } from '../../../../environments/environment';
import { PasswordResetsService } from '../../../core/services/password-resets.service';
import { AdminPasswordResetRequests } from './password-reset-requests';

const endpoint = `${environment.apiUrl}/password-resets`;

describe('AdminPasswordResetRequests', () => {
  let fixture: ComponentFixture<AdminPasswordResetRequests>;
  let httpTestingController: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [AdminPasswordResetRequests],
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    httpTestingController = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(AdminPasswordResetRequests);
    fixture.detectChanges();
  });

  afterEach(() => {
    httpTestingController.verify();
  });

  it('lists pending requests and shows the one-time password after approval', () => {
    httpTestingController.expectOne(`${endpoint}/requests`).flush([
      {
        id: 'request-id',
        requestedAt: '2026-12-27T10:00:00.000Z',
        user: {
          id: 'employee-id',
          fullName: 'Taylor Employee',
          email: 'taylor@example.com',
        },
      },
    ]);
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('Taylor Employee');
    expect(fixture.nativeElement.textContent).toContain('taylor@example.com');
    const approveButton = Array.from(
      fixture.nativeElement.querySelectorAll('button') as NodeListOf<HTMLButtonElement>,
    ).find((button) => button.textContent?.includes('Generate password'));
    (approveButton as HTMLButtonElement).click();

    const approval = httpTestingController.expectOne(`${endpoint}/requests/request-id/approve`);
    expect(approval.request.method).toBe('POST');
    approval.flush({
      message: 'Password reset approved successfully.',
      temporaryPassword: 'temporary-password',
      employee: {
        id: 'employee-id',
        fullName: 'Taylor Employee',
        email: 'taylor@example.com',
      },
    });
    fixture.detectChanges();

    const notification = fixture.nativeElement.querySelector('[role="status"]') as HTMLElement;
    expect(notification.classList.contains('bg-emerald-50')).toBe(true);
    expect(notification.querySelector('[aria-label="Dismiss notification"]')).not.toBeNull();
    expect(notification.querySelector('[aria-label="Copy temporary password"]')).not.toBeNull();
    expect(notification.textContent).toContain('Copy Password');
    expect(fixture.nativeElement.textContent).toContain('temporary-password');
    expect(fixture.nativeElement.textContent).toContain('the user must change it after signing in');
    expect(fixture.nativeElement.textContent).toContain(
      'There are no pending password reset requests.',
    );
    expect(TestBed.inject(PasswordResetsService).pendingRequestCount()).toBe(0);
  });
});
