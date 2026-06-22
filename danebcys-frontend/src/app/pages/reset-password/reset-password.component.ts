import { CommonModule } from '@angular/common';
import { Component, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { AuthService } from '../../services/auth.service';
import { I18nService } from '../../services/i18n.service';

@Component({
  selector: 'app-reset-password',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink],
  templateUrl: './reset-password.component.html',
  styleUrl: './reset-password.component.scss'
})
export class ResetPasswordComponent implements OnInit {
  private readonly authService = inject(AuthService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  readonly i18n = inject(I18nService);

  email = '';
  code = '';
  newPassword = '';
  readonly loading = signal(false);
  readonly error = signal<string | null>(null);
  readonly success = signal(false);

  ngOnInit(): void {
    const emailParam = this.route.snapshot.queryParamMap.get('email');
    if (emailParam) {
      this.email = emailParam;
    }
  }

  t(key: string): string {
    return this.i18n.t(key);
  }

  submit(): void {
    this.loading.set(true);
    this.error.set(null);

    this.authService.resetPassword(this.email, this.code, this.newPassword).subscribe({
      next: () => {
        this.success.set(true);
        setTimeout(() => this.router.navigate(['/login-client']), 2000);
      },
      error: (err: { error?: { error?: string } }) => {
        this.error.set(err.error?.error ?? this.t('auth.error'));
      },
      complete: () => this.loading.set(false)
    });
  }
}
