import { Component } from '@angular/core';
import { Router } from '@angular/router';

@Component({
  selector: 'app-admin-register',
  templateUrl: './admin-register.component.html',
  styleUrls: ['./admin-register.component.css']
})
export class AdminRegisterComponent {
  username = '';
  password = '';
  confirmPassword = '';

  constructor(private router: Router) {}

  register(): void {
    const u = this.username.trim();
    const p = this.password.trim();
    const c = this.confirmPassword.trim();

    if (!u || !p || !c) {
      alert('All fields are required');
      return;
    }

    if (p !== c) {
      alert('Passwords do not match');
      return;
    }

    const admins = this.getAdmins();

    if (admins.some(a => a.username === u)) {
      alert('Admin username already exists');
      return;
    }

    admins.push({ username: u, password: p });
    localStorage.setItem('accirepp_admins', JSON.stringify(admins));
    localStorage.setItem('accirepp_admin_current', u);
    alert('Admin registered successfully!');
    this.router.navigate(['/admin-dashboard']);
  }

  private getAdmins(): Array<{ username: string; password: string }> {
    try {
      return JSON.parse(localStorage.getItem('accirepp_admins') || '[]');
    } catch {
      return [];
    }
  }
}
