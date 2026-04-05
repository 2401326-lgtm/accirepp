import { Component } from '@angular/core';
import { Router } from '@angular/router';
import { ApiService } from '../services/api.service';

@Component({
  selector: 'app-login',
  templateUrl: './login.component.html',
  styleUrls: ['./login.component.css']
})
export class LoginComponent {

  username: string = '';
  password: string = '';

  constructor(private router: Router, private api: ApiService) {}

  login(): void {
    const enteredUser = this.username?.trim();
    const enteredPass = this.password?.trim();

    if (!enteredUser || !enteredPass) {
      alert('Username and password are required');
      return;
    }

    // Try backend login first
    this.api.login(enteredUser, enteredPass).subscribe({
      next: (res) => {
        if (res && res.success) {
          localStorage.setItem('accirepp_current', res.user?.username || enteredUser);
          alert('Login Successful!');
          this.router.navigate(['/dashboard']);
        } else {
          // If API rejects, still allow local fallback users (offline mode).
          if (this.tryLocalLogin(enteredUser, enteredPass)) {
            return;
          }

          alert('Invalid Credentials');
        }
      },
      error: (err) => {
        console.error('Login request error:', err);

        if (this.tryLocalLogin(enteredUser, enteredPass)) {
          return;
        }

        const serverMsg = err?.error?.message || err?.message || 'Unable to contact server';
        alert(`Login failed: ${serverMsg}`);
      }
    });
  }

  private tryLocalLogin(username: string, password: string): boolean {
    const users = this.getLocalUsers();
    const user = users.find((u) => u.username === username && u.password === password);

    if (!user) {
      return false;
    }

    localStorage.setItem('accirepp_current', user.username);
    alert('Login successful (offline mode)');
    this.router.navigate(['/dashboard']);
    return true;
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
