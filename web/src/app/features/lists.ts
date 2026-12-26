import { explain } from "../core/services";
import { notify } from "../shared/ui";
import { Component, inject, signal } from "@angular/core";
import { RouterLink, ActivatedRoute } from "@angular/router";
import { DatePipe } from "@angular/common";
import {
  StudentService,
  InstructorService,
  CourseService,
} from "../core/services";
import { Student, Instructor, Course } from "../core/models";
import { Page, State, StudentCard } from "../shared/ui";

@Component({
  imports: [RouterLink, DatePipe, State, StudentCard],
  template: ` <div class="heading">
      <h1>{{ kind }}</h1>
      @if (auth.admin()) {
        <a class="button" [routerLink]="['/', kind, 'new']"
          >+ Add {{ kind.slice(0, -1) }}</a
        >
      }
    </div>
    @if (kind === "students") {
      <form
        class="tools"
        (submit)="$event.preventDefault(); load(name.value, major.value)"
      >
        <label>Student name<input #name placeholder="Search by name" /></label>
        <label>Major<input #major placeholder="All majors" /></label>
        <button [disabled]="busy()">Search</button
        ><button
          type="button"
          class="quiet"
          [disabled]="busy()"
          (click)="name.value = ''; major.value = ''; load()"
        >
          Reset
        </button>
      </form>
    }
    @if (kind !== "students") {
      <div class="tools">
        <label
          >Search<input
            #q
            (input)="term.set(q.value)"
            [placeholder]="
              kind === 'courses' ? 'Title or instructor' : 'Name or specialty'
            "
        /></label>
        @if (kind === "courses") {
          <label
            >Instructor<select #teacher (change)="instructor.set(teacher.value)"><option value="">All instructors</option>@for(v of values('instructorName');track v){<option>{{v}}</option>}</select></label>
<label>Specialization<select #special (change)="specialty.set(special.value)"><option value="">All specialties</option>@for(v of values('specialization');track v){<option>{{v}}</option>}</select></label>
<label>Availability<select #f (change)="status.set(f.value)">
              <option>All</option>
              <option>Open</option>
              <option>Full</option>
            </select></label
          >
        }
      </div>
    }
    <app-state
      [busy]="busy()"
      [error]="error()"
      [empty]="filtered().length ? '' : 'No ' + kind + ' found.'"
    />
    <div class="grid">
      @for (row of filtered(); track row.id) {
        <article>
          @if (isStudent(row)) {
            <student-card [student]="row" />
          } @else if (isCourse(row)) {
            <div class="cover" [attr.data-tone]="row.id % 4">
              <svg viewBox="0 0 320 94" preserveAspectRatio="none">
                @for (n of lines; track n) {
                  <path
                    [attr.d]="
                      'M-30 ' +
                      (n * 5 - 12) +
                      ' Q100 ' +
                      (170 - n * 6) +
                      ' 175 ' +
                      (n * 7 - 10) +
                      ' T380 ' +
                      (n * 3 + 20)
                    "
                  />
                }
              </svg>
              <b>{{ row.title.split(" ")[0].slice(0, 2).toUpperCase() }}</b>
            </div>
            <span class="tag">{{
              row.capacity === row.registeredStudentCount
                ? "Full"
                : row.capacity -
                  row.registeredStudentCount +
                  (row.capacity - row.registeredStudentCount === 1
                    ? " seat open"
                    : " seats open")
            }}</span>
            <h2>{{ row.title }}</h2><strong>{{row.startDate|date:'EEEE'}} · {{row.hour}}:00 – {{row.hour+1}}:00</strong><em>Weekly · Amman time</em>
            <progress
              [max]="row.capacity"
              [value]="row.registeredStudentCount"
            ></progress>
            <p>
              {{ row.instructorName || "Not Assigned" }}<br />{{
                row.startDate | date
              }}
              – {{ row.endDate | date }}
            </p>
          } @else {
            <span class="tag">{{ row.specialization }}</span>
            <h2>{{ row.name }}</h2>
            <p>{{ row.email }}</p>
          }
          <div class="actions">
            @if (kind !== "instructors") {
              <a [routerLink]="['/', kind, row.id]">Details →</a>
            }
            @if (auth.admin()) {
              <a [routerLink]="['/', kind, row.id, 'edit']">Edit</a>
              <button
                class="danger"
                [disabled]="busy()"
                (click)="ask(row, modal)"
              >
                {{ kind === "students" ? "Archive" : "Delete" }}
              </button>
            }
          </div>
        </article>
      }
    </div>
    <dialog
      #modal
      aria-labelledby="decision"
      aria-describedby="explanation"
      (cancel)="onCancel($event)"
      (close)="pending.set(null)"
    >
      @if (pending(); as item) {
        <span class="tag">{{
          kind === "students" ? "Student archive" : "Confirm deletion"
        }}</span>
        <h2 id="decision">
          {{ kind === "students" ? "Archive" : "Delete" }} {{ label(item) }}?
        </h2>
        <p id="explanation">
          {{
            kind === "students"
              ? "This student will leave the directory and enrollment list. Their course history will be kept."
              : "This record will be permanently deleted."
          }}
        </p>
        @if (problem()) {
          <p role="alert">{{ problem() }}</p>
        }
        <div class="decisions">
          <button
            class="quiet dismiss"
            [disabled]="busy()"
            (click)="dismiss(modal)"
          >
            Cancel
          </button>
          @if (problem() && kind === "students") {
            <a class="button" [routerLink]="['/students', item.id]"
              >View courses</a
            >
          } @else {
            <button
              class="confirm-action"
              [disabled]="busy()"
              (click)="remove(item, modal)"
            >
              {{
                busy()
                  ? "Saving…"
                  : kind === "students"
                    ? "Archive student"
                    : "Delete"
              }}
            </button>
          }
        </div>
      }
    </dialog>`,
})
export class ListPage extends Page {
  kind: string = inject(ActivatedRoute).snapshot.data["kind"];
  students = inject(StudentService);
  courses = inject(CourseService);
  instructors = inject(InstructorService);
  rows = signal<(Student | Course | Instructor)[]>([]);
  lines = Array.from({ length: 23 }, (_, i) => i);
  term = signal("");
  status = signal("All");
  instructor=signal('');specialty=signal('');
  values(key:'specialization'|'instructorName'){return [...new Set((this.rows() as Course[]).map(x=>x[key]).filter(Boolean))]}
  filtered() {
    return this.rows().filter((x) => {
      if (this.isStudent(x)) return true;
      if(this.isCourse(x)&&((this.instructor()&&x.instructorName!==this.instructor())||(this.specialty()&&x.specialization!==this.specialty())))return false;
      if (
        this.isCourse(x) &&
        this.status() !== "All" &&
        (this.status() === "Full") !== (x.capacity === x.registeredStudentCount)
      )
        return false;
      return (
        this.isCourse(x)
          ? x.title + " " + x.instructorName
          : x.name + " " + x.specialization
      )
        .toLowerCase()
        .includes(this.term().toLowerCase().trim());
    });
  }
  filters = { name: "", major: "" };
  isStudent(x: Student | Course | Instructor): x is Student {
    return "major" in x;
  }
  isCourse(x: Student | Course | Instructor): x is Course {
    return "title" in x;
  }
  constructor() {
    super();
    this.load();
  }
  load(name = "", major = "") {
    this.filters = { name, major };
    const query =
      this.kind === "students"
        ? this.students.list(this.filters)
        : this.kind === "courses"
          ? this.courses.list()
          : this.instructors.list();
    this.run<(Student | Course | Instructor)[]>(query, (rows) =>
      this.rows.set(rows),
    );
  }
  pending = signal<Student | Course | Instructor | null>(null);
  problem = signal("");
  label(row: Student | Course | Instructor) {
    return "title" in row ? row.title : row.name;
  }
  ask(row: Student | Course | Instructor, modal: HTMLDialogElement) {
    this.problem.set("");
    this.pending.set(row);
    modal.showModal();
    requestAnimationFrame(() =>
      modal.querySelector<HTMLButtonElement>(".dismiss")?.focus(),
    );
  }
  onCancel(event: Event) {
    if (this.busy()) event.preventDefault();
  }
  dismiss(modal: HTMLDialogElement) {
    modal.close();
    this.pending.set(null);
  }
  remove(row: Student | Course | Instructor, modal: HTMLDialogElement) {
    if (this.busy()) return;
    const service =
      this.kind === "students"
        ? this.students
        : this.kind === "courses"
          ? this.courses
          : this.instructors;
    this.busy.set(true);
    service.remove(row.id).subscribe({
      next: () => {
        this.busy.set(false);
        this.rows.update((items) => items.filter((x) => x.id !== row.id));
        this.dismiss(modal);
        notify(
          this.label(row) +
            (this.kind === "students" ? " archived" : " deleted"),
        );
      },
      error: (e) => {
        this.busy.set(false);
        this.problem.set(explain(e));
      },
    });
  }
}
