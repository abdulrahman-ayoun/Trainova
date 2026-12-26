import { HttpClient } from "@angular/common/http";
import { api } from "../core/services";
import { forkJoin, Subscription } from "rxjs";
import { HostListener } from "@angular/core";
import { Component, inject, input, signal } from "@angular/core";
import { RouterLink, RouterLinkActive, Router } from "@angular/router";
import { Observable } from "rxjs";
import { AuthService, explain } from "../core/services";
import { Student } from "../core/models";

import { Icon } from "./icon";
export const toast = signal("");
let timeout: number;
export function notify(message: string) {
  window.clearTimeout(timeout);
  toast.set(message);
  timeout = window.setTimeout(() => toast.set(""), 3000);
}
@Component({
  selector: "app-nav",
  imports: [Icon, RouterLink, RouterLinkActive],
  template: ` @if (open()) {
      <button
        class="shade"
        aria-label="Close menu"
        (click)="open.set(false)"
      ></button>
    }
    <aside [class.open]="open()" (click)="open.set(false)">
      <a routerLink="/overview" class="brand"
        ><svg width="36" height="36" viewBox="0 0 36 36">
          <path fill="#937cff" d="M1 4h34l-5 9H17L6 32H1L12 13H1Z" />
          <path fill="#65e0ce" d="M20 16h9L20 32h-9Z" /></svg
        >Trainova</a
      >
      <small>Workspace</small>
      @for (link of links; track link) {
        @if (link === "Overview" || link === "Courses" || auth.admin()) {
          <a
            [routerLink]="[
              '/',
              link === 'Overview' && !auth.admin()
                ? 'dashboard'
                : link.toLowerCase(),
            ]"
            routerLinkActive="active"
            ><ico [name]="link" />{{
              link === "Overview" && !auth.admin() ? "Dashboard" : link==="Courses"&&!auth.admin()?(auth.staff()?"My courses":"Explore courses"):link
            }}</a
          >
        }
      }
      @if (!auth.admin() && !auth.staff()) {
        <a routerLink="/mine" routerLinkActive="active"
          ><ico name="Enrollments" />My courses</a
        >
      }
      @if (auth.admin()) {
        <a routerLink="/enrollments/new" routerLinkActive="active"
          ><ico name="Enrollments" />Enroll student</a
        >
      }
      @if(auth.staff()&&!auth.admin()){<a routerLink="/roster" routerLinkActive="active"><ico name="Students"/>My students</a>}
      <a routerLink="/attendance" routerLinkActive="active"><ico name="Enrollments"/>{{auth.staff()?'Attendance':'My attendance'}}</a>
      <a routerLink="/schedule" routerLinkActive="active"><ico name="calendar"/>Schedule</a>
      <a routerLink="/notifications" routerLinkActive="active"><ico name="bell"/>Notifications</a>
      <small>Account</small><a routerLink="/settings" routerLinkActive="active"><ico name="layers"/>Settings</a>
      <a routerLink="/profile" routerLinkActive="active"
        ><ico name="Profile" />My profile</a
      >
      <div class="spacer"></div>
      <div class="sideart">
        <svg viewBox="0 0 210 115">
          <g fill="none" stroke="#877bff" stroke-width="1">
            @for (n of lines; track n) {
              <path
                [attr.d]="
                  'M-5 ' +
                  (42 + n * 3) +
                  ' Q60 ' +
                  (155 - n * 3) +
                  ' 115 ' +
                  (50 + n * 3) +
                  ' T220 ' +
                  (48 - n * 3)
                "
              />
            }
          </g>
        </svg>
      </div>
      @if (auth.session()) {
        <button (click)="logout()"><ico name="logout" />Sign out</button>
      } @else {
        <a routerLink="/login"><ico name="Profile" />Sign in</a>
      }
    </aside>
    @if (toast()) {
      <div role="status" class="toast">✓ &nbsp;{{ toast() }}</div>
    }
    <header>
      <button
        class="mobile icon"
        aria-label="Open menu"
        (click)="open.set(true)"
      >
        <ico name="menu" />
      </button>
      <div class="finder" (keydown.escape)="close()">
        <select
          aria-label="Category"
          #category
          (change)="search(term.value, category.value)"
        >
          <option>All</option>
          <option>Courses</option>
          @if (auth.admin()) {
            <option>Students</option>
            <option>Instructors</option>
          } @else if (auth.staff()) {
            <option>Students</option>
          }
        </select>
        <input
          #term
          type="search"
          [placeholder]="
            category.value === 'All'
              ? 'Search workspace…'
              : 'Search ' + category.value.toLowerCase() + '…'
          "
          (input)="search(term.value, category.value)"
          (focus)="search(term.value, category.value)"
          (keydown.arrowdown)="move(1, $event)"
          (keydown.arrowup)="move(-1, $event)"
          (keydown.enter)="choose(term)"
        />
        @if (panel() === "find") {
          <div class="fly">
            @for (r of results(); track $index; let idx = $index) {
              @if (idx === 0 || results()[idx - 1].kind !== r.kind) {
                <small>{{ r.kind }}</small>
              }
              <a
                [class.chosen]="idx === index()"
                [routerLink]="r.path"
                [queryParams]="r.params"
                (click)="term.value = ''; close()"
                ><ico [name]="r.kind" />{{ r.label }} <em>{{ r.sub }}</em></a
              >
            } @empty {
              <p>{{ hint() }}</p>
            }
          </div>
        }
      </div>
      <div class="spacer"></div>
      <button class="icon" aria-label="Toggle theme" (click)="theme()">
        <ico [name]="dark() ? 'sun' : 'moon'" />
      </button>
      <button
        class="icon bell"
        aria-label="Notifications"
        (click)="toggle('alerts'); refresh()"
      >
        <ico name="bell" />
        @if (count()) {
          <b>{{ count() }}</b>
        }
      </button>
      @if (auth.session(); as u) {
        <button class="account" aria-label="Account" (click)="toggle('user')">
          @if(photo()){<img width="38" height="38" style="border-radius:50%" [src]="photo()" alt="Profile">}@else{<b>{{ u.displayName.slice(0, 2).toUpperCase() }}</b>}<span
            >{{ u.displayName }}<em>{{ u.role }}</em></span
          >
        </button>
      }
      @if (panel() === "alerts") {
        <div class="fly">
          <h2>Notifications</h2>
          @if (count()) {
            <button class="quiet" (click)="read()">Mark all as read</button>
          }
          @for (n of alerts(); track n.id) {
            <p [class.chosen]="!n.seen">{{ n.text }}</p>
          } @empty {
            <p>No notifications yet.</p>
          }
        </div>
      }
      @if (panel() === "user") {
        <div class="fly" (click)="close()">
          <a routerLink="/profile">My profile</a
          ><a routerLink="/settings">Account settings</a
          ><button class="quiet" (click)="logout()">Sign out</button>
        </div>
      }
    </header>`,
})
export class Navbar {
  h = inject(HttpClient);
  panel = signal("");
  results = signal<any[]>([]);
  alerts = signal<any[]>([]);
  index = signal(0);
  hint = signal("");
  pending?: Subscription;
  timer = window.setInterval(() => this.refresh(), 10000);
  ngOnDestroy() {
    toast.set("");window.clearTimeout(timeout);
    clearInterval(this.timer);
    this.pending?.unsubscribe();
  }
  refresh() {
    this.h
      .get<any[]>(api + "me/notices")
      .subscribe({
        next: (v) => this.alerts.set(v),
        error: () =>
          this.alerts.set([
            { id: 0, text: "Could not load notifications", seen: true },
          ]),
      });
  }
  count() {
    return this.alerts().filter((x) => !x.seen).length;
  }
  read() {
    this.h
      .put(api + "me/read", {})
      .subscribe({
        next: () => this.refresh(),
        error: () => notify("Unable to update notifications"),
      });
  }
  @HostListener("document:click", ["$event"]) outside(e: MouseEvent) {
    if (!(e.target as Element).closest("header")) this.close();
  }
  @HostListener("document:keydown.escape") close() {
    this.panel.set("");
  }
  toggle(p: string) {
    this.panel.set(this.panel() === p ? "" : p);
  }
  move(d: number, e: Event) {
    e.preventDefault();
    let n = this.results().length;
    if (n) this.index.set((this.index() + d + n) % n);
  }
  choose(input: HTMLInputElement) {
    let r = this.results()[this.index()];
    if (r) {
      input.value = "";
      this.close();
      this.router.navigate([r.path], { queryParams: r.params });
    }
  }
  search(q: string, k: string) {
    this.pending?.unsubscribe();
    q = q.trim().toLowerCase();
    if (!q) {
      this.close();
      return;
    }
    this.index.set(0);
    this.panel.set("find");
    this.results.set([]);
    this.hint.set("Searching…");
    if (this.auth.staff() && !this.auth.admin()) {
      this.pending = this.h.get<any[]>(api + "courses").subscribe({
        next: (cs) => {
          const hits = cs
            .filter((c) => c.title.toLowerCase().includes(q))
            .map((c) => ({
              kind: "Courses",
              label: c.title,
              sub: c.instructorName,
              path: "/courses/" + c.id,
            }));
          if (k === "Courses" || !cs.length) {
            this.results.set(hits);
            this.hint.set("No matches found");
            return;
          }
          this.pending = forkJoin(
            cs.map((c) =>
              this.h.get<any[]>(api + "courses/" + c.id + "/students"),
            ),
          ).subscribe({
            next: (sets) => {
              this.results.set([
                ...(k === "All" ? hits : []),
                ...sets.flatMap((set, i) =>
                  set
                    .filter((x) => x.name.toLowerCase().includes(q))
                    .map((x) => ({
                      kind: "Students",
                      label: x.name,
                      sub: cs[i].title + " · #" + x.studentId,
                      path: "/courses/" + cs[i].id,
                    })),
                ),
              ]);
              this.hint.set("No matches found");
            },
            error: (e) => this.hint.set(explain(e)),
          });
        },
        error: (e) => this.hint.set(explain(e)),
      });
      return;
    }
    let groups = (
      this.auth.admin() ? ["Courses", "Students", "Instructors"] : ["Courses"]
    ).filter((g) => k === "All" || k === g);
    this.pending = forkJoin(
      groups.map((g) => this.h.get<any[]>(api + g.toLowerCase())),
    ).subscribe({
      next: (sets) => {
        this.results.set(
          sets.flatMap((set, i) =>
            set
              .filter((x) =>
                [x.title, x.name, x.email, x.instructorName]
                  .join(" ")
                  .toLowerCase()
                  .includes(q),
              )
              .slice(0, 6)
              .map((x) => ({
                label: x.title || x.name,
                sub: x.email || x.instructorName,
                kind: groups[i],
                path:
                  "/" +
                  groups[i].toLowerCase() +
                  "/" +
                  x.id +
                  (x.specialization ? "/edit" : ""),
                params: {},
              })),
          ),
        );
        this.hint.set("No matches found");
      },
      error: (e) => this.hint.set(explain(e)),
    });
  }

