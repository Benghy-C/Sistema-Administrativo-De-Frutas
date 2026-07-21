import { TestBed } from '@angular/core/testing';

import { Login } from './login';

describe('Login', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [Login],
    }).compileComponents();
  });

  it('should show required errors after submitting an empty form', () => {
    const fixture = TestBed.createComponent(Login);
    fixture.detectChanges();

    const button = fixture.nativeElement.querySelector('.submit-button') as HTMLButtonElement;
    button.click();
    fixture.detectChanges();

    const errors = fixture.nativeElement.querySelectorAll('.field-error');
    expect(errors).toHaveLength(2);
  });

  it('should toggle password visibility', () => {
    const fixture = TestBed.createComponent(Login);
    fixture.detectChanges();

    const toggle = fixture.nativeElement.querySelector('.password-toggle') as HTMLButtonElement;
    const password = fixture.nativeElement.querySelector('#password') as HTMLInputElement;

    expect(password.type).toBe('password');
    toggle.click();
    fixture.detectChanges();
    expect(password.type).toBe('text');
  });
});
