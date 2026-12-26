import { Component, inject, signal, computed } from "@angular/core";
import { HttpClient } from "@angular/common/http";
import { RouterLink } from "@angular/router";
import { DatePipe } from "@angular/common";
import { forkJoin } from "rxjs";
import { Course } from "../core/models";
import { api, CourseService, InstructorService } from "../core/services";
import { Page, State } from "../shared/ui";
import { Icon } from "../shared/icon";

@Component({
  imports: [State, Icon, RouterLink, DatePipe],
  template: ` <div class="heading">
      <div>
        <h1>Overview</h1>
        <p>Academy activity and course capacity at a glance.</p>
      </div>
      @if (auth.staff()) {
        <a class="button" routerLink="/enrollments/new"
          ><ico name="plus" />New enrollment</a
        >
      } @else {
        <a class="button" routerLink="/courses"
          >Explore courses <ico name="arrow"
        /></a>
      }
    </div>
    <app-state [busy]="busy()" [error]="error()" />
    @if (!busy() && !error()) {
      <section class="metrics">
        @for (m of stats(); track m.name; let i = $index) {
          <div class="tile">
            <span class="glyph" [attr.data-tone]="i"
              ><ico [name]="m.name"
            /></span>
            <div>
              <span>{{ m.label }}</span><strong>{{ m.value }}</strong>
            </div>
          </div>
        }
      </section>
      <section class="charts">
        <article>
          <div class="between">
            <h2>Enrollment activity</h2>
            <select
              aria-label="Chart range"
              #range
              (change)="period.set(+range.value); selected.set(-1)"
            >
              <option value="8">Last 8 weeks</option>
              <option value="4">Last 4 weeks</option>
            </select>
          </div>
          <p class="summary">
            <b>{{ selected() < 0 ? sum() : values()[selected()] }}</b>
            {{
              selected() < 0
                ? "new enrollments"
                : "in week ending " + (date(selected()) | date: "MMM d" : "UTC")
            }}
          </p>
          <div class="plot">
            @for (k of [4, 3, 2, 1, 0]; track k) {
              <div class="guide" [style.bottom.%]="k * 25">
                <em>{{ k * step() }}</em>
              </div>
            }
            @for (y of values(); track $index; let j = $index) {
              <button
                class="bar"
                [attr.aria-label]="(date(j) | date: 'MMM d' : 'UTC') + ': ' + y"
                (mouseenter)="selected.set(j)"
                (mouseleave)="selected.set(-1)"
                (focus)="selected.set(j)"
                (blur)="selected.set(-1)"
                (click)="selected.set(j)"
              >
                <i
                  [class.lit]="
                    selected() === j ||
                    (selected() < 0 && j === values().length - 1)
                  "
                  [style.height.%]="(y / step()) * 25"
                >
                  @if (selected() === j) {
                    <b>{{ y }}</b>
                  }
                </i>
                <em>{{ date(j) | date: "MMM d" : "UTC" }}</em>
              </button>
            }
          </div>
        </article>
        <article class="capacity">
          <h2>Seat utilization</h2>
          <div class="ring" [style.background]="ring()">
            <div>
              <strong>{{ ratio() }}%</strong><em>Occupied</em>
            </div>
          </div>
          <div class="legend">
            <span
              ><i></i>Filled <b>{{ filled() }}</b></span
            ><span
              ><i></i>Open <b>{{ total() - filled() }}</b></span
            >
          </div>
        </article>
      </section>
      <article class="roster">
        <div class="between">
          <h2>Course capacity</h2>
          <a routerLink="/courses">View all <ico name="arrow" /></a>
        </div>
        @for (c of top(); track c.id; let j = $index) {
          <a class="crow" [routerLink]="['/courses', c.id]"
            ><span class="glyph" [attr.data-tone]="j"
              ><ico [name]="['layers', 'code', 'bars', 'Courses'][j]"
            /></span>
            <strong
              >{{ c.title
              }}<em>{{ c.instructorName || "Not assigned" }}</em></strong
            >
            <div class="meter">
              <progress
                [value]="c.registeredStudentCount"
                [max]="c.capacity"
              ></progress
              >{{ c.registeredStudentCount }} / {{ c.capacity }}
            </div>
            <span
              class="tag"
              [class.full]="c.capacity === c.registeredStudentCount"
              >{{
                c.capacity === c.registeredStudentCount
                  ? "Full"
                  : c.capacity - c.registeredStudentCount + " open"
              }}</span><ico name="arrow"
          /></a>
        } @empty {
          <p>No courses yet.</p>
        }
      </article>
    }`,
})
export class Home extends Page {
  courses = signal<Course[]>([]);
  students = signal(0);
  teachers = signal(0);
  weeks = signal<number[]>([]);
  period = signal(8);
  selected = signal(-1);
  values = computed(() => this.weeks().slice(-this.period()));
  step = computed(() => Math.max(1, Math.ceil(Math.max(...this.values()) / 4)));
  date(j: number) {
    return Date.now() - (this.period() - j - 1) * 7 * 86400000;
  }
  sum = computed(() => this.values().reduce((a, b) => a + b, 0));
  total = computed(() => this.courses().reduce((v, c) => v + c.capacity, 0));
  filled = computed(() =>
    this.courses().reduce((v, c) => v + c.registeredStudentCount, 0),
  );
  top = computed(() =>
    [...this.courses()]
      .sort((a, b) => b.registeredStudentCount - a.registeredStudentCount)
      .slice(0, 4),
  );
  ratio = computed(() =>
    Math.round((100 * this.filled()) / (this.total() || 1)),
  );
  ring = computed(
    () => "conic-gradient(var(--purple) " + this.ratio() + "%,var(--mint) 0)",
  );
  stats = computed(() => [
    { name: "Students", label: "Total students", value: this.students() },
    { name: "Courses", label: "Courses", value: this.courses().length },
    { name: "Instructors", label: "Instructors", value: this.teachers() },
    { name: "Enrollments", label: "Active enrollments", value: this.filled() },
  ]);
  constructor() {
    super();
    this.run(
      forkJoin([
        inject(CourseService).list(),
        inject(InstructorService).list(),
        inject(HttpClient).get<{ weeks: number[]; students: number }>(
          api + "overview",
        ),
      ]),
      ([courses, teachers, o]) => {
        this.courses.set(courses);
        this.teachers.set(teachers.length);
        this.students.set(o.students);
        this.weeks.set(o.weeks);
      },
    );
  }
}
