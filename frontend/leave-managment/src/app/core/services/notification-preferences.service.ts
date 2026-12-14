import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';

export interface UserNotificationPreferences {
  emailEnabled: boolean;
  emailAvailable: boolean;
}

@Injectable({ providedIn: 'root' })
export class NotificationPreferencesService {
  private readonly http = inject(HttpClient);
  private readonly endpoint = `${environment.apiUrl}/notifications/my-preferences`;

  getPreferences(): Observable<UserNotificationPreferences> {
    return this.http.get<UserNotificationPreferences>(this.endpoint);
  }

  updateEmailPreference(emailEnabled: boolean): Observable<UserNotificationPreferences> {
    return this.http.patch<UserNotificationPreferences>(this.endpoint, {
      emailEnabled,
    });
  }
}
