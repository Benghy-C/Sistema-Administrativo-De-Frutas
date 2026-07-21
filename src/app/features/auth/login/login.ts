import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { timer } from 'rxjs';

type LoginControl = 'email' | 'password';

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

  protected readonly submitted = signal(false);
  protected readonly loading = signal(false);
  protected readonly passwordVisible = signal(false);
  protected readonly recoveryNotice = signal(false);
  protected readonly resultMessage = signal('');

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
  }

  protected submit(): void {
    this.submitted.set(true);
    this.recoveryNotice.set(false);
    this.resultMessage.set('');

    if (this.loginForm.invalid) {
      this.loginForm.markAllAsTouched();
      return;
    }

    if (this.loading()) {
      return;
    }

    this.loading.set(true);

    timer(1200)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => {
        this.loading.set(false);
        this.resultMessage.set(
          'Datos validados. La conexión al sistema se habilitará en el siguiente paso.',
        );
      });
  }
}
