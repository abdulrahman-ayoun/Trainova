using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using TrainingCenter.Api.Data;
using TrainingCenter.Api.DTOs.Courses;
using TrainingCenter.Api.Models;

namespace TrainingCenter.Api.Controllers;

[Microsoft.AspNetCore.Authorization.Authorize]
[ApiController]
[Route("api/courses")]
public class CoursesController(TrainingCenterDbContext db) : ControllerBase
{
    [HttpGet]
    public async Task<List<CourseResponseDto>> GetAll()
    {
        var query = db.Courses.AsNoTracking();
        if(User.IsInRole("Instructor")){
            int person=int.Parse(User.FindFirst("person")!.Value);
            query=query.Where(c=>c.InstructorId==person);
        }
        return await query.OrderBy(x => x.Title)
            .Select(x => new CourseResponseDto(x.Id, x.Title, x.Description, x.Capacity, x.StartDate, x.EndDate, x.InstructorId,
                db.Instructors.Where(i => i.Id == x.InstructorId).Select(i => i.Name).FirstOrDefault(),
                db.Enrollments.Count(e => e.CourseId == x.Id && e.Status == EnrollmentStatus.Active),db.Instructors.Where(i=>i.Id==x.InstructorId).Select(i=>i.Specialization).FirstOrDefault(),x.Hour))
            .ToListAsync();
    }

    [HttpGet("{id:int}")]
    public async Task<IActionResult> GetById(int id)
    {
        var x = await db.Courses.FindAsync(id);
        if (x == null) return NotFound();
        if(User.IsInRole("Instructor") && x.InstructorId!=int.Parse(User.FindFirst("person")!.Value))return Forbid();
        var instructor = x.InstructorId is int teacher ? await db.Instructors.FindAsync(teacher) : null;
        int count = await db.Enrollments.CountAsync(e => e.CourseId == id && e.Status == EnrollmentStatus.Active);
        return Ok(new CourseDetailsDto(x.Id, x.Title, x.Description, x.Capacity, x.StartDate, x.EndDate, x.InstructorId,
            instructor?.Name, instructor?.Email, instructor?.Specialization, count,x.Hour));
    }

    private static void Apply(Course x, CreateCourseDto dto)
    {
        x.Hour=dto.Hour;
        x.Title = dto.Title.Trim();
        x.Description = dto.Description.Trim();
        x.Capacity = dto.Capacity;
        x.StartDate = dto.StartDate.GetValueOrDefault();
        x.EndDate = dto.EndDate.GetValueOrDefault();
        x.InstructorId = dto.InstructorId;
    }

    [Microsoft.AspNetCore.Authorization.Authorize(Roles = "Admin")]
    [HttpPost]
    public async Task<IActionResult> Create(CreateCourseDto dto)
    {
        if (dto.EndDate <= dto.StartDate)
            return BadRequest(new { message = "End date must be after start date." });
        if (dto.InstructorId is int teacher && !await db.Instructors.AnyAsync(i => i.Id == teacher))
            return BadRequest(new { message = "Instructor does not exist." });
        await using var tx = await db.Database.BeginTransactionAsync();
        await db.LockSchedule();
        var x = new Course();
        var previousHour=x.Hour;
        Apply(x, dto);
        if(await db.Clash(x) is string message)return Conflict(new{message});
        if(x.Id!=0&&previousHour!=x.Hour)await db.ScheduleAlert(x.Id,$"Weekly time changed · {x.Title} · {x.Hour:00}:00");
        db.Courses.Add(x);
        if(x.InstructorId!=null)await db.Alert("Assigned · "+x.Title,null,x.InstructorId);
        await db.SaveChangesAsync();
        await tx.CommitAsync();
        return CreatedAtAction(nameof(GetById), new { id = x.Id }, new { x.Id });
    }

    [Microsoft.AspNetCore.Authorization.Authorize(Roles = "Admin")]
    [HttpPut("{id:int}")]
    public async Task<IActionResult> Update(int id, UpdateCourseDto dto)
    {
        await using var tx = await db.Database.BeginTransactionAsync();
        await db.LockSchedule();
        var x = await db.Courses.FromSqlInterpolated(
            $"SELECT * FROM \"Courses\" WHERE \"Id\" = {id} FOR UPDATE").SingleOrDefaultAsync();
        if (x == null) return NotFound();
        if (dto.EndDate <= dto.StartDate)
            return BadRequest(new { message = "End date must be after start date." });
        if (dto.InstructorId is int teacher && !await db.Instructors.AnyAsync(i => i.Id == teacher))
            return BadRequest(new { message = "Instructor does not exist." });
        if (dto.Capacity < await db.Enrollments.CountAsync(e => e.CourseId == id && e.Status == EnrollmentStatus.Active))
            return Conflict(new { message = "Capacity is below active enrollment." });
        if(x.InstructorId!=dto.InstructorId&&dto.InstructorId!=null)await db.Alert("Assigned · "+dto.Title,null,dto.InstructorId);
        if(x.StartDate!=dto.StartDate||x.EndDate!=dto.EndDate){
            if(await db.Marks.AnyAsync(m=>db.Enrollments.Any(e=>e.Id==m.EnrollmentId&&e.CourseId==id)))return Conflict(new{message="Dates are locked after attendance is recorded."});
            await db.ScheduleAlert(id,"Course dates changed · "+dto.Title);
        }
        var previousHour=x.Hour;
        Apply(x, dto);
        if(await db.Clash(x) is string message)return Conflict(new{message});
        if(x.Id!=0&&previousHour!=x.Hour)await db.ScheduleAlert(x.Id,$"Weekly time changed · {x.Title} · {x.Hour:00}:00");
        await db.SaveChangesAsync();
        await tx.CommitAsync();
        return NoContent();
    }

    [Microsoft.AspNetCore.Authorization.Authorize(Roles = "Admin")]
    [HttpPut("{id:int}/instructor")]
    public async Task<IActionResult> AssignInstructor(int id, AssignInstructorDto dto)
    {
        await using var tx = await db.Database.BeginTransactionAsync();
        await db.LockSchedule();
        var course = await db.Courses.FindAsync(id);
        if (course == null) return NotFound();
        if (!await db.Instructors.AnyAsync(i => i.Id == dto.InstructorId))
            return NotFound(new { message = "Instructor does not exist." });
        course.InstructorId = dto.InstructorId;
        if(await db.Clash(course) is string message)return Conflict(new{message});
        await db.Alert("Assigned · "+course.Title,null,dto.InstructorId);
        await db.SaveChangesAsync();
        await tx.CommitAsync();
        return NoContent();
    }

    [Microsoft.AspNetCore.Authorization.Authorize(Roles = "Admin")]
    [HttpDelete("{id:int}")]
    public async Task<IActionResult> Delete(int id)
    {
        var x = await db.Courses.FindAsync(id);
        if (x == null) return NotFound();
        if (await db.Enrollments.AnyAsync(e => e.CourseId == id))
            return Conflict(new { message = "Cannot delete a course linked to enrollments." });
        db.Courses.Remove(x);
        await db.SaveChangesAsync();
        return NoContent();
    }
}
