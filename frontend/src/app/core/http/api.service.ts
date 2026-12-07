import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { environment } from '../../../environments/environment';

@Injectable({ providedIn: 'root' })
export class ApiService {
  private readonly http = inject(HttpClient);

  get<T>(path: string, params?: HttpParams) {
    return this.http.get<T>(environment.apiBasePath + path, { params });
  }

  post<T>(path: string, body: unknown, params?: HttpParams) {
    return this.http.post<T>(environment.apiBasePath + path, body, { params });
  }

  put<T>(path: string, body: unknown, params?: HttpParams) {
    return this.http.put<T>(environment.apiBasePath + path, body, { params });
  }

  delete(path: string) {
    return this.http.delete<void>(environment.apiBasePath + path);
  }
}
