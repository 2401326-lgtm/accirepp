import { Injectable } from '@angular/core';
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Observable, catchError, throwError } from 'rxjs';

export interface ApiResponse { success?: boolean; message?: string; user?: any }

@Injectable({ providedIn: 'root' })
export class ApiService {
  private expressBase = 'http://localhost:3000';
  // XAMPP PHP API base (deployed by scripts/deploy_phpapi_to_xampp.ps1)
  private phpBase = 'http://localhost/accirepp_api/index.php';

  constructor(private http: HttpClient) {}

  private expressUrl(path: string): string {
    return `${this.expressBase}/${path}`;
  }

  private phpUrl(path: string): string {
    return `${this.phpBase}?route=${encodeURIComponent(path)}`;
  }

  private shouldFallback(error: HttpErrorResponse): boolean {
    // Retry against PHP API for connection errors or when Express route is absent.
    return error.status === 0 || error.status === 404 || error.status === 503 || error.status >= 500;
  }

  private withConnectivityHint(error: HttpErrorResponse): HttpErrorResponse {
    if (error.status !== 0) {
      return error;
    }

    return new HttpErrorResponse({
      error: {
        message: 'Unable to reach API server. Start `npm run server` or start Apache in XAMPP for http://localhost/accirepp_api'
      },
      headers: error.headers,
      status: error.status,
      statusText: error.statusText,
      url: error.url ?? undefined
    });
  }

  private postWithFallback<T>(path: string, body: unknown): Observable<T> {
    return this.http.post<T>(this.expressUrl(path), body).pipe(
      catchError((expressError: HttpErrorResponse) => {
        if (!this.shouldFallback(expressError)) {
          return throwError(() => expressError);
        }

        return this.http.post<T>(this.phpUrl(path), body).pipe(
          catchError((phpError: HttpErrorResponse) => throwError(() => this.withConnectivityHint(phpError)))
        );
      })
    );
  }

  private getWithFallback<T>(path: string): Observable<T> {
    return this.http.get<T>(this.expressUrl(path)).pipe(
      catchError((expressError: HttpErrorResponse) => {
        if (!this.shouldFallback(expressError)) {
          return throwError(() => expressError);
        }

        return this.http.get<T>(this.phpUrl(path)).pipe(
          catchError((phpError: HttpErrorResponse) => throwError(() => this.withConnectivityHint(phpError)))
        );
      })
    );
  }

  private deleteWithFallback<T>(path: string): Observable<T> {
    return this.http.delete<T>(this.expressUrl(path)).pipe(
      catchError((expressError: HttpErrorResponse) => {
        if (!this.shouldFallback(expressError)) {
          return throwError(() => expressError);
        }

        return this.http.delete<T>(this.phpUrl(path)).pipe(
          catchError((phpError: HttpErrorResponse) => throwError(() => this.withConnectivityHint(phpError)))
        );
      })
    );
  }

  register(username: string, password: string): Observable<ApiResponse> {
    return this.postWithFallback<ApiResponse>('register', { username, password });
  }

  login(username: string, password: string): Observable<ApiResponse> {
    return this.postWithFallback<ApiResponse>('login', { username, password });
  }

  submitReport(report: any): Observable<any> {
    return this.postWithFallback<any>('reports', report);
  }

  getSubmittedReports(): Observable<any> {
    return this.getWithFallback<any>('reports');
  }

  deleteAllReports(): Observable<ApiResponse> {
    return this.deleteWithFallback<ApiResponse>('reports');
  }
}
