import { notify } from "../shared/ui";
import { Component, inject, signal } from "@angular/core";
import { ActivatedRoute, RouterLink } from "@angular/router";
import {
  ReactiveFormsModule,
  FormControl,
  FormGroup,
  Validators as V,
} from "@angular/forms";
import {
  StudentService,
  InstructorService,
  CourseService,
} from "../core/services";
import { Instructor, Student, Course } from "../core/models";
import { Page, State } from "../shared/ui";
import { forkJoin, of } from "rxjs";

@Component({
  imports: [ReactiveFormsModule, State, RouterLink],
  template: ` <a [routerLink]="['/', kind]">← Back to {{ kind }}</a>
    <h1>{{ id ? "Edit" : "New" }} {{ kind.slice(0, -1) }}</h1>
    <app-state [busy]="busy()" [error]="error()" />
    @if (ready()) {
      <form class="panel" [formGroup]="form" (ngSubmit)="save()">
        @for (field of fields; track field) {
          <label
            >{{ labels[field] || field }}
            @if(field==="hour"){
              <select formControlName="hour">
                @for(h of hours;track h){<option [ngValue]="h">{{h}}:00 – {{h+1}}:00</option>}
              </select>
              <em>Weekly on the weekday of the start date.</em>
            } @else if (field === "instructorId") {
              <select formControlName="instructorId">
                <option [ngValue]="null">Not Assigned</option>
                @for (i of options(); track i.id) {
                  <option [ngValue]="i.id">{{ i.name }}</option>
                }
              </select>
            } @else {
              <input [type]="type(field)" [formControlName]="field" />
            }
            @if (form.controls[field].touched && form.controls[field].invalid) {
              <small>{{ hints[field] || "This field is required." }}</small>
            }
          </label>
        }
        @if (badDates()) {
          <small>End date must be after start date.</small>
        }
        <button [disabled]="busy()">Save</button>
      </form>
    }`,
})
export class EditPage extends Page {
  route = inject(ActivatedRoute).snapshot;
  kind: string = this.route.data["kind"];
  id = Number(this.route.params["id"] ?? 0);
  teachers = inject(InstructorService);
  students = inject(StudentService);
  courses = inject(CourseService);
  service =
    this.kind === "students"
      ? this.students
      : this.kind === "courses"
        ? this.courses
        : this.teachers;
  ready = signal(false);
  options = signal<Instructor[]>([]);
  hours=Array.from({length:14},(_,i)=>i+7);
  labels: Record<string, string> = {
    hour:"Lecture time · Amman",
    startDate: "Start date",
    endDate: "End date",
    instructorId: "Instructor (optional)",
  };
  hints: Record<string, string> = {
    age: "Enter an age from 16 to 100.",
    email: "Enter a valid email.",
    capacity: "Enter a positive number of seats.",
  };
  fields =
    this.kind === "courses"
      ? [
          "title",
          "description",
          "capacity",
          "startDate",
          "endDate",
          "hour",
          "instructorId",
        ]
      : this.kind === "students"
        ? ["name", "email", "age", "major", "phone"]
        : ["name", "email", "specialization"];
  form = new FormGroup<Record<string, FormControl<string | number | null>>>({});
  type(f: string) {
    return f.endsWith("Date")
      ? "date"
      : f === "age" || f === "capacity"
        ? "number"
        : f === "email"
          ? "email"
          : "text";
  }
  constructor() {
    super();
    if (
      this.route.params["id"] != null &&
      (!Number.isSafeInteger(this.id) || this.id < 1)
    ) {
      this.error.set("Record not found.");
      return;
    }
    for (const f of this.fields) {
      const rules =
        f === "instructorId" ? [] : [V.required, V.pattern(/.*\S.*/)];
      if (f === "age") rules.push(V.min(16), V.max(100), V.pattern(/^\d+$/));
      if (f === "capacity") rules.push(V.min(1), V.pattern(/^\d+$/));
      if (f === "email") rules.push(V.email);
      this.form.addControl(
        f,
        new FormControl<string | number | null>(f==="hour"?10:null, rules),
      );
    }
    const record = this.id ? this.service.get(this.id) : of(null);
    this.run(
      forkJoin({
        record,
        options:
          this.kind === "courses"
            ? this.teachers.list()
            : of([] as Instructor[]),
      }),
      (data) => {
        this.options.set(data.options);
        const item: Student | Course | Instructor | null = data.record;
        if (item) this.form.patchValue({ ...item });
        this.ready.set(true);
      },
    );
  }
  badDates() {
    const v = this.form.value;
    return v["startDate"] && v["endDate"] && v["startDate"] >= v["endDate"];
  }
  save() {
    this.form.markAllAsTouched();
    if (this.form.invalid || this.badDates() || this.busy()) return;
    const values = this.form.getRawValue();
    for (const k of this.fields) {
      if (typeof values[k] === "string") values[k] = String(values[k]).trim();
      if (k === "age" || k === "capacity") values[k] = Number(values[k]);
    }
    this.run(this.service.save(this.id, values), () => {
      notify(this.id ? "Changes saved" : "Record created");
      this.router.navigate(["/", this.kind]);
    });
  }
}
