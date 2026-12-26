# Trainova V5

## Weekly timetable

The admin picks a one-hour slot from 07:00 through 20:00 (start time in Amman) when adding or editing a course. The start date sets its recurring weekday. Course cards and details display the meeting time. Instructors can update their own meeting hour. A server-side check compares recurring dates from today through the earlier course end date, inclusive. It blocks collisions for students and instructors, including manual enrollments and schedule changes. Adjacent hours and non-overlapping weeks are permitted. There is no registration window.

V5 reuses the V4 database schema and local login list. Existing registrations are preserved, including any pre-existing conflicts. New registration and schedule changes are checked at write time. Use only one application version at a time.

A local training center portfolio application built with Angular 22, ASP.NET Core 10, EF Core and PostgreSQL. The sample data is fictional. No payments or prices.

![Admin overview](screens/admin.png)

## Windows setup

Extract into a new folder. Start PostgreSQL on localhost port 5432 with the postgres user. Install the .NET 10 SDK, Node.js and npm. Close previous instances on ports 5082 and 4282. Run Start.cmd, enter the postgres password at the hidden prompt and leave the service windows open. The first build needs internet. The first launch provisions TrainovaPortfolioV4, hashes 105 sample passwords and opens the local account list in Notepad. Previous databases stay untouched.

The UI runs on http://localhost:4282 and the API on http://localhost:5082. The account list is at %LOCALAPPDATA%\Trainova\Demo-Accounts-V4.txt. Initial demo credentials are listed in START-HERE.txt. All 96 sample students and 8 instructors have their own login. Matching names use a .student suffix for the student address. The addresses are local identifiers only. No messages are sent to the domain. Newly registered accounts require at least 10 password characters.

## Walkthrough

1. As Ahmad Nasser, open Explore courses, find Product Design and enroll from Details. Check My courses and Schedule.
2. As Leen Haddad, open My students to find Ahmad. Select Attendance and today's Product Design session on the first launch day. Set Present, Late or Absent and save. Course details also allow changing the description and weekly start hour.
3. As Ahmad, open My attendance and choose Product Design. As admin, open Attendance and choose the same course and date. Refresh any already-open tab after changes. Use separate browser profiles when demonstrating simultaneous logins.

![Student courses](screens/student.png)
![Weekly schedule](screens/schedule.png)
![Class register](screens/instructor.png)
![Attendance history](screens/attendance.png)

## Rules and scope

Sessions recur weekly from the course start date through the end date and last one hour in Amman time. Progress is the share of scheduled sessions whose end time has passed. Attendance is calculated from saved records for current enrollments. Late counts as attended. Unmarked dates are excluded. The register supports partial saves and corrections for scheduled dates through today, from the student's enrollment date onward. Canceled enrollments retain their database history but leave the active reports. Course dates are locked once marks exist. Weekly time edits affect the recurring schedule.

The bell refreshes every ten seconds and on opening. Student reminders for sessions within 24 hours and completion updates are generated when checking notifications. These are in-app messages. A local recovery code is written to %LOCALAPPDATA%\Trainova\Outbox for 15 minutes. Remember me persists a session until its 60-minute expiry. Restarting the API invalidates tokens with its default ephemeral key.

## Verification

Verify.cmd rebuilds the app and runs API checks on a separate database, TrainovaVerificationV4, port 5094. See QA/Results.md for details. Use a disposable database for tests.

## Deployment boundary

This build is exclusively for a local demo. It includes predictable passwords by request. Keep services on loopback. Never expose these demo accounts or local recovery to real users. Before hosting, disable demo initialization, remove all demo accounts, configure HTTPS, managed secrets, a proper email provider, rate limits and database migrations. Do not commit account exports or recovery codes.
![Schedule conflict](screens/conflict.png)
