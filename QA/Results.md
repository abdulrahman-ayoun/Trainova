# Trainova V5 verification

The final clean run used Linux, .NET SDK 10.0.100, PostgreSQL 19, Angular 22 and headless Chromium. The compiled client used the live local API and database. No mock HTTP layer was involved.

- Backend build completed with zero errors and zero warnings.
- Angular production build completed.
- 106 API checks passed on a newly created verification database.
- Browser scenarios passed with no uncaught page errors.

## Captured run
- PASS 106 API checks
- PASS student
- PASS instructor
- PASS attendance reflected in student history
- PASS admin report
- PASS admin time selection and student conflict warning (expected HTTP 409)
- PASS admin and mobile
- PASS mobile registration and profile

## Coverage
 
Scheduling checks include duplicate weekdays with intersecting weeks, adjacent hours, different weekdays, disjoint date ranges, rejected administrator enrollments, instructor assignments, failed time changes with rollback, seat counts after rejection, simultaneous conflicting requests and enrollment after cancellation.

Sign-in and role boundaries, self-enrollment, duplicate requests, concurrent requests for the final seat, cancellation, student archive after course cancellation, instructor assignment and access isolation, notifications, profile updates, password recovery and expired sessions after a reset. Attendance tests covered invalid values and dates, cross-course restrictions, updating an existing entry and student isolation.

The browser enrolled Ahmad Nasser in Product Design, signed in as Leen Haddad, edited the description, searched the roster and marked Ahmad present. Student history and the administrator register showed that entry. The run also covered calendar navigation, admin keyboard search, theme persistence, mobile-width registration, profile editing and selecting a photo.

## Reproduction and limits

Verify.cmd rebuilds both projects and runs QA/api.mjs on the separate TrainovaVerificationV4 database. Repeat runs can skip the one-time archive test. To reproduce the browser scenarios on Linux, start fresh local servers on 5082 and 4282, install QA dependencies with npm install --prefix QA and run node QA/browser.mjs from the project root. Use a disposable database because these scenarios modify data and overwrite screenshots. Run on the initial seed date for the scheduled session.

The Windows launchers were reviewed but not executed. Mobile coverage is a Chromium viewport at 390 pixels. This is local functional testing, not certification for public deployment.
