import { ChangeDetectorRef, Component, OnInit } from '@angular/core';

@Component({
  selector: 'app-version',
  template: `
    <footer aria-label="Versión del sistema">
      @if (version) { <p>Versión del backend: {{ version }} · Commit: {{ commit }}</p> }
      @if (error) { <p>Información de versión no disponible.</p> }
    </footer>
  `,
})
export class Version implements OnInit {
  version = '';
  commit = '';
  error = false;

  constructor(private readonly detector: ChangeDetectorRef) {}

  async ngOnInit() {
    try {
      const respuesta = await fetch(window.location.origin + '/api/version');
      if (!respuesta.ok) throw new Error('No se pudo consultar la versión.');
      const datos: unknown = await respuesta.json();
      if (!datos || typeof datos !== 'object' || !('version' in datos) || !('commit' in datos) || typeof datos.version !== 'string' || typeof datos.commit !== 'string') throw new Error('Respuesta de versión inválida.');
      this.version = datos.version;
      this.commit = datos.commit;
    } catch {
      this.error = true;
    } finally {
      this.detector.markForCheck();
    }
  }
}
