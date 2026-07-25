import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import { finalize } from 'rxjs';

import { AuthError } from '../../../core/models/auth.models';
import { AuthService } from '../../../core/services/auth.service';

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

  protected readonly submitted = signal(false);
  protected readonly loading = signal(false);
  protected readonly passwordVisible = signal(false);
  protected readonly recoveryNotice = signal(false);
  protected readonly resultMessage = signal('');
  protected readonly messageTone = signal<MessageTone>(null);

  protected readonly loginForm = this.formBuilder.nonNullable.group({
    email: ['', [Validators.required, Validators.email]],
    password: ['', [Validators.required, Validators.minLength(6)]],
    remember: [false],
  });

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

    console.log('Botón presionado, iniciando petición...');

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

    const { email, password } = this.loginForm.getRawValue();

    this.authService.login({ email, password })
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.loading.set(false)),
      )
      .subscribe({
        next: (user) => {
          console.log(user);
          this.messageTone.set('success');
          this.resultMessage.set(`Inicio de sesión correcto. Bienvenido, ${user.name}.`);
          void this.router.navigateByUrl('/caja/pedidos');
        },
        error: (error: unknown) => {
          console.log(error);
          this.messageTone.set('error');
          this.resultMessage.set(this.getErrorMessage(error));
        },
      });
  }

  private getErrorMessage(error: unknown): string {
    if (error instanceof AuthError) {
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
