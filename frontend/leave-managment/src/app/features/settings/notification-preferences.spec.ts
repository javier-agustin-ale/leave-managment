import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { environment } from '../../../environments/environment';
import { NotificationPreferences } from './notification-preferences';

describe('NotificationPreferences', () => {
  let fixture: ComponentFixture<NotificationPreferences>;
  let httpTestingController: HttpTestingController;
  const endpoint = `${environment.apiUrl}/notifications/my-preferences`;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [NotificationPreferences],
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    httpTestingController = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(NotificationPreferences);
  });

  afterEach(() => {
    httpTestingController.verify();
  });

  it('updates the current user email preference when the company enables email', () => {
    fixture.detectChanges();
    httpTestingController.expectOne(endpoint).flush({
      emailEnabled: true,
      emailAvailable: true,
    });
    fixture.detectChanges();

    const checkbox = fixture.nativeElement.querySelector(
      'input[type="checkbox"]',
    ) as HTMLInputElement;
    expect(checkbox.checked).toBe(true);
    checkbox.click();
    fixture.detectChanges();

    const update = httpTestingController.expectOne(endpoint);
    expect(update.request.method).toBe('PATCH');
    expect(update.request.body).toEqual({ emailEnabled: false });
    update.flush({ emailEnabled: false, emailAvailable: true });
    fixture.detectChanges();

    expect(checkbox.checked).toBe(false);
    expect(fixture.nativeElement.textContent).toContain(
      'Your email notification preference has been saved.',
    );
    expect(fixture.nativeElement.textContent).toContain(
      'Individual Slack preferences are not available.',
    );
  });

  it('disables the email preference when the company channel is unavailable', () => {
    fixture.detectChanges();
    httpTestingController.expectOne(endpoint).flush({
      emailEnabled: true,
      emailAvailable: false,
    });
    fixture.detectChanges();

    const checkbox = fixture.nativeElement.querySelector(
      'input[type="checkbox"]',
    ) as HTMLInputElement;
    expect(checkbox.disabled).toBe(true);
    expect(fixture.nativeElement.textContent).toContain(
      'Email notifications are currently disabled by your company administrator.',
    );
    checkbox.click();
    httpTestingController.expectNone(endpoint);
  });

  it('reports update failures without changing the saved preference', () => {
    fixture.detectChanges();
    httpTestingController.expectOne(endpoint).flush({
      emailEnabled: true,
      emailAvailable: true,
    });
    fixture.detectChanges();

    const checkbox = fixture.nativeElement.querySelector(
      'input[type="checkbox"]',
    ) as HTMLInputElement;
    checkbox.click();
    fixture.detectChanges();
    httpTestingController
      .expectOne(endpoint)
      .flush({ message: 'Unavailable' }, { status: 500, statusText: 'Server Error' });
    fixture.detectChanges();

    expect(checkbox.checked).toBe(true);
    expect(fixture.nativeElement.textContent).toContain(
      'Unable to save your preference. Your previous choice is unchanged.',
    );
  });
});