  photo=signal('');
  @HostListener('window:profile-update') refreshPhoto(){this.h.get<any>(api+'me/profile').subscribe(x=>this.photo.set(x.photo))}
  toast = toast;
  links = ["Overview", "Courses", "Students", "Instructors"];
  lines = Array.from({ length: 20 }, (_, i) => i);
  auth = inject(AuthService);
  router = inject(Router);
  open = signal(false);
  dark = signal(localStorage.getItem("tn-theme") === "dark");
  constructor() {
    this.refreshPhoto();this.refresh();
    document.documentElement.classList.toggle("dark", this.dark());
  }
  theme() {
    this.dark.update((x) => !x);
    localStorage.setItem("tn-theme", this.dark() ? "dark" : "light");
    document.documentElement.classList.toggle("dark", this.dark());
  }
  logout() {
    this.auth.logout();
    this.router.navigateByUrl("/login");
  }
}
@Component({
  selector: "app-state",
  template: ` @if (busy()) {
      <p role="status">Working…</p>
    }
    @if (error()) {
      <p role="alert">{{ error() }}</p>
    }
    @if (!busy() && !error() && empty()) {
      <p class="note">{{ empty() }}</p>
    }`,
})
export class State {
  busy = input(false);
  error = input("");
  empty = input("");
}
@Component({
  selector: "student-card",
  template: ` <span class="tag">{{ student().major }}</span>
    <h2>{{ student().name }}</h2>
    <p>
      {{ student().email }}<br />{{ student().phone }} · Age {{ student().age }}
    </p>`,
})
export class StudentCard {
  student = input.required<Student>();
}
export class Page {
  auth = inject(AuthService);
  router = inject(Router);
  busy = signal(false);
  error = signal("");
  notice = signal("");
  run<T>(request: Observable<T>, done: (data: T) => void) {
    this.busy.set(true);
    this.error.set("");
    this.notice.set("");
    request.subscribe({
      next: (data) => {
        this.busy.set(false);
        done(data);
      },
      error: (e) => {
        this.busy.set(false);
        this.error.set(explain(e));
      },
    });
  }
}
