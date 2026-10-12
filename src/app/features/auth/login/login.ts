import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import { finalize } from 'rxjs';

import { ToastService } from '../../../core/services/toast.service';
import { AuthError } from '../../../core/models/auth.models';
import { AuthService } from '../../../core/services/auth.service';
import { authorizedDestination } from '../../../core/authorized-destination';

type LoginControl = 'email' | 'password';
type MessageTone = 'success' | 'error' | null;

@Component({
  selector: 'app-login',
  standalone: true,
  imports: [ReactiveFormsModule],
  templateUrl: './login.html',
  styleUrl: './login.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Login {
  private readonly formBuilder = inject(FormBuilder);
  private readonly destroyRef = inject(DestroyRef);
  private readonly authService = inject(AuthService);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);

  protected readonly submitted = signal(false);
  protected readonly loading = signal(false);
  protected readonly passwordVisible = signal(false);
  protected readonly recoveryNotice = signal(false);
  protected readonly resultMessage = signal('');
  protected readonly messageTone = signal<MessageTone>(null);

  protected readonly loginForm = this.formBuilder.nonNullable.group({
    email: ['', [Validators.required, Validators.email]],
    password: ['', [Validators.required, Validators.maxLength(4096)]],
    remember: [false],
  });

  constructor() {
    const state = this.router.currentNavigation?.()?.extras.state ?? history.state;
    if (state?.accountInactive) {
      this.resultMessage.set('Tu cuenta está inactiva. Contacta al administrador para recuperar el acceso.');
      this.messageTone.set('error');
    } else if (state?.sessionExpired) {
      this.resultMessage.set('Tu sesión terminó. Vuelve a iniciar sesión para continuar.');
      this.messageTone.set('error');
    }
  }

  protected showError(controlName: LoginControl): boolean {
    const control = this.loginForm.controls[controlName];
    return control.invalid && (control.touched || this.submitted());
  }

  protected togglePassword(): void {
    this.passwordVisible.update((visible) => !visible);
  }

  protected showRecovery(event: Event): void {
    event.preventDefault();
    this.recoveryNotice.set(true);
    this.resultMessage.set('');
    this.messageTone.set(null);
  }

  protected submit(): void {

    this.submitted.set(true);
    this.recoveryNotice.set(false);
    this.resultMessage.set('');
    this.messageTone.set(null);

    if (this.loginForm.invalid) {
      this.loginForm.markAllAsTouched();
      return;
    }

    if (this.loading()) {
      return;
    }

    this.loading.set(true);

    const { email, password, remember } = this.loginForm.getRawValue();

    this.authService.login({ email, password }, remember)
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.loading.set(false)),
      )
      .subscribe({
        next: (user) => {
          const destination = authorizedDestination(user);
          if (!destination) {
            this.messageTone.set('error');
            this.resultMessage.set('Tu cuenta todavía no tiene permisos asignados. Contacta al administrador para habilitar tu acceso.');
            return;
          }
          this.messageTone.set('success');
          this.resultMessage.set(`Inicio de sesión correcto. Bienvenido, ${user.name}.`);
          void this.router.navigateByUrl(destination).then(navigated => {
            if (navigated) this.toast.success(`Bienvenido, ${user.name}. Iniciaste sesión correctamente.`);
          });
        },
        error: (error: unknown) => {

          this.messageTone.set('error');
          this.resultMessage.set(this.getErrorMessage(error));
        },
      });
  }

  private getErrorMessage(error: unknown): string {
    if (error instanceof AuthError) {
      if (error.reason === 'inactive-account') return 'Tu cuenta está inactiva. Contacta al administrador para recuperar el acceso.';
      if (error.reason === 'too-many-attempts') return 'Hay demasiados intentos seguidos. Espera un minuto y vuelve a intentarlo.';
      if (error.reason === 'invalid-credentials') {
        return 'Correo o contraseña incorrectos.';
      }

      if (error.reason === 'server-unavailable') {
        return 'No pudimos conectar con el servidor. Inténtalo nuevamente.';
      }
    }

    return 'Ocurrió un problema al iniciar sesión.';
  }
}
