import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { environment } from '../../../../environments/environment';
import { AdminUser } from '../../../core/models/models';
import { AdminUsers } from './users';

function makeUser(id: string, fullName: string, options: Partial<AdminUser> = {}): AdminUser {
  return {
    id,
    email: `${fullName.toLowerCase().replaceAll(' ', '.')}@example.com`,
    fullName,
    role: 'EMPLOYEE',
    teamLeaderId: null,
    annualVacationAllowance: 20,
    childCount: 0,
    isActive: true,
    mustChangePassword: false,
    ...options,
  };
}

describe('AdminUsers', () => {
  let httpTestingController: HttpTestingController;
  const endpoint = `${environment.apiUrl}/users`;
  const ada = makeUser('ada-id', 'Ada Lovelace', {
    role: 'TEAM_LEADER',
  });
  const grace = makeUser('grace-id', 'Grace Hopper', {
    teamLeaderId: ada.id,
    teamLeader: { id: ada.id, fullName: ada.fullName },
  });
  const inactive = makeUser('alan-id', 'Alan Turing', {
    role: 'ADMINISTRATOR',
    isActive: false,
  });
  const initialUsers = [ada, grace, inactive];

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [AdminUsers],
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    httpTestingController = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpTestingController.verify();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  function createLoadedFixture() {
    const fixture = TestBed.createComponent(AdminUsers);
    fixture.detectChanges();
    httpTestingController.expectOne(endpoint).flush(initialUsers);
    fixture.detectChanges();
    return fixture;
  }

  it('renders users and filters by search, role, and inactive status', () => {
    const fixture = createLoadedFixture();
    const rows = () =>
      fixture.nativeElement.querySelectorAll('tbody tr') as NodeListOf<HTMLTableRowElement>;

    expect(fixture.nativeElement.querySelector('h1').textContent).toContain('Manage Users');
    expect(rows()).toHaveLength(2);
    expect(fixture.nativeElement.textContent).toContain('Grace Hopper');
    expect(fixture.nativeElement.textContent).toContain('Ada Lovelace');
    expect(fixture.nativeElement.textContent).toContain('20 days');
    expect(fixture.nativeElement.textContent).toContain('Active');
    expect(fixture.nativeElement.textContent).not.toContain('Alan Turing');

    const search = fixture.nativeElement.querySelector('#user-search') as HTMLInputElement;
    search.value = 'grace.hopper';
    search.dispatchEvent(new Event('input', { bubbles: true }));
    fixture.detectChanges();
    expect(rows()).toHaveLength(1);
    expect(rows()[0].textContent).toContain('Grace Hopper');

    search.value = '';
    search.dispatchEvent(new Event('input', { bubbles: true }));
    const roleFilter = fixture.nativeElement.querySelector(
      '#user-role-filter',
    ) as HTMLSelectElement;
    roleFilter.value = 'TEAM_LEADER';
    roleFilter.dispatchEvent(new Event('change', { bubbles: true }));
    fixture.detectChanges();
    expect(rows()).toHaveLength(1);
    expect(rows()[0].textContent).toContain('Ada Lovelace');

    roleFilter.value = 'ALL';
    roleFilter.dispatchEvent(new Event('change', { bubbles: true }));
    const showInactive = fixture.nativeElement.querySelector(
      'input[type="checkbox"]',
    ) as HTMLInputElement;
    showInactive.checked = true;
    showInactive.dispatchEvent(new Event('change', { bubbles: true }));
    fixture.detectChanges();
    expect(rows()).toHaveLength(3);
    expect(rows()[2].textContent).toContain('Inactive');
  });

  it('creates a user with separate name fields and displays a copyable temporary password', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);

    vi.stubGlobal('navigator', {
      clipboard: { writeText },
    });

    const fixture = createLoadedFixture();
    fixture.nativeElement.querySelector('header button').click();
    fixture.detectChanges();

    const dialog = fixture.nativeElement.querySelector('[role="dialog"]');
    expect(dialog.textContent).toContain('Add user');
    expect(dialog.querySelector('#user-password')).toBeNull();

    const setInput = (selector: string, value: string) => {
      const input = dialog.querySelector(selector) as HTMLInputElement;
      input.value = value;
      input.dispatchEvent(new Event('input', { bubbles: true }));
    };

    setInput('#user-first-name', 'Katherine');
    setInput('#user-last-name', 'Johnson');
    setInput('#user-email', 'katherine@example.com');
    setInput('#user-vacation-quota', '25');
    setInput('#user-child-count', '2');

    const role = dialog.querySelector('#user-role') as HTMLSelectElement;
    role.value = 'TEAM_LEADER';
    role.dispatchEvent(new Event('input', { bubbles: true }));
    role.dispatchEvent(new Event('change', { bubbles: true }));

    const approvingLeader = dialog.querySelector('#user-team-leader') as HTMLSelectElement;
    approvingLeader.value = ada.id;
    approvingLeader.dispatchEvent(new Event('input', { bubbles: true }));
    approvingLeader.dispatchEvent(new Event('change', { bubbles: true }));

    dialog
      .querySelector('form')
      .dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));

    const createRequest = httpTestingController.expectOne(endpoint);
    expect(createRequest.request.method).toBe('POST');
    expect(createRequest.request.body).toEqual({
      fullName: 'Katherine Johnson',
      email: 'katherine@example.com',
      role: 'TEAM_LEADER',
      annualVacationAllowance: 25,
      childCount: 2,
      teamLeaderId: ada.id,
    });

    createRequest.flush({
      ...makeUser('katherine-id', 'Katherine Johnson', {
        role: 'TEAM_LEADER',
        annualVacationAllowance: 25,
        childCount: 2,
        teamLeaderId: ada.id,
      }),
      temporaryPassword: 'katherine.johnson',
    });

    const refreshRequest = httpTestingController.expectOne(endpoint);
    expect(refreshRequest.request.method).toBe('GET');
    refreshRequest.flush([
      ...initialUsers,
      makeUser('katherine-id', 'Katherine Johnson', {
        role: 'TEAM_LEADER',
        annualVacationAllowance: 25,
        childCount: 2,
        teamLeaderId: ada.id,
      }),
    ]);

    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('Katherine Johnson');
    expect(fixture.nativeElement.textContent).toContain('User created successfully.');
    expect(fixture.nativeElement.textContent).toContain('katherine.johnson');

    const copyButton = fixture.nativeElement.querySelector(
      '[aria-label="Copy temporary password"]',
    ) as HTMLButtonElement;

    expect(copyButton).not.toBeNull();

    copyButton.click();
    await Promise.resolve();
    fixture.detectChanges();

    expect(writeText).toHaveBeenCalledWith('katherine.johnson');
    expect(fixture.nativeElement.textContent).toContain('Copied to clipboard.');
  });

  it('splits an existing full name when opening the edit form and preserves the full name on update', () => {
    const multiPartName = makeUser('multi-name-id', 'Mary Ann van der Berg');
    const fixture = createLoadedFixture();

    fixture.nativeElement.querySelector('[aria-label="Edit Grace Hopper"]').click();
    fixture.detectChanges();

    const dialog = fixture.nativeElement.querySelector('[role="dialog"]');

    const firstName = dialog.querySelector('#user-first-name') as HTMLInputElement;
    const lastName = dialog.querySelector('#user-last-name') as HTMLInputElement;

    expect(firstName.value).toBe('Grace');
    expect(lastName.value).toBe('Hopper');

    fixture.componentInstance['openEditModal'](multiPartName);
    fixture.detectChanges();

    const updatedDialog = fixture.nativeElement.querySelector('[role="dialog"]');

    expect((updatedDialog.querySelector('#user-first-name') as HTMLInputElement).value).toBe(
      'Mary',
    );
    expect((updatedDialog.querySelector('#user-last-name') as HTMLInputElement).value).toBe(
      'Ann van der Berg',
    );
  });

  it('updates users and confirms deactivation', () => {
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    const fixture = createLoadedFixture();
    fixture.nativeElement.querySelector('[aria-label="Edit Grace Hopper"]').click();
    fixture.detectChanges();

    const dialog = fixture.nativeElement.querySelector('[role="dialog"]');
    expect(dialog.textContent).toContain('Edit user');
    expect(dialog.querySelector('#user-password')).toBeNull();
    expect((dialog.querySelector('#user-email') as HTMLInputElement).disabled).toBe(true);

    const activeToggle = dialog.querySelector('input[type="checkbox"]') as HTMLInputElement;
    activeToggle.checked = false;
    activeToggle.dispatchEvent(new Event('input', { bubbles: true }));
    activeToggle.dispatchEvent(new Event('change', { bubbles: true }));

    const childCount = dialog.querySelector('#user-child-count') as HTMLInputElement;
    childCount.value = '3';
    childCount.dispatchEvent(new Event('input', { bubbles: true }));

    const leader = dialog.querySelector('#user-team-leader') as HTMLSelectElement;
    leader.value = '';
    leader.dispatchEvent(new Event('input', { bubbles: true }));
    leader.dispatchEvent(new Event('change', { bubbles: true }));

    dialog
      .querySelector('form')
      .dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));

    const updateRequest = httpTestingController.expectOne(`${endpoint}/${grace.id}`);
    expect(updateRequest.request.method).toBe('PATCH');
    expect(updateRequest.request.body).toEqual({
      fullName: grace.fullName,
      role: grace.role,
      annualVacationAllowance: grace.annualVacationAllowance,
      childCount: 3,
      teamLeaderId: null,
      isActive: false,
    });

    updateRequest.flush({});
    httpTestingController.expectOne(endpoint).flush([
      ada,
      makeUser(grace.id, grace.fullName, {
        teamLeaderId: null,
        childCount: 3,
        isActive: false,
      }),
      inactive,
    ]);

    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('User changes saved.');

    const showInactive = fixture.nativeElement.querySelector(
      'input[type="checkbox"]',
    ) as HTMLInputElement;
    showInactive.checked = true;
    showInactive.dispatchEvent(new Event('change', { bubbles: true }));
    fixture.detectChanges();

    const deactivateButton = fixture.nativeElement.querySelector(
      '[aria-label="Deactivate Ada Lovelace"]',
    ) as HTMLButtonElement;
    deactivateButton.click();

    expect(window.confirm).toHaveBeenCalledWith('Deactivate Ada Lovelace?');

    const deactivateRequest = httpTestingController.expectOne(`${endpoint}/${ada.id}`);
    expect(deactivateRequest.request.method).toBe('DELETE');
    deactivateRequest.flush({});

    httpTestingController
      .expectOne(endpoint)
      .flush([
        makeUser(ada.id, ada.fullName, { role: ada.role, isActive: false }),
        makeUser(grace.id, grace.fullName, { isActive: false }),
        inactive,
      ]);

    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Ada Lovelace has been deactivated.');
  });
});
