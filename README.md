# Accirepp (API + App)

Quick helpers for running the local app and API.

Run DB init (creates `accirepp_db` with `users` and `reports` tables):

```bash
npm run init-db
```

If you use XAMPP, you can run the provided helpers which try to locate XAMPP's `mysql.exe` and run the same SQL:

Windows (batch):

```powershell
scripts\init_db_xampp.bat
```

Windows (PowerShell):

```powershell
.
scripts\init_db_xampp.ps1
```

Start the API server:

```bash
npm run server
```

Start the Angular app:

```bash
npm start
```

Notes:
# Accirepp

This project was generated with [Angular CLI](https://github.com/angular/angular-cli) version 16.2.16.

## Development server

Run `ng serve` for a dev server. Navigate to `http://localhost:4200/`. The application will automatically reload if you change any of the source files.

## Code scaffolding

Run `ng generate component component-name` to generate a new component. You can also use `ng generate directive|pipe|service|class|guard|interface|enum|module`.

## Build

Run `ng build` to build the project. The build artifacts will be stored in the `dist/` directory.

## Running unit tests

Run `ng test` to execute the unit tests via [Karma](https://karma-runner.github.io).

## Running end-to-end tests

Run `ng e2e` to execute the end-to-end tests via a platform of your choice. To use this command, you need to first add a package that implements end-to-end testing capabilities.

## Further help

To get more help on the Angular CLI use `ng help` or go check out the [Angular CLI Overview and Command Reference](https://angular.io/cli) page.

PHP API (XAMPP)
-----------------
If you'd prefer a PHP backend served by XAMPP/Apache, there's a small PHP API in `php-api/` that you can deploy to your XAMPP `htdocs` folder.

Deployment steps:

1. Copy the `php-api` folder to your XAMPP `htdocs` directory, e.g. `C:\xampp\htdocs\accirepp_api`.
2. Start Apache and MySQL from the XAMPP Control Panel.
3. Ensure the database `accirepp_db` exists (use `scripts\init_db_xampp.bat`, phpMyAdmin, or `npm run init-db`).
4. Access the endpoints:
	- Register: `POST http://localhost/accirepp_api/index.php/register` with JSON `{ "username":"user","password":"pass" }`
	- Login: `POST http://localhost/accirepp_api/index.php/login` with JSON `{ "username":"user","password":"pass" }`
	- Reports: `POST http://localhost/accirepp_api/index.php/reports` with the report JSON.

The PHP API files are:
- `php-api/config.php` — DB connection config (edit credentials if your MySQL has a password)
- `php-api/index.php` — router/handlers for `/register`, `/login`, `/reports`
