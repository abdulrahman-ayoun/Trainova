import { Component, inject, signal } from "@angular/core";
import { FormsModule } from "@angular/forms";
import { ActivatedRoute, RouterLink } from "@angular/router";
import { HttpClient } from "@angular/common/http";
import { forkJoin, of } from "rxjs";
import { api, CourseService } from "./core/services";
import { Course } from "./core/models";
import { Page, State, notify } from "./shared/ui";
import { DatePipe } from "@angular/common";

@Component({
  imports: [RouterLink, FormsModule, State],
  template: ` <div class="gateway">
    <section class="splash">
      <div class="brand">
        <svg width="44" height="44" viewBox="0 0 36 36">
          <path fill="#a992ff" d="M1 4h34l-5 9H17L6 32H1L12 13H1Z" />
          <path fill="#65e0ce" d="M20 16h9L20 32h-9Z" /></svg
        >Trainova
      </div>
      <h1>One academy.<br /><span>Every learner.</span></h1>
      <p>Courses, people and progress in one place.</p>
    </section>
    <form ngNativeValidate (ngSubmit)="submit()" class="stack">
      <h1>
        {{
          reg
            ? "Create student account"
            : forgot
              ? "Recover account"
              : "Welcome back"
        }}
      </h1>
      <app-state [busy]="busy()" [error]="error()" />
      @if (reg) {
        <label
          >Full name<input
            required
            minlength="2"
            name="name"
            [(ngModel)]="body.name"
        /></label>
        <label
          >Major<input required name="major" [(ngModel)]="body.major"
        /></label>
        <div class="tools">
          <label
            >Age<input
              type="number"
              min="16"
              max="100"
              required
              name="age"
              [(ngModel)]="body.age" /></label
          ><label
            >Phone<input required name="phone" [(ngModel)]="body.phone"
          /></label>
        </div>
      }
      <label
        >Email<input
          required
          type="email"
          name="email"
          autocomplete="username"
          [(ngModel)]="body.email"
      /></label>
      @if (sent) {
        <p>
          For registered emails, open the latest file in
          %LOCALAPPDATA%\\Trainova\\Outbox on the server. Code expires in 15
          minutes.
        </p>
        <label
          >Recovery code<input required name="code" [(ngModel)]="body.code"
        /></label>
      }
      @if (!forgot || sent) {
        <label
          >{{ sent ? "New password" : "Password" }}
          <div class="pass">
            <input
              required
              [minlength]="reg || sent ? 10 : 1"
              [placeholder]="reg || sent ? '10+ characters' : ''"
              [type]="show ? 'text' : 'password'"
              name="password"
              [(ngModel)]="body.password"
            /><button type="button" class="quiet" (click)="show = !show">
              {{ show ? "Hide" : "Show" }}
            </button>
          </div></label
        >
      }
      @if (!reg && !forgot) {
        <div class="row">
          <label
            ><input
              type="checkbox"
              name="remember"
              [(ngModel)]="auth.remember"
            />
            Remember me</label
          ><a routerLink="/forgot">Forgot password?</a>
        </div>
      }
      <button [disabled]="busy()">
        {{
          reg
            ? "Create account"
            : forgot
              ? sent
                ? "Save password"
                : "Request recovery code"
              : "Sign in"
        }}
      </button>
      @if (reg || forgot) {
        <a routerLink="/login">Back to sign in</a>
      } @else {
        <a routerLink="/register">Create student account →</a>
      }
    </form>
  </div>`,
})
export class Login extends Page {
  path = inject(ActivatedRoute).snapshot.routeConfig?.path;
  reg = this.path === "register";
  forgot = this.path === "forgot";
  show = false;
  sent = false;
  h = inject(HttpClient);
  body = {
    email: "",
    password: "",
    name: "",
    major: "",
    age: null,
    phone: "",
    code: "",
  };
  submit() {
    if (this.busy()) return;
    if (this.forgot)
      this.run(
        this.h.post(api + "me/" + (this.sent ? "reset" : "forgot"), this.body),
        () => {
          if (this.sent) this.router.navigateByUrl("/login");
          else this.sent = true;
        },
      );
    else if (this.reg)
      this.run(this.auth.register(this.body), () => this.login());
    else this.login();
  }
  login() {
    this.run(this.auth.login(this.body), () =>
      this.router.navigateByUrl("/overview"),
    );
  }
}
@Component({
  imports: [FormsModule, State],
  template: ` <h1>{{ settings ? "Account settings" : "My profile" }}</h1>
    <app-state [busy]="busy()" [error]="error()" />
    @if (auth.session(); as u) {
      <article class="stack narrow">
        <span class="tag">{{ u.role }}</span>
        <h2>{{ u.email }}</h2>
        @if (!settings) {
          @if(photo()){<img width="90" height="90" style="border-radius:50%" [src]="photo()" alt="Profile photo"><button class="quiet" (click)="photo.set('')">Remove photo</button>}
          <label>Profile photo<input type="file" accept="image/png,image/jpeg,image/webp" (change)="upload($event)"></label>
          @if(!auth.staff()){<p>{{major()}}</p><label>Phone<input [(ngModel)]="phone"></label>}
          <label>Display name<input #name [value]="u.displayName" /></label
          ><button [disabled]="busy()" (click)="rename(name.value)">
            Save profile
          </button>
        } @else {
          <label>Current password<input #old type="password" /></label
          ><label
            >New password<input
              #pw
              type="password"
              placeholder="10+ characters" /></label
          ><button [disabled]="busy()" (click)="change(old.value, pw.value)">
            Change password and sign out
          </button>
        }
      </article>
      @if (settings && auth.admin()) {
        <article class="stack narrow">
          <h2>Create login</h2>
          <p>
            Choose a record from the directory. Share its initial password
            privately.
          </p>
          <select [(ngModel)]="role" (change)="load()">
            <option>Instructor</option>
            <option>Student</option>
          </select>
          <select #person>
            @for (p of people(); track p.id) {
              <option [value]="p.id">{{ p.name }} · {{ p.email }}</option>
            }
          </select>
          <input
            #initial
            type="password"
            placeholder="Initial password · 10+ characters"
          />
          <button
            [disabled]="busy() || !people().length"
            (click)="add(+person.value, initial)"
          >
            Create login
          </button>
        </article>
      }
    }`,
})
export class Account extends Page {
  phone='';major=signal('');photo=signal('');
  async upload(e:Event){
    const f=(e.target as HTMLInputElement).files?.[0];if(!f)return;
    if(f.size>5000000||!['image/jpeg','image/png','image/webp'].includes(f.type)){this.error.set('Use a PNG, JPEG or WebP under 5 MB.');return}
    try{const img=await createImageBitmap(f);const c=document.createElement('canvas');c.width=c.height=220;const n=Math.min(img.width,img.height);c.getContext('2d')!.drawImage(img,(img.width-n)/2,(img.height-n)/2,n,n,0,0,220,220);img.close();this.photo.set(c.toDataURL('image/jpeg',.82));this.error.set('')}catch{this.error.set('Could not read image.')}
  }
  settings = inject(ActivatedRoute).snapshot.routeConfig?.path === "settings";
  h = inject(HttpClient);
  role = "Instructor";
  people = signal<any[]>([]);
  constructor() {
    super();
    if(!this.settings)this.run(this.h.get<any>(api+'me/profile'),x=>{this.phone=x.phone||'';this.major.set(x.major);this.photo.set(x.photo)})
    if (this.settings && this.auth.admin()) this.load();
  }
  load() {
    this.people.set([]);
    this.run(this.h.get<any[]>(api + this.role.toLowerCase() + "s"), (x) =>
      this.people.set(x),
    );
  }
  add(id: number, input: HTMLInputElement) {
    this.run(
      this.h.post(api + "me/accounts", {
        role: this.role,
        id,
        password: input.value,
      }),
      () => {
        input.value = "";
        notify("Login created");
      },
    );
  }
  rename(name: string) {
    this.run(
      this.h.put<{ displayName: string }>(api + "me/profile", { name,phone:this.phone,photo:this.photo() }),
      (x) => {
        this.auth.store({ ...this.auth.session()!, ...x });
        window.dispatchEvent(new Event("profile-update"));notify("Profile saved");
      },
    );
  }
  change(current: string, password: string) {
    this.run(this.h.put(api + "me/password", { current, password }), () =>
      this.auth.logout(),
    );
  }
}
