import { Home } from "./app/features/home";
import {Personal} from "./app/academy";import { Account, Login } from "./app/access";
import { Component, inject, effect } from "@angular/core";
import { bootstrapApplication } from "@angular/platform-browser";
import { provideHttpClient, withInterceptors } from "@angular/common/http";
import {
  Router,
  ActivatedRouteSnapshot,
  BaseRouteReuseStrategy,
  RouteReuseStrategy,
  Routes,
  provideRouter,
  withHashLocation,
  RouterOutlet,
  RouterLink,
} from "@angular/router";
import { AuthService, bearer } from "./app/core/services";
import { Navbar } from "./app/shared/ui";
import { ListPage } from "./app/features/lists";
import { DetailsPage, EnrollmentPage } from "./app/features/details";
import { EditPage } from "./app/features/forms";

@Component({
  imports: [RouterLink],
  template:
    '<h1>Page not found</h1><a routerLink="/students">Back to students</a>',
})
class Missing {}
// Forms read a route snapshot. Recreate them when the target record changes.
class RecordStrategy extends BaseRouteReuseStrategy {
  override shouldReuseRoute(
    next: ActivatedRouteSnapshot,
    previous: ActivatedRouteSnapshot,
  ) {
    return (
      super.shouldReuseRoute(next, previous) &&
      next.params["id"] === previous.params["id"] &&
      next.queryParams["course"] === previous.queryParams["course"]
    );
  }
}
const guest = () =>
  !inject(AuthService).session() || inject(Router).parseUrl("/overview");
const admin = () =>
  inject(AuthService).admin() || inject(Router).parseUrl("/dashboard");
const signedIn = () =>
  !!inject(AuthService).session() || inject(Router).parseUrl("/login");
const routes: Routes = [
  { path: "", pathMatch: "full", redirectTo: "overview" },
  {
    path: "overview",
    component: Home,
    canActivate: [
      () =>
        inject(AuthService).admin() || inject(Router).parseUrl("/dashboard"),
    ],
  },
  { path: "dashboard", component: Personal, canActivate: [signedIn] },
  { path: "mine", component: Personal, canActivate: [signedIn] },
  ...["schedule","attendance","roster","notifications"].map(path=>({path,component:Personal,canActivate:[signedIn]})),
  { path: "settings", component: Account, canActivate: [signedIn] },
  { path: "forgot", component: Login, canActivate: [guest] },
  { path: "profile", component: Account, canActivate: [signedIn] },
  { path: "login", component: Login, canActivate: [guest] },
  { path: "register", component: Login, canActivate: [guest] },
  {
    path: "enrollments/new",
    component: EnrollmentPage,
    canActivate: [admin],
  },
];
for (const kind of ["students", "instructors", "courses"]) {
  routes.push(
    {
      path: kind,
      canActivate: kind === "courses" ? [signedIn] : [admin],
      component: ListPage,
      data: { kind },
    },
    {
      path: kind + "/new",
      component: EditPage,
      data: { kind },
      canActivate: [admin],
    },
    {
      path: kind + "/:id/edit",
      component: EditPage,
      data: { kind },
      canActivate: [admin],
    },
  );
  if (kind !== "instructors")
    routes.push({
      path: kind + "/:id",
      canActivate: kind === "courses" ? [signedIn] : [admin],
      component: DetailsPage,
      data: { kind },
    });
}
routes.push({ path: "**", component: Missing });
@Component({
  selector: "app-root",
  imports: [RouterOutlet, Navbar],
  template: `@if (auth.session()) {
      <app-nav />
    }
    <main [class.entry]="!auth.session()"><router-outlet /></main>`,
})
class App {
  auth = inject(AuthService);
  router = inject(Router);
  constructor() {
    effect(() => {
      if (!this.auth.session() && !/login|register|forgot/.test(location.hash))
        this.router.navigateByUrl("/login");
    });
  }
}
bootstrapApplication(App, {
  providers: [
    provideRouter(routes, withHashLocation()),
    { provide: RouteReuseStrategy, useClass: RecordStrategy },
    provideHttpClient(withInterceptors([bearer])),
  ],
});
