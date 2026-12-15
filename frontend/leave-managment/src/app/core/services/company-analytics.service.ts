import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { CompanyAnalyticsResponse } from '../models/models';

@Injectable({ providedIn: 'root' })
export class CompanyAnalyticsService {
  private readonly http = inject(HttpClient);
  private readonly endpoint = `${environment.apiUrl}/analytics/company`;

  getCompanyAnalytics(year: number): Observable<CompanyAnalyticsResponse> {
    const params = new HttpParams().set('year', year);
    return this.http.get<CompanyAnalyticsResponse>(this.endpoint, { params });
  }
}
