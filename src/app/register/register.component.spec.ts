import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { RouterTestingModule } from '@angular/router/testing';
import { FormsModule } from '@angular/forms';
import { of } from 'rxjs';

import { RegisterComponent } from './register.component';
import { ApiService } from '../services/api.service';

describe('RegisterComponent', () => {
  let component: RegisterComponent;
  let fixture: ComponentFixture<RegisterComponent>;
  let apiSpy: jasmine.SpyObj<ApiService>;
  let router: Router;
  let navigateSpy: jasmine.Spy;
  let alertSpy: jasmine.Spy;

  beforeEach(() => {
    apiSpy = jasmine.createSpyObj<ApiService>('ApiService', ['register']);

    TestBed.configureTestingModule({
      imports: [RouterTestingModule, FormsModule],
      declarations: [RegisterComponent],
      providers: [{ provide: ApiService, useValue: apiSpy }]
    });

    router = TestBed.inject(Router);
    navigateSpy = spyOn(router, 'navigate');
    alertSpy = spyOn(window, 'alert');

    fixture = TestBed.createComponent(RegisterComponent);
    component = fixture.componentInstance;
    localStorage.clear();
    fixture.detectChanges();
  });

  afterEach(() => {
    localStorage.clear();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('shows validation alert for missing fields', () => {
    component.username = 'alice';
    component.password = '';
    component.confirmPassword = '';

    component.register();

    expect(apiSpy.register).not.toHaveBeenCalled();
    expect(alertSpy).toHaveBeenCalledWith('Username, password and confirm password are required');
  });

  it('shows validation alert for password mismatch', () => {
    component.username = 'alice';
    component.password = 'pass1';
    component.confirmPassword = 'pass2';

    component.register();

    expect(apiSpy.register).not.toHaveBeenCalled();
    expect(alertSpy).toHaveBeenCalledWith('Passwords do not match');
  });

  it('accepts success response when success flag is true', () => {
    apiSpy.register.and.returnValue(of({ success: true }));
    component.username = 'alice';
    component.password = 'pass123';
    component.confirmPassword = 'pass123';

    component.register();

    expect(apiSpy.register).toHaveBeenCalledWith('alice', 'pass123');
    expect(localStorage.getItem('accirepp_current')).toBe('alice');
    expect(alertSpy).toHaveBeenCalledWith('Registered successfully');
    expect(navigateSpy).toHaveBeenCalledWith(['/dashboard']);
  });

  it('accepts success response when message exists without success flag', () => {
    apiSpy.register.and.returnValue(of({ message: 'Registered Successfully' }));
    component.username = 'bob';
    component.password = 'pass123';
    component.confirmPassword = 'pass123';

    component.register();

    expect(apiSpy.register).toHaveBeenCalledWith('bob', 'pass123');
    expect(localStorage.getItem('accirepp_current')).toBe('bob');
    expect(alertSpy).toHaveBeenCalledWith('Registered Successfully');
    expect(navigateSpy).toHaveBeenCalledWith(['/dashboard']);
  });

  it('shows failure alert when response does not indicate success', () => {
    apiSpy.register.and.returnValue(of({ success: false }));
    component.username = 'charlie';
    component.password = 'pass123';
    component.confirmPassword = 'pass123';

    component.register();

    expect(alertSpy).toHaveBeenCalledWith('Registration failed');
    expect(navigateSpy).not.toHaveBeenCalled();
    expect(localStorage.getItem('accirepp_current')).toBeNull();
  });
});
