import { Component } from '@angular/core';
import { Router } from '@angular/router';

@Component({
  selector: 'app-admin-login',
  templateUrl: './admin-login.component.html',
  styleUrls: ['./admin-login.component.css']
})
export class AdminLoginComponent {
  username = '';
  password = '';

  constructor(private router: Router) {}

  login(): void {
    const u = this.username.trim();
    const p = this.password.trim();

    if (!u || !p) {
      alert('Username and password are required');
      return;
    }

    const admins = this.getAdmins();
    const admin = admins.find(a => a.username === u && a.password === p);

    if (admin) {
      localStorage.setItem('accirepp_admin_current', u);
      this.router.navigate(['/admin-dashboard']);
    } else {
      alert('Invalid admin credentials');
    }
  }

  private getAdmins(): Array<{ username: string; password: string }> {
    try {
      return JSON.parse(localStorage.getItem('accirepp_admins') || '[]');
    } catch {
      return [];
    }
  }
}
