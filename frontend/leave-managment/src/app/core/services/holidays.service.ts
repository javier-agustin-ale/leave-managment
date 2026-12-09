import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';

export interface CountryOption {
  countryCode: string;
  name: string;
}

export interface RegionOption {
  regionCode: string;
  name: string;
}

export interface CompanySettings {
  id: string;
  countryCode: string;
  countryName: string;
  regionCode?: string | null;
}

export interface UpdateCompanySettingsPayload {
  countryCode: string;
  countryName: string;
  regionCode: string | null;
}

export interface PublicHoliday {
  date: string;
  localName: string;
  name: string;
}

@Injectable({ providedIn: 'root' })
export class HolidaysService {
  private readonly http = inject(HttpClient);
  private readonly endpoint = `${environment.apiUrl}/holidays`;

  getAvailableCountries(): Observable<CountryOption[]> {
    return this.http.get<CountryOption[]>(`${this.endpoint}/countries`);
  }

  getAvailableRegions(countryCode: string): Observable<RegionOption[]> {
    const params = new HttpParams().set('countryCode', countryCode);
    return this.http.get<RegionOption[]>(`${this.endpoint}/regions`, { params });
  }

  getSettings(): Observable<CompanySettings> {
    return this.http.get<CompanySettings>(`${this.endpoint}/settings`);
  }

  updateSettings(payload: UpdateCompanySettingsPayload): Observable<CompanySettings> {
    return this.http.patch<CompanySettings>(`${this.endpoint}/settings`, payload);
  }

  getPublicHolidays(year: number): Observable<PublicHoliday[]> {
    const params = new HttpParams().set('year', year);
    return this.http.get<PublicHoliday[]>(this.endpoint, { params });
  }
}
