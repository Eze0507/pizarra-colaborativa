import { Component, DestroyRef, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { EMPTY, Observable, Subject, catchError, exhaustMap, filter, fromEvent, merge, tap, timer } from 'rxjs';
import { TokenStorageService } from '../../../../core/services/token-storage.service';
import { ToastNotificationService } from '../../../../core/services/toast-notification.service';
import { User } from '../../../auth/interfaces/user.interface';
import { InvitacionesService } from '../../services/invitaciones.service';
import { InvitacionPendiente, RespuestaAceptarInvitacion } from '../../interfaces/invitacion.interface';
import { AyudaService } from '../../../../core/services/ayuda.service';

@Component({
  selector: 'app-header',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './header.component.html',
  styleUrls: ['./header.component.css']
})
export class HeaderComponent implements OnInit {
  private readonly tokenStorage = inject(TokenStorageService);
  private readonly invitacionesService = inject(InvitacionesService);
  private readonly toastService = inject(ToastNotificationService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly actualizarInvitaciones$ = new Subject<void>();
  private invitacionesConocidas = new Set<number>();
  private invitacionesInicializadas = false;
  public readonly ayudaService = inject(AyudaService);

  public currentUser: User | null = null;
  public isPopoverOpen = false;
  public procesandoId: number | null = null;

  public readonly invitaciones$: Observable<InvitacionPendiente[]> = this.invitacionesService.invitaciones$;
  public readonly conteo$: Observable<number> = this.invitacionesService.conteoPendientes$;
  public readonly isHelpOpen$: Observable<boolean> = this.ayudaService.panelVisible$;

  public ngOnInit(): void {
    this.currentUser = this.tokenStorage.getUser();
    merge(
      timer(0, 5000),
      fromEvent(document, 'visibilitychange').pipe(filter(() => !document.hidden)),
      this.actualizarInvitaciones$
    ).pipe(
      filter(() => !document.hidden),
      exhaustMap(() => this.invitacionesService.cargarInvitaciones().pipe(
        tap(invitaciones => {
          const nuevas = this.invitacionesInicializadas
            ? invitaciones.filter(inv => !this.invitacionesConocidas.has(inv.id))
            : [];
          this.invitacionesConocidas = new Set(invitaciones.map(inv => inv.id));
          this.invitacionesInicializadas = true;
          if (nuevas.length > 0) {
            this.toastService.info(
              nuevas.length === 1 ? 'Tienes una nueva invitación para colaborar.' : `Tienes ${nuevas.length} nuevas invitaciones para colaborar.`
            );
          }
        }),
        catchError(() => EMPTY)
      )),
      takeUntilDestroyed(this.destroyRef)
    ).subscribe();
  }

  public toggleAyuda(): void {
    this.ayudaService.togglePanel();
  }

  public cargarInvitaciones(): void {
    this.actualizarInvitaciones$.next();
  }

  public toggleNotificaciones(): void {
    this.isPopoverOpen = !this.isPopoverOpen;
    if (this.isPopoverOpen) {
      this.cargarInvitaciones();
    }
  }

  public cerrarNotificaciones(): void {
    this.isPopoverOpen = false;
  }

  public aceptar(invitacion: InvitacionPendiente): void {
    if (this.procesandoId !== null) return;
    this.procesandoId = invitacion.id;

    this.invitacionesService.aceptarInvitacion(invitacion.id).subscribe({
      next: (resp: RespuestaAceptarInvitacion) => {
        this.procesandoId = null;
        this.toastService.exito(
          `¡Invitación aceptada! Ya puedes colaborar en "${resp.proyecto.nombre}".`
        );
      },
      error: (err: HttpErrorResponse) => {
        this.procesandoId = null;
        const msg = (err.error && typeof err.error.detail === 'string')
          ? err.error.detail
          : 'No se pudo aceptar la invitación.';
        this.toastService.error(msg);
      }
    });
  }

  public rechazar(invitacion: InvitacionPendiente): void {
    if (this.procesandoId !== null) return;
    this.procesandoId = invitacion.id;

    this.invitacionesService.rechazarInvitacion(invitacion.id).subscribe({
      next: () => {
        this.procesandoId = null;
        this.toastService.info(
          `Has rechazado la invitación al proyecto "${invitacion.proyecto.nombre}".`
        );
      },
      error: (err: HttpErrorResponse) => {
        this.procesandoId = null;
        const msg = (err.error && typeof err.error.detail === 'string')
          ? err.error.detail
          : 'No se pudo rechazar la invitación.';
        this.toastService.error(msg);
      }
    });
  }
}
