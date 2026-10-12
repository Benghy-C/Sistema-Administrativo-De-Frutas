import { DOCUMENT } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  ElementRef,
  HostListener,
  inject,
  OnDestroy,
  signal,
  ViewChild,
} from '@angular/core';
import { Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';

import { ToastService } from '../../core/services/toast.service';
import { AuthService } from '../../core/services/auth.service';

@Component({
  selector: 'app-admin-layout',
  standalone: true,
  imports: [RouterLink, RouterLinkActive, RouterOutlet],
  templateUrl: './admin-layout.html',
  styleUrl: './admin-layout.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AdminLayout implements OnDestroy {
  protected readonly authService = inject(AuthService);
  private readonly document = inject(DOCUMENT);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);
  private previousBodyOverflow: string | null = null;

  @ViewChild('menuButton') private menuButton?: ElementRef<HTMLButtonElement>;
  @ViewChild('navigation') private navigation?: ElementRef<HTMLElement>;
  @ViewChild('sidebar') private sidebar?: ElementRef<HTMLElement>;
  @ViewChild('accountContainer') private accountContainer?: ElementRef<HTMLElement>;
  @ViewChild('accountTrigger') private accountTrigger?: ElementRef<HTMLButtonElement>;
  @ViewChild('accountMenu') private accountMenu?: ElementRef<HTMLElement>;

  protected readonly menuOpen = signal(false);
  protected readonly accountMenuOpen = signal(false);
  protected readonly userName = computed(() => this.authService.currentUser()?.name ?? 'Usuario');
  protected readonly userRoles = computed(() => (this.authService.currentUser()?.roles ?? [])
    .map(role => ({ admin: 'Administrador', viewer: 'Consulta', 'colaborador-1': 'Colaborador' } as Record<string, string>)[role] ?? role)
    .join(' · ') || 'Sin rol asignado');
  protected readonly userInitials = computed(() =>
    this.userName()
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => part.charAt(0))
      .join('')
      .toUpperCase(),
  );

  protected toggleMenu(): void {
    if (this.menuOpen()) {
      this.closeMenu();
      return;
    }

    this.accountMenuOpen.set(false);
    this.menuOpen.set(true);
    this.lockBodyScroll();
    queueMicrotask(() => this.navigation?.nativeElement.querySelector<HTMLElement>('a')?.focus());
  }

  protected closeMenu(restoreFocus = false): void {
    this.menuOpen.set(false);
    this.releaseBodyScroll();

    if (restoreFocus) {
      queueMicrotask(() => this.menuButton?.nativeElement.focus());
    }
  }

  protected toggleAccountMenu(): void {
    const open = !this.accountMenuOpen();
    this.accountMenuOpen.set(open);

    if (open) {
      queueMicrotask(() =>
        this.accountMenu?.nativeElement.querySelector<HTMLButtonElement>('button')?.focus(),
      );
    }
  }

  protected closeAccountMenu(restoreFocus = false): void {
    this.accountMenuOpen.set(false);

    if (restoreFocus) {
      queueMicrotask(() => this.accountTrigger?.nativeElement.focus());
    }
  }

  protected logout(): void {
    this.closeAccountMenu();
    this.closeMenu();
    this.authService.logout();
    void this.router.navigateByUrl('/login').then(navigated => {
      if (navigated) this.toast.success('Cerraste sesión correctamente.');
    });
  }

  ngOnDestroy(): void {
    this.releaseBodyScroll();
  }

  @HostListener('document:click', ['$event'])
  protected handleDocumentClick(event: MouseEvent): void {
    const target = event.target;

    if (
      this.accountMenuOpen() &&
      target instanceof Node &&
      !this.accountContainer?.nativeElement.contains(target)
    ) {
      this.closeAccountMenu();
    }
  }

  @HostListener('document:keydown', ['$event'])
  protected handleDocumentKeydown(event: KeyboardEvent): void {
    if (event.key === 'Escape') {
      if (this.accountMenuOpen()) {
        event.preventDefault();
        this.closeAccountMenu(true);
        return;
      }

      if (this.menuOpen()) {
        event.preventDefault();
        this.closeMenu(true);
      }

      return;
    }

    if (event.key === 'Tab' && this.menuOpen()) {
      this.keepFocusInsideSidebar(event);
    }
  }

  private keepFocusInsideSidebar(event: KeyboardEvent): void {
    const focusableElements = Array.from(
      this.sidebar?.nativeElement.querySelectorAll<HTMLElement>(
        'a[href], button:not([disabled])',
      ) ?? [],
    );

    if (!focusableElements.length) {
      return;
    }

    const first = focusableElements[0];
    const last = focusableElements.at(-1);
    const activeElement = this.document.activeElement;

    if (event.shiftKey && activeElement === first) {
      event.preventDefault();
      last?.focus();
    } else if (!event.shiftKey && activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  }

  private lockBodyScroll(): void {
    if (this.previousBodyOverflow !== null) {
      return;
    }

    this.previousBodyOverflow = this.document.body.style.overflow;
    this.document.body.style.overflow = 'hidden';
  }

  private releaseBodyScroll(): void {
    if (this.previousBodyOverflow === null) {
      return;
    }

    this.document.body.style.overflow = this.previousBodyOverflow;
    this.previousBodyOverflow = null;
  }
}
