import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';

@Injectable({
  providedIn: 'root' 
})
export class AuthService {

  private apiUrl = 'http://192.168.1.4:8000/api/auth/login';

  // Inyectamos el servicio  a través del constructor
  constructor(private http: HttpClient) { }


    iniciSeccion(data : any): Observable<any> {

        return this.http.post<any>(this.apiUrl, data);
     }
}