# Accirepp - AI Coding Agent Instructions

## Quick Overview
**Accirepp** is an Angular 16 application built from the Angular CLI default template. It's a modular, routing-enabled SPA with strict TypeScript configuration and comprehensive test coverage using Jasmine/Karma.
z
**Key Tech:**
- Angular 16.2.x with strict mode enabled
- TypeScript 5.1 with `strict: true` + `noImplicitOverride`, `noPropertyAccessFromIndexSignature`, `noImplicitReturns`
- Modular architecture via `NgModule` and routing
- Jasmine/Karma for unit testing
- RxJS 7.8 for reactive patterns

## Project Structure

```
src/
├── app/                       # Main application module
│   ├── app.module.ts         # Root module (imports BrowserModule, AppRoutingModule)
│   ├── app-routing.module.ts # Routing configuration (currently empty routes)
│   ├── app.component.ts      # Root component
│   ├── app.component.html    # Root template
│   ├── app.component.css     # Global component styles
│   └── app.component.spec.ts # Jasmine test suite (TestBed pattern)
├── main.ts                   # Bootstrap entry point (bootstraps AppModule)
├── styles.css               # Global styles
└── index.html               # HTML entry point
```

## Critical Workflows

### Development Server
```bash
npm start  # Runs 'ng serve' - dev server at http://localhost:4200
```
Server auto-reloads on source file changes. Helpful for iterative development.

### Build & Testing
```bash
npm run build    # Production build → dist/accirepp/
npm run watch    # Watch mode build (development configuration)
npm test         # Runs Jasmine unit tests via Karma
```

### Component Generation
```bash
ng generate component path/component-name
ng generate service path/service-name
ng generate module path/module-name
```
All scaffolded code respects the strict TypeScript and template settings.

## Code Conventions & Patterns

### TypeScript Strictness
- **All code is in strict mode** - null checks, explicit types required
- No `any` types without justification
- All functions must have explicit return types in service/class context
- Template strict mode enabled (`strictTemplates: true`) - bindings are type-checked

**Pattern Example** - services in `src/app/services/`:
```typescript
import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';

@Injectable({ providedIn: 'root' })
export class DataService {
  getData(): Observable<any[]> {
    // Return type always explicit
  }
}
```

### Module Architecture
- Root module in [app.module.ts](../src/app/app.module.ts) imports core modules: `BrowserModule`, `AppRoutingModule`
- New feature modules should be added to `imports` in `AppModule` or via lazy-loading routes
- Always use `{ providedIn: 'root' }` for singleton services (preferred over root module provider)

### Routing (_Currently empty_)
- Routes defined in [app-routing.module.ts](../src/app/app-routing.module.ts)
- Follow pattern: `{ path: 'feature', component: FeatureComponent }`
- Lazy loading: `{ path: 'lazy', loadChildren: () => import('./lazy/lazy.module').then(m => m.LazyModule) }`

### Component Structure
Each component follows this template from [app.component.ts](../src/app/app.component.ts):
```typescript
@Component({
  selector: 'app-example',
  templateUrl: './example.component.html',
  styleUrls: ['./example.component.css']
})
export class ExampleComponent { }
```
- Selector always prefixed with `app-`
- Template/styles external files (not inline)
- Component logic kept minimal; business logic goes in services

### Testing Patterns
Tests use TestBed (from [app.component.spec.ts](../src/app/app.component.spec.ts)):
```typescript
beforeEach(() => TestBed.configureTestingModule({
  imports: [RouterTestingModule],
  declarations: [ComponentUnderTest]
}));

it('test name', () => {
  const fixture = TestBed.createComponent(ComponentUnderTest);
  const component = fixture.componentInstance;
  expect(component).toBeTruthy();
});
```
- Name spec files with `.spec.ts` suffix (co-located with component)
- Use `RouterTestingModule` for components using router directives

## File Organization Guidelines

- **Components**: `src/app/components/component-name/component-name.component.ts|html|css|spec.ts`
- **Services**: `src/app/services/service-name.service.ts|spec.ts`
- **Shared Module**: Group reusable components/pipes/directives in `src/app/shared/shared.module.ts`
- **Feature Modules**: Group related features in `src/app/feature-name/` with own `feature-name.module.ts`

## TypeScript Configuration Notes
- Target: **ES2022** - modern JavaScript features available
- Module: **ES2022** - ES modules supported
- `noImplicitOverride: true` - must use `override` keyword when overriding parent methods
- `noPropertyAccessFromIndexSignature` - access typed properties, not via indexer
- Baseurl configured as `./` - absolute imports possible (e.g., `import from 'src/app/...`)

## RxJS Pattern Guidance
- Use Observables for async operations (HTTP, events, timers)
- Unsubscribe in `OnDestroy` or use `takeUntil` pattern to prevent memory leaks
- Prefer `.pipe()` chains over nested subscriptions
- Example in services:
```typescript
import { takeUntil } from 'rxjs/operators';

private destroy$ = new Subject<void>();

ngOnDestroy(): void { this.destroy$.next(); }

// In subscription:
obs$.pipe(takeUntil(this.destroy$)).subscribe(...);
```

## Build & Deployment
- Output: `dist/accirepp/` (configurable in [angular.json](../angular.json))
- Budget warnings: initial bundle <500KB, component styles <2KB
- Production build enables optimization and hashing

## Common Decisions to Make
1. **New Feature**: Create feature module with `ng generate module features/feature-name`
2. **Shared Component**: Add to `shared.module.ts` declarations and exports
3. **HTTP Calls**: Create typed service with injection token in module providers
4. **State Management**: Consider NgRx or simple service-based state for larger apps
