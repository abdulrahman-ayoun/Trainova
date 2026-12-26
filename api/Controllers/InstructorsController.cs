using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using TrainingCenter.Api.Data;
using TrainingCenter.Api.DTOs.Instructors;
using TrainingCenter.Api.Models;

namespace TrainingCenter.Api.Controllers;

[Microsoft.AspNetCore.Authorization.Authorize(Roles="Admin")]
[ApiController]
[Route("api/instructors")]
public class InstructorsController(TrainingCenterDbContext db) : ControllerBase
{
    [HttpGet]
    public async Task<List<InstructorResponseDto>> GetAll()
    {
        var query = db.Instructors.AsNoTracking();
        return await query.OrderBy(x => x.Name)
            .Select(x => new InstructorResponseDto(x.Id, x.Name, x.Email, x.Specialization))
            .ToListAsync();
    }

    [HttpGet("{id:int}")]
    public async Task<IActionResult> GetById(int id)
    {
        var x = await db.Instructors.FindAsync(id);
        if (x == null) return NotFound();
        return Ok(new InstructorResponseDto(x.Id, x.Name, x.Email, x.Specialization));
    }

    private static void Apply(Instructor x, CreateInstructorDto dto)
    {
        x.Name = dto.Name.Trim();
        x.Email = dto.Email.Trim().ToLowerInvariant();
        x.Specialization = dto.Specialization.Trim();
    }

    [Microsoft.AspNetCore.Authorization.Authorize(Roles = "Admin")]
    [HttpPost]
    public async Task<IActionResult> Create(CreateInstructorDto dto)
    {
        var x = new Instructor();
        Apply(x, dto);
        if(await db.Users.AnyAsync(u=>u.Email==x.Email))return Conflict(new{message="Email already in use."});
        db.Instructors.Add(x);
        await db.Alert("New instructor · "+x.Name);
        await db.SaveChangesAsync();
        return CreatedAtAction(nameof(GetById), new { id = x.Id }, new { x.Id });
    }

    [Microsoft.AspNetCore.Authorization.Authorize(Roles = "Admin")]
    [HttpPut("{id:int}")]
    public async Task<IActionResult> Update(int id, UpdateInstructorDto dto)
    {
        var x = await db.Instructors.FindAsync(id);
        if (x == null) return NotFound();
        var account=await db.Users.SingleOrDefaultAsync(u=>u.Role=="Instructor" && u.PersonId==id);
        if(account!=null){account.Email=dto.Email.Trim().ToLowerInvariant();account.DisplayName=dto.Name.Trim();}
        Apply(x, dto);
        await db.SaveChangesAsync();
        return NoContent();
    }

    [Microsoft.AspNetCore.Authorization.Authorize(Roles = "Admin")]
    [HttpDelete("{id:int}")]
    public async Task<IActionResult> Delete(int id)
    {
        var x = await db.Instructors.FindAsync(id);
        if (x == null) return NotFound();
        if (await db.Courses.AnyAsync(e => e.InstructorId == id))
            return Conflict(new { message = "Cannot delete an instructor linked to courses." });
        db.Instructors.Remove(x);
        await db.SaveChangesAsync();
        return NoContent();
    }
}
