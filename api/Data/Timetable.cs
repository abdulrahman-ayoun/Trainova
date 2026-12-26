using Microsoft.EntityFrameworkCore;
using TrainingCenter.Api.Models;
namespace TrainingCenter.Api.Data;

public static class Timetable
{
    // Concurrent enrollments still use student and course row locks.
    // Schedule writes wait for enrollments and each other until commit.
    public static Task LockSchedule(this TrainingCenterDbContext db, bool editing = true) =>
        editing ? db.Database.ExecuteSqlRawAsync("SELECT pg_advisory_xact_lock(725019)")
                : db.Database.ExecuteSqlRawAsync("SELECT pg_advisory_xact_lock_shared(725019)");

    public static async Task<string?> Clash(this TrainingCenterDbContext db, Course slot, int? joining = null)
    {
        var today = DateOnly.FromDateTime(DateTime.UtcNow.AddHours(3));
        if (slot.EndDate < today) return null;
        var active = db.Enrollments.Where(e => e.Status == EnrollmentStatus.Active);
        var students = active.Where(e => e.CourseId == slot.Id).Select(e => e.StudentId);
        var related = joining.HasValue
            ? active.Where(e => e.StudentId == joining)
            : active.Where(e => students.Contains(e.StudentId));
        var candidates = await db.Courses.AsNoTracking()
            .Where(c => c.Id != slot.Id && c.Hour == slot.Hour &&
                c.EndDate >= today && c.StartDate <= slot.EndDate && c.EndDate >= slot.StartDate &&
                ((joining == null && slot.InstructorId != null && c.InstructorId == slot.InstructorId)
                 || related.Any(e => e.CourseId == c.Id)))
            .ToListAsync();
        foreach (var c in candidates)
        {
            if (c.StartDate.DayOfWeek != slot.StartDate.DayOfWeek) continue;
            var start = Math.Max(today.DayNumber, Math.Max(slot.StartDate.DayNumber,c.StartDate.DayNumber));
            var first = start + (7 - (start-slot.StartDate.DayNumber)%7)%7;
            if (first > Math.Min(slot.EndDate.DayNumber,c.EndDate.DayNumber)) continue;
            var who = joining.HasValue ? $"You already have {c.Title}" :
                slot.InstructorId.HasValue && c.InstructorId == slot.InstructorId ?
                "The instructor already has a class" : "An enrolled student already has a class";
            return $"Schedule conflict. {who} on {slot.StartDate.DayOfWeek} at {slot.Hour:00}:00 (Amman).";
        }
        return null;
    }
}
