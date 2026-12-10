import { Injectable, signal } from '@angular/core';

type Usuario = { id: number; email: string; rol: 'huesped' | 'recepcionista' | 'administrador' };
type Sesion = { token: string; usuario: Usuario };

@Injectable({ providedIn: 'root' })
export class Auth {
  private readonly sesion = signal<Sesion | null>(null);
  readonly usuario = () => this.sesion()?.usuario ?? null;
  readonly personal = () => ['recepcionista', 'administrador'].includes(this.usuario()?.rol ?? '');

  constructor() {
    try {
      const guardada = sessionStorage.getItem('hotel_sesion');
      if (guardada) this.sesion.set(JSON.parse(guardada) as Sesion);
    } catch { sessionStorage.removeItem('hotel_sesion'); }
  }

  cabeceras(): Record<string, string> {
    const token = this.sesion()?.token;
    return token ? { Authorization: `Bearer ${token}` } : {};
  }

  async enviar(accion: 'registro' | 'login', email: string, clave: string) {
    const respuesta = await fetch(window.location.origin + '/api/auth/' + accion, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, clave }),
    });
    const datos: unknown = await respuesta.json();
    if (!respuesta.ok) throw new Error((datos as { message?: string }).message || 'No se pudo completar la operación.');
    if (accion === 'login') {
      const sesion = datos as Sesion;
      this.sesion.set(sesion);
      sessionStorage.setItem('hotel_sesion', JSON.stringify(sesion));
    }
  }

  salir() { this.sesion.set(null); sessionStorage.removeItem('hotel_sesion'); }
}
