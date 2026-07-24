import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { timer } from 'rxjs';
import { AuthService } from '../../../services/auth-service';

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

  constructor(private loginservice: AuthService) {}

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

    const { email, password } = this.loginForm.getRawValue();

    const post = {
      p_email: email,       // Corregido el typo 'p_emaril' y el '=' por ':'
      p_password: password
    };

    timer(1200)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => {
        this.loading.set(false);
        console.log(email)
        //llamo al servico
        this.loginservice.iniciSeccion(post).subscribe({
          next: (data) => {

            if (data.error != '100') {
              console.log(data);
              this.resultMessage.set(
                'Inicio sección correctamente',
              );
              
            }else{
              console.log(data);
              this.resultMessage.set(
                data.mensaje,
              );
            }
          },
          error: (error) => {
            console.log(error);
          }
        });




      });
  }
}
