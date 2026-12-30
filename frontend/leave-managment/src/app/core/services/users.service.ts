import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { AvailabilityStatus, AdminUser, Role, UserAvailability } from '../models/models';

export interface CreateUserPayload {
  email: string;
  fullName: string;
  role: Role;
  annualVacationAllowance?: number;
  childCount?: number;
  teamLeaderId?: string;
}

export interface CreateUserResponse extends AdminUser {
  temporaryPassword: string;
}

export interface UpdateUserPayload {
  fullName?: string;
  role?: Role;
  annualVacationAllowance?: number;
  childCount?: number;
  teamLeaderId?: string | null;
  isActive?: boolean;
}

export interface CompanyAvailabilityParams {
  startDate?: string;
  endDate?: string;
  status?: AvailabilityStatus;
  teamLeaderId?: string;
}

@Injectable({ providedIn: 'root' })
export class UsersService {
  private readonly http = inject(HttpClient);
  private readonly endpoint = `${environment.apiUrl}/users`;

  getUsers(): Observable<AdminUser[]> {
    return this.http.get<AdminUser[]>(this.endpoint);
  }

  createUser(payload: CreateUserPayload): Observable<CreateUserResponse> {
    return this.http.post<CreateUserResponse>(this.endpoint, payload);
  }

  updateUser(id: string, payload: UpdateUserPayload): Observable<AdminUser> {
    return this.http.patch<AdminUser>(`${this.endpoint}/${id}`, payload);
  }

  deactivateUser(id: string): Observable<AdminUser> {
    return this.http.delete<AdminUser>(`${this.endpoint}/${id}`);
  }

  getCompanyAvailability(params?: CompanyAvailabilityParams): Observable<UserAvailability[]> {
    let httpParams = new HttpParams();

    if (params?.startDate !== undefined) {
      httpParams = httpParams.set('startDate', params.startDate);
    }

    if (params?.endDate !== undefined) {
      httpParams = httpParams.set('endDate', params.endDate);
    }

    if (params?.status !== undefined) {
      httpParams = httpParams.set('status', params.status);
    }

    if (params?.teamLeaderId !== undefined) {
      httpParams = httpParams.set('teamLeaderId', params.teamLeaderId);
    }

    return this.http.get<UserAvailability[]>(`${this.endpoint}/availability`, {
      params: httpParams,
    });
  }
}
