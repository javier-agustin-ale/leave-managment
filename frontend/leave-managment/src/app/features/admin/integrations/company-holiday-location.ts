import { HttpErrorResponse } from '@angular/common/http';
import { Component, computed, inject, signal } from '@angular/core';
import { finalize } from 'rxjs';
import {
  CompanySettings,
  CountryOption,
  HolidaysService,
  RegionOption,
} from '../../../core/services/holidays.service';

@Component({
  selector: 'app-company-holiday-location',
  templateUrl: './company-holiday-location.html',
})
export class CompanyHolidayLocation {
  private readonly holidaysService = inject(HolidaysService);

  protected readonly companySettings = signal<CompanySettings | null>(null);
  protected readonly isSettingsLoading = signal(true);
  protected readonly settingsLoadError = signal<string | null>(null);
  protected readonly isLocationSelectorOpen = signal(false);
  protected readonly countryOptions = signal<CountryOption[]>([]);
  protected readonly isCountriesLoading = signal(false);
  protected readonly countriesError = signal<string | null>(null);
  protected readonly regionOptions = signal<RegionOption[]>([]);
  protected readonly isRegionsLoading = signal(false);
  protected readonly regionsError = signal<string | null>(null);
  protected readonly countrySearchTerm = signal('');
  protected readonly draftCountryCode = signal('');
  protected readonly draftRegionCode = signal('');
  protected readonly isSavingSettings = signal(false);
  protected readonly settingsSaveError = signal<string | null>(null);
  protected readonly settingsSuccessMessage = signal<string | null>(null);
  protected readonly filteredCountryOptions = computed(() => {
    const searchTerm = this.countrySearchTerm().trim().toLocaleLowerCase();
    return this.countryOptions().filter(
      (country) =>
        !searchTerm ||
        country.name.toLocaleLowerCase().includes(searchTerm) ||
        country.countryCode.toLocaleLowerCase().includes(searchTerm),
    );
  });

  constructor() {
    this.loadCompanySettings();
  }

  protected retryCompanySettings(): void {
    this.loadCompanySettings();
  }

  protected openLocationSelector(): void {
    const settings = this.companySettings();
    if (!settings || this.isSettingsLoading()) {
      return;
    }

    this.draftCountryCode.set(settings.countryCode);
    this.draftRegionCode.set(settings.regionCode ?? '');
    this.countrySearchTerm.set('');
    this.settingsSaveError.set(null);
    this.countriesError.set(null);
    this.settingsSuccessMessage.set(null);
    this.isLocationSelectorOpen.set(true);
    this.loadCountryOptions();
    this.loadRegionOptions(settings.countryCode);
  }

  protected closeLocationSelector(): void {
    if (!this.isSavingSettings()) {
      this.isLocationSelectorOpen.set(false);
      this.settingsSaveError.set(null);
    }
  }

  protected setCountrySearchTerm(event: Event): void {
    const input = event.target;
    if (input instanceof HTMLInputElement) {
      this.countrySearchTerm.set(input.value);
    }
  }

  protected setDraftCountry(event: Event): void {
    const select = event.target;
    if (select instanceof HTMLSelectElement) {
      this.draftCountryCode.set(select.value);
      this.draftRegionCode.set('');
      this.regionsError.set(null);
      this.loadRegionOptions(select.value);
    }
  }

  protected setDraftRegion(event: Event): void {
    const select = event.target;
    if (select instanceof HTMLSelectElement) {
      this.draftRegionCode.set(select.value);
    }
  }

  protected saveCompanyLocation(): void {
    const country = this.countryOptions().find(
      (option) => option.countryCode === this.draftCountryCode(),
    );
    if (
      !country ||
      this.isSavingSettings() ||
      this.isCountriesLoading() ||
      this.isRegionsLoading()
    ) {
      return;
    }

    this.settingsSaveError.set(null);
    this.isSavingSettings.set(true);
    this.holidaysService
      .updateSettings({
        countryCode: country.countryCode,
        countryName: country.name,
        regionCode: this.draftRegionCode() || null,
      })
      .pipe(finalize(() => this.isSavingSettings.set(false)))
      .subscribe({
        next: (settings) => {
          this.companySettings.set(settings);
          this.isLocationSelectorOpen.set(false);
          this.settingsSuccessMessage.set('Company holiday location updated.');
          this.loadRegionOptions(settings.countryCode);
        },
        error: (error: unknown) => {
          this.settingsSaveError.set(this.getErrorMessage(error));
        },
      });
  }

  protected dismissSettingsSuccessMessage(): void {
    this.settingsSuccessMessage.set(null);
  }

  protected activeRegionName(): string | null {
    const regionCode = this.companySettings()?.regionCode;
    if (!regionCode) {
      return null;
    }
    return (
      this.regionOptions().find((region) => region.regionCode === regionCode)?.name ?? regionCode
    );
  }

  private loadCompanySettings(): void {
    this.isSettingsLoading.set(true);
    this.settingsLoadError.set(null);
    this.holidaysService
      .getSettings()
      .pipe(finalize(() => this.isSettingsLoading.set(false)))
      .subscribe({
        next: (settings) => {
          this.companySettings.set(settings);
          this.loadRegionOptions(settings.countryCode);
        },
        error: (error: unknown) => {
          this.settingsLoadError.set(this.getErrorMessage(error));
        },
      });
  }

  private loadCountryOptions(): void {
    this.isCountriesLoading.set(true);
    this.countriesError.set(null);
    this.holidaysService
      .getAvailableCountries()
      .pipe(finalize(() => this.isCountriesLoading.set(false)))
      .subscribe({
        next: (countries) => this.countryOptions.set(countries),
        error: (error: unknown) => {
          this.countriesError.set(this.getErrorMessage(error));
        },
      });
  }

  private loadRegionOptions(countryCode: string): void {
    this.isRegionsLoading.set(true);
    this.regionsError.set(null);
    this.holidaysService
      .getAvailableRegions(countryCode)
      .pipe(finalize(() => this.isRegionsLoading.set(false)))
      .subscribe({
        next: (regions) => this.regionOptions.set(regions),
        error: (error: unknown) => {
          this.regionOptions.set([]);
          this.regionsError.set(this.getErrorMessage(error));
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
