import { Component } from '@angular/core';
import { Router } from '@angular/router';
import { ApiService } from '../services/api.service';

@Component({
  selector: 'app-register',
  templateUrl: './register.component.html',
  styleUrls: ['./register.component.css']
})
export class RegisterComponent {

  username: string = '';
  password: string = '';
  confirmPassword: string = '';

  constructor(private router: Router, private api: ApiService) {}

  register(): void {
    const enteredUser = this.username?.trim();
    const enteredPass = this.password?.trim();
    const enteredConfirm = this.confirmPassword?.trim();

    if (!enteredUser || !enteredPass || !enteredConfirm) {
      alert('Username, password and confirm password are required');
      return;
    }

    if (enteredPass !== enteredConfirm) {
      alert('Passwords do not match');
      return;
    }

    // Call backend register endpoint
    this.api.register(enteredUser, enteredPass).subscribe({
      next: (res) => {
        const isSuccess = res?.success === true || (!!res?.message && res?.success !== false);

        if (isSuccess) {
          // Keep a local copy so login still works when backend is unavailable.
          this.upsertLocalUser(enteredUser, enteredPass);
          localStorage.setItem('accirepp_current', enteredUser);
          alert(res.message || 'Registered successfully');
          this.router.navigate(['/dashboard']);
        } else {
          alert(res?.message || 'Registration failed');
        }
      },
      error: (err) => {
        // Offline or server error: allow local registration fallback.
        if (this.registerLocally(enteredUser, enteredPass)) {
          return;
        }

        const msg = err?.error?.message || err?.message || 'Registration error';
        alert(msg);
      }
    });
  }

  private registerLocally(username: string, password: string): boolean {
    const users = this.getLocalUsers();
    const exists = users.some((u) => u.username === username);

    if (exists) {
      alert('Username exists');
      return false;
    }

    this.upsertLocalUser(username, password);
    localStorage.setItem('accirepp_current', username);
    alert('Registered successfully (offline mode)');
    this.router.navigate(['/dashboard']);
    return true;
  }

  private upsertLocalUser(username: string, password: string): void {
    const users = this.getLocalUsers();
    const index = users.findIndex((u) => u.username === username);

    if (index >= 0) {
      users[index] = { username, password };
    } else {
      users.push({ username, password });
    }

    localStorage.setItem('accirepp_users', JSON.stringify(users));
    localStorage.setItem('accirepp_user', JSON.stringify({ username, password }));
  }

  private getLocalUsers(): Array<{ username: string; password: string }> {
    const raw = localStorage.getItem('accirepp_users');
    if (!raw) {
      const singleRaw = localStorage.getItem('accirepp_user');
      if (!singleRaw) {
        return [];
      }

      try {
        const single = JSON.parse(singleRaw) as { username?: string; password?: string };
        if (!single?.username || !single?.password) {
          return [];
        }

        return [{ username: single.username, password: single.password }];
      } catch {
        return [];
      }
    }

    try {
      const parsed = JSON.parse(raw) as Array<{ username?: string; password?: string }>;
      return parsed
        .filter((u) => typeof u?.username === 'string' && typeof u?.password === 'string')
        .map((u) => ({ username: u.username as string, password: u.password as string }));
    } catch {
      return [];
    }
  }
}
