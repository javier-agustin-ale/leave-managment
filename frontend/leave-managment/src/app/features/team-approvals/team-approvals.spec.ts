import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { environment } from '../../../environments/environment';
import { TeamApprovals } from './team-approvals';

describe('TeamApprovals', () => {
  let httpTestingController: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [TeamApprovals],
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    httpTestingController = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpTestingController.verify();
  });

  it('shows the pending request count and refreshes it on demand', () => {
    const fixture = TestBed.createComponent(TeamApprovals);
    fixture.detectChanges();

    const endpoint = `${environment.apiUrl}/leave-requests/team-pending`;
    const initialRequest = httpTestingController.expectOne(endpoint);
    expect(initialRequest.request.method).toBe('GET');
    initialRequest.flush([]);
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('h1').textContent).toContain(
      'Team Approvals',
    );
    expect(
      fixture.nativeElement.querySelector('[aria-label="Team approval summary"]')
        .textContent,
    ).toContain('0');

    fixture.nativeElement.querySelector('button').click();
    const refreshRequest = httpTestingController.expectOne(endpoint);
    expect(refreshRequest.request.method).toBe('GET');
    refreshRequest.flush([
      { id: 'request-1' },
      { id: 'request-2' },
    ]);
    fixture.detectChanges();

    expect(
      fixture.nativeElement.querySelector('[aria-label="Team approval summary"]')
        .textContent,
    ).toContain('2');
  });
});
