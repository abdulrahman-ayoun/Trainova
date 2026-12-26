using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using TrainingCenter.Api.Data;
using TrainingCenter.Api.DTOs.Students;
using TrainingCenter.Api.Models;

namespace TrainingCenter.Api.Controllers;

[ApiController]
[Route("api/students")]
public class StudentsController(TrainingCenterDbContext db) : ControllerBase
{
    [Microsoft.AspNetCore.Authorization.Authorize(Roles = "Admin")]
    [HttpGet]
    public async Task<List<StudentResponseDto>> GetAll([FromQuery] string? name, [FromQuery] string? major)
    {
        var query = db.Students.AsNoTracking();
        if (!string.IsNullOrWhiteSpace(name))
            query = query.Where(x => x.Name.ToLower().Contains(name.Trim().ToLower()));
        if (!string.IsNullOrWhiteSpace(major))
            query = query.Where(x => x.Major.ToLower() == major.Trim().ToLower());

        return await query.OrderBy(x => x.Name)
            .Select(x => new StudentResponseDto(x.Id, x.Name, x.Email, x.Age, x.Major, x.Phone))
            .ToListAsync();
    }

    [Microsoft.AspNetCore.Authorization.Authorize(Roles = "Admin")]
    [HttpGet("{id:int}")]
    public async Task<IActionResult> GetById(int id)
    {
        var x = await db.Students.SingleOrDefaultAsync(s => s.Id == id);
        if (x == null) return NotFound();
        return Ok(new StudentResponseDto(x.Id, x.Name, x.Email, x.Age, x.Major, x.Phone));
    }

    private static void Apply(Student x, CreateStudentDto dto)
    {
        x.Name = dto.Name.Trim();
        x.Email = dto.Email.Trim().ToLowerInvariant();
        x.Age = dto.Age;
        x.Major = dto.Major.Trim();
        x.Phone = dto.Phone.Trim();
    }

    [Microsoft.AspNetCore.Authorization.Authorize(Roles = "Admin")]
    [HttpPost]
    public async Task<IActionResult> Create(CreateStudentDto dto)
    {
        var x = new Student();
        Apply(x, dto);
        if(await db.Users.AnyAsync(u=>u.Email==x.Email))return Conflict(new{message="Email already in use."});
        db.Students.Add(x);
        await db.Alert("New student · "+x.Name);
        await db.SaveChangesAsync();
        return CreatedAtAction(nameof(GetById), new { id = x.Id }, new { x.Id });
    }

    [Microsoft.AspNetCore.Authorization.Authorize(Roles = "Admin")]
    [HttpPut("{id:int}")]
    public async Task<IActionResult> Update(int id, UpdateStudentDto dto)
    {
        var x = await db.Students.SingleOrDefaultAsync(s => s.Id == id);
        if (x == null) return NotFound();
        var account=await db.Users.SingleOrDefaultAsync(u=>u.Role=="Student" && u.PersonId==id);
        if(account!=null){account.Email=dto.Email.Trim().ToLowerInvariant();account.DisplayName=dto.Name.Trim();}
        Apply(x, dto);
        await db.SaveChangesAsync();
        return NoContent();
    }

    [Microsoft.AspNetCore.Authorization.Authorize(Roles = "Admin")]
    [HttpDelete("{id:int}")]
    public async Task<IActionResult> Delete(int id)
    {
        await using var tx = await db.Database.BeginTransactionAsync();
        var student = await db.Students.FromSqlInterpolated(
            $"SELECT * FROM \"Students\" WHERE \"Id\" = {id} FOR UPDATE").SingleOrDefaultAsync();
        if (student == null) return NotFound();
        if (await db.Enrollments.AnyAsync(e => e.StudentId == id && e.Status == EnrollmentStatus.Active))
            return Conflict(new { message = "Cancel all active courses before archiving this student." });
        student.ArchivedAt = DateTime.UtcNow;
        await db.SaveChangesAsync();
        await tx.CommitAsync();
        return NoContent();
    }
}
