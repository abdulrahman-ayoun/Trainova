using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Authorization;
using Microsoft.EntityFrameworkCore;
using System.ComponentModel.DataAnnotations;
using TrainingCenter.Api.Data;
using TrainingCenter.Api.Models;
namespace TrainingCenter.Api.Controllers;

[Authorize,ApiController,Route("api/academy")]
public class AcademyController(TrainingCenterDbContext db):ControllerBase {
    int Person=>int.Parse(User.FindFirst("person")!.Value);
    bool CanTeach(Course c)=>User.IsInRole("Admin")||User.IsInRole("Instructor")&&c.InstructorId==Person;
    [HttpGet]
    public async Task<IActionResult> Get(){
        var id=Person;
        var learner=User.IsInRole("Student");
        var active=db.Enrollments.Where(e=>e.Status==EnrollmentStatus.Active);
        var courses=db.Courses.AsNoTracking();
        if(learner){
            active=active.Where(e=>e.StudentId==id);
            courses=courses.Where(c=>active.Any(e=>e.CourseId==c.Id));
        }else if(User.IsInRole("Instructor")) courses=courses.Where(c=>c.InstructorId==id);
        var roster=from e in active join c in courses on e.CourseId equals c.Id join s in db.Students on e.StudentId equals s.Id select new{e.Id,e.CourseId,e.StudentId,s.Name,e.EnrollmentDate};
        var marks=await (from m in db.Marks join r in roster on m.EnrollmentId equals r.Id select m).ToListAsync();
        var rows=await roster.OrderBy(x=>x.Name).ToListAsync();
        var list=await courses.OrderBy(c=>c.StartDate).Select(c=>new{c.Id,c.Title,c.Hour,c.StartDate,c.EndDate,teacher=db.Instructors.Where(i=>i.Id==c.InstructorId).Select(i=>i.Name).FirstOrDefault()}).ToListAsync();
        return Ok(new{courses=list,rows,marks,now=DateTime.UtcNow.AddHours(3).ToString("yyyy-MM-ddTHH:mm")});
    }
    public record Input(int EnrollmentId,[Required]string Status);
    public record Sheet(DateOnly Day,[Required,MinLength(1)]Input[] Entries);
    [HttpPut("{id:int}/marks"),Authorize(Roles="Instructor,Admin")]
    public async Task<IActionResult> Save(int id,Sheet sheet){
        await using var tx=await db.Database.BeginTransactionAsync();
        var course=await db.Courses.FromSqlInterpolated($"SELECT * FROM \"Courses\" WHERE \"Id\" = {id} FOR UPDATE").SingleOrDefaultAsync();
        if(course==null||!CanTeach(course))return Forbid();
        if(!course.Meets(sheet.Day)||sheet.Day>DateOnly.FromDateTime(DateTime.UtcNow.AddHours(3)))return BadRequest(new{message="Select a scheduled date up to today."});
        var ids=sheet.Entries.Select(x=>x.EnrollmentId).Distinct().ToArray();
        var cutoff=DateTime.SpecifyKind(sheet.Day.ToDateTime(TimeOnly.MaxValue).AddHours(-3),DateTimeKind.Utc);
        var valid=await db.Enrollments.CountAsync(e=>ids.Contains(e.Id)&&e.CourseId==id&&e.Status==EnrollmentStatus.Active&&e.EnrollmentDate<=cutoff);
        if(valid!=sheet.Entries.Length||sheet.Entries.Any(x=>x.Status is not ("Present" or "Late" or "Absent")))return BadRequest(new{message="Check the roster and attendance values."});
        var prior=await db.Marks.Where(m=>ids.Contains(m.EnrollmentId)&&m.Day==sheet.Day).ToDictionaryAsync(m=>m.EnrollmentId);
        foreach(var x in sheet.Entries){
            if(prior.TryGetValue(x.EnrollmentId,out var mark))mark.Status=x.Status;
            else db.Marks.Add(new Mark{EnrollmentId=x.EnrollmentId,Day=sheet.Day,Status=x.Status});
        }
        await db.SaveChangesAsync();await tx.CommitAsync();return NoContent();
    }
    public record Edit([Required,StringLength(2000)]string Description,[Range(7,20)]int Hour);
    [HttpPut("{id:int}"),Authorize(Roles="Instructor,Admin")]
    public async Task<IActionResult> Update(int id,Edit edit){
        await using var tx = await db.Database.BeginTransactionAsync();
        await db.LockSchedule();
        var c=await db.Courses.FindAsync(id);
        if(c==null||!CanTeach(c))return Forbid();
        c.Description=edit.Description.Trim();
        if(c.Hour!=edit.Hour){
            c.Hour=edit.Hour;
            if(await db.Clash(c) is string message)return Conflict(new{message});
            await db.ScheduleAlert(id,$"Weekly time changed · {c.Title} · {c.Hour:00}:00");
        }
        await db.SaveChangesAsync();await tx.CommitAsync();return NoContent();
    }
}
