import { HttpClient, HttpEvent } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../../environments/environment';

export interface ResourceCreated {
  resource: { uuid: string };
  graphUuid?: string;
}

@Injectable({
  providedIn: 'root'
})
export class RestService {
  private readonly baseUrl = environment.production
    ? `${window.location.origin}`
    : 'http://localhost:3334';

  constructor(private http: HttpClient) {}

  getResource(uuid: string): Observable<HttpEvent<any>> {
    return this.http.get(`${this.baseUrl}/api/resource/${uuid}`, {
      headers: {
        "Accept": "application/json"
      },
      reportProgress: true,
      observe: "events",
      responseType: "json"
    });
  }
}
