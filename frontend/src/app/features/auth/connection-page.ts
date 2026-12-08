import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { ArrowRight, CircleCheck, LucideAngularModule, Package, Route, Truck } from 'lucide-angular';
import { firstValueFrom } from 'rxjs';
import { AuthService } from '../../core/auth/auth.service';
import { ApiError } from '../../core/http/api-error';
import { authorizedReturnUrl } from '../../core/navigation/workspace-routes';
import { Button } from '../../shared/components/ui/button/button';
import { Alert } from '../../shared/components/ui/feedback/feedback';
import { FormField, NativeControl, PasswordInput } from '../../shared/components/ui/forms/form-field';

@Component({
  imports: [ReactiveFormsModule, LucideAngularModule, Button, Alert, FormField, NativeControl, PasswordInput],
  templateUrl: './connection-page.html',
  styleUrl: './connection-page.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ConnectionPage {
  protected readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  protected readonly truck = Truck;
  protected readonly routeIcon = Route;
  protected readonly arrow = ArrowRight;
  protected readonly steps = [
    { label: 'Enlèvement', icon: Package },
    { label: 'Acheminement', icon: Truck },
    { label: 'Livraison', icon: CircleCheck },
  ];
  protected readonly form = new FormGroup({
    username: new FormControl('', { nonNullable: true, validators: [Validators.required] }),
    password: new FormControl('', { nonNullable: true, validators: [Validators.required] }),
  });
  protected readonly busy = signal(false);
  protected readonly message = signal<string | null>(null);
  protected readonly expired = this.route.snapshot.queryParamMap.has('expiree');

  protected async submit(): Promise<void> {
    if (this.busy()) return;
    this.message.set(null);
    if (!this.form.controls.username.value.trim()) this.form.controls.username.setValue('');
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    const { username, password } = this.form.getRawValue();
    this.busy.set(true);
    this.form.disable();
    try {
      const user = await firstValueFrom(this.auth.login(username.trim(), password));
      await this.router.navigateByUrl(authorizedReturnUrl(this.route.snapshot.queryParamMap.get('retour'), user.role), {
        replaceUrl: true,
      });
    } catch (error) {
      this.message.set(this.loginMessage(error));
    } finally {
      this.form.controls.password.reset();
      this.form.enable();
      this.busy.set(false);
    }
  }

  private loginMessage(error: unknown): string {
    if (error instanceof ApiError) {
      if (error.code === 'INVALID_CREDENTIALS' || error.status === 401) return 'Identifiant ou mot de passe incorrect.';
      if (error.code === 'CSRF_REJECTED') return 'La vérification de sécurité a échoué. Soumettez de nouveau le formulaire.';
      if (error.status === 429) return 'Trop de tentatives de connexion. Réessayez dans quelques instants.';
      if (error.status === 0) return 'Connexion au serveur indisponible. Réessayez dans quelques instants.';
    }
    return 'La connexion n’a pas pu être confirmée. Réessayez dans quelques instants.';
  }
}
