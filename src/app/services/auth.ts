import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';

@Injectable({
  providedIn: 'root' 
})
export class DatoService {

  
  private apiUrl = 'http://localhost:8000/api/enviar-datos';

 
  constructor(private http: HttpClient) { }

  /**
   * 
   * @param dato1 
   * @param dato2 
   * @returns 
   */
  enviarDatos(dato1: string, dato2: string): Observable<any> {
    const body = {
      dato1: dato1,
      dato2: dato2
    };
    return this.http.post<any>(this.apiUrl, body);
  }
}