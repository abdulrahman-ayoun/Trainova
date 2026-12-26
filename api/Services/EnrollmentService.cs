using Microsoft.EntityFrameworkCore;
using TrainingCenter.Api.Data;
using TrainingCenter.Api.Models;
using TrainingCenter.Api.DTOs.Enrollments;

namespace TrainingCenter.Api.Services;

public class EnrollmentService(TrainingCenterDbContext db)
{
    public async Task<(EnrollmentResponseDto? Data, int Code, string Message)> Create(CreateEnrollmentDto input)
    {
        await using var tx = await db.Database.BeginTransactionAsync();
        await db.LockSchedule(false);
        // Serialize seat checks for the same course.
        var course = await db.Courses.FromSqlInterpolated(
            $"SELECT * FROM \"Courses\" WHERE \"Id\" = {input.CourseId} FOR UPDATE").SingleOrDefaultAsync();
        if(course!=null && course.EndDate<DateOnly.FromDateTime(DateTime.UtcNow.AddHours(3)))return (null,409,"Course completed.");
        if (course == null) return (null, 404, "Course not found.");
        // Archive and enrollment both lock the same student before checking status.
        var student = await db.Students.FromSqlInterpolated(
            $"SELECT * FROM \"Students\" WHERE \"Id\" = {input.StudentId} FOR UPDATE").SingleOrDefaultAsync();
        if (student == null)
            return (null, 404, "Student not found.");
        var active = db.Enrollments.Where(e => e.CourseId == input.CourseId && e.Status == EnrollmentStatus.Active);
        if (await active.AnyAsync(e => e.StudentId == input.StudentId))
            return (null, 409, "Student already enrolled.");
        if (await active.CountAsync() >= course.Capacity)
            return (null, 409, "Course is full.");

        if(await db.Clash(course,input.StudentId) is string conflict)return (null,409,conflict);
        var e = new Enrollment {
            CourseId = input.CourseId, StudentId = input.StudentId,
            Status = EnrollmentStatus.Active, EnrollmentDate = DateTime.UtcNow
        };
        db.Enrollments.Add(e);
        await db.Alert(student.Name+" enrolled · "+course.Title,student.Id,course.InstructorId);
        if(await active.CountAsync()+1==course.Capacity)await db.Alert("Course full · "+course.Title,null,course.InstructorId);
        await db.SaveChangesAsync();
        await tx.CommitAsync();
        return (new(e.Id, e.StudentId, e.CourseId, e.EnrollmentDate, e.Status.ToString()), 201, "");
    }

    public async Task<bool> Cancel(int id)
    {
        await using var tx=await db.Database.BeginTransactionAsync();
        var changed = await db.Enrollments
            .Where(e => e.Id == id && e.Status == EnrollmentStatus.Active)
            .ExecuteUpdateAsync(update => update.SetProperty(e => e.Status, EnrollmentStatus.Cancelled));
        if(changed!=1)return false;
        var e=await db.Enrollments.SingleAsync(x=>x.Id==id);
        var c=await db.Courses.SingleAsync(x=>x.Id==e.CourseId);
        var s=await db.Students.SingleAsync(x=>x.Id==e.StudentId);
        await db.Alert(s.Name+" cancelled · "+c.Title,s.Id,c.InstructorId);
        await db.SaveChangesAsync();
        await tx.CommitAsync();
        return true;
    }
}
