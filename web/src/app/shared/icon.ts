import { Component, input } from "@angular/core";
const paths: Record<string, string> = {
  Overview: "M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z",
  Students:
    "M2 21v-2q0-5 6-5t6 5v2 M8 3a4 4 0 1 0 .01 0 M16 4q6 3 0 7 M17 15q5 0 5 6",
  Instructors: "M1 9l11-6 11 6-11 5z M5 11v6q7 5 14 0v-6 M22 10v7",
  Courses: "M12 6q-4-3-10-2v15q6-1 10 2 4-3 10-2V4q-6-1-10 2v15",
  Enrollments: "M8 4H4v18h16V4h-4 M8 2h8v5H8z M8 14l3 3 5-6",
  Profile: "M12 3a4 4 0 1 0 .01 0 M4 21q0-7 8-7t8 7z",
  bell: "M4 18h16l-2-4v-4a6 6 0 0 0-12 0v4z M10 21h4",
  moon: "M20 15A9 9 0 0 1 9 3a9 9 0 1 0 11 12Z",
  sun: "M12 7a5 5 0 1 0 .01 0 M12 1v2m0 18v2M1 12h2m18 0h2M4 4l2 2m12 12 2 2M4 20l2-2M18 6l2-2",
  search: "M10 3a7 7 0 1 0 .01 0 M15 15l6 6",
  plus: "M5 12h14M12 5v14",
  arrow: "M4 12h16m-6-6 6 6-6 6",
  logout: "M10 3H3v18h7M9 12h13m-6-6 6 6-6 6",
  code: "M7 6l-6 6 6 6m10-12 6 6-6 6M14 3l-4 18",
  layers: "M12 2 1 8l11 5 11-5z M2 13l10 5 10-5M2 17l10 5 10-5",
  bars: "M4 20v-7h3v7zM11 20V3h3v17zM18 20V9h3v11z",
  calendar: "M3 5h18v16H3zM3 10h18M7 2v5m10-5v5",
  menu: "M3 5h18M3 12h18M3 19h18",
  close: "M5 5l14 14M19 5 5 19",
};
@Component({
  selector: "ico",
  template:
    '<svg viewBox="0 0 24 24" aria-hidden="true"><path [attr.d]="icons[name()]"/></svg>',
})
export class Icon {
  icons = paths;
  name = input.required<string>();
}
