using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using System.ComponentModel.DataAnnotations;
using System.Security.Cryptography;
using TrainingCenter.Api.Data;
using TrainingCenter.Api.Services;
using TrainingCenter.Api.Models;

namespace TrainingCenter.Api.Controllers;

[ApiController,Authorize,Route("api/me")]
public class WorkspaceController(TrainingCenterDbContext db,EnrollmentService enrollment,IPasswordHasher<User> hash,IWebHostEnvironment env):ControllerBase
{
    int Person=>int.Parse(User.FindFirst("person")!.Value);
    int Account=>int.Parse(User.FindFirst("sub")!.Value);

    [Authorize(Roles="Student"),HttpGet("courses")]
    public async Task<IActionResult> Mine(){
        var id=Person;
        return Ok(await db.Enrollments.Where(e=>e.StudentId==id && e.Status==EnrollmentStatus.Active)
            .Select(e=>new{e.CourseId,enrollmentId=e.Id}).ToListAsync());
    }
    [Authorize(Roles="Student"),HttpPost("courses/{id:int}")]
    public async Task<IActionResult> Join(int id){
        var r=await enrollment.Create(new(){CourseId=id,StudentId=Person});
        if(r.Data==null)return StatusCode(r.Code,new{message=r.Message});
        return StatusCode(201,r.Data);
    }
    [Authorize(Roles="Student"),HttpDelete("courses/{id:int}")]
    public async Task<IActionResult> Leave(int id){
        var student=Person;
        var eid=await db.Enrollments.Where(e=>e.StudentId==student && e.CourseId==id && e.Status==EnrollmentStatus.Active)
            .Select(e=>e.Id).SingleOrDefaultAsync();
        if(eid==0 || !await enrollment.Cancel(eid))return NotFound();
        return NoContent();
    }
    [HttpGet("notices")]
    public async Task<IActionResult> Notices(){
        var id=Account;
        if(User.IsInRole("Student")){
            var sid=Person;
            var now=DateTime.UtcNow.AddHours(3);
            var today=DateOnly.FromDateTime(now);
            var courses=await db.Courses.Where(c=>db.Enrollments.Any(e=>e.CourseId==c.Id&&e.StudentId==sid&&e.Status==EnrollmentStatus.Active)).ToListAsync();
            var messages=new List<string>();
            foreach(var c in courses){
                if(today>c.EndDate)messages.Add($"Completed · {c.Title} · {c.EndDate:yyyy-MM-dd}");
                foreach(var day in new[]{today,today.AddDays(1)}){
                    var delta=(day.ToDateTime(new TimeOnly(c.Hour,0))-now).TotalHours;
                    if(delta>0&&delta<=24&&c.Meets(day))messages.Add($"Upcoming · {c.Title} · {day:yyyy-MM-dd} {c.Hour:00}:00");
                }
            }
            if(messages.Count>0){
                var prior=await db.Notices.Where(x=>x.UserId==id&&messages.Contains(x.Text)).Select(x=>x.Text).ToListAsync();
                foreach(var text in messages.Except(prior))db.Notices.Add(new Notice{UserId=id,Text=text});
                await db.SaveChangesAsync();
            }
        }
        return Ok(await db.Notices.Where(n=>n.UserId==id).OrderByDescending(n=>n.Id).Take(100).ToListAsync());
    }
    [HttpPut("read")]
    public async Task<IActionResult> Read(){
        var id=Account;
        await db.Notices.Where(n=>n.UserId==id && !n.Seen).ExecuteUpdateAsync(q=>q.SetProperty(n=>n.Seen,true));
        return NoContent();
    }
    [HttpGet("profile")]
    public async Task<IActionResult> GetProfile(){
        var u=(await db.Users.FindAsync(Account))!;
        var s=u.Role=="Student"?await db.Students.FindAsync(Person):null;
        return Ok(new{u.Photo,phone=s?.Phone,major=s?.Major});
    }
    public record Rename([Required,StringLength(80,MinimumLength=2)]string Name,[StringLength(30)]string? Phone=null,[StringLength(150000)]string? Photo=null);
    [HttpPut("profile")]
    public async Task<IActionResult> Profile(Rename input){
        var u=await db.Users.FindAsync(Account);
        if(input.Photo!=null){
            if(input.Photo!=""&&!input.Photo.StartsWith("data:image/jpeg;base64,"))return BadRequest();
            u!.Photo=input.Photo;
        }
        if(u!.Role=="Student" && input.Phone!=null){
            if(string.IsNullOrWhiteSpace(input.Phone))return BadRequest();
            (await db.Students.FindAsync(Person))!.Phone=input.Phone.Trim();
        }
        u.DisplayName=input.Name.Trim();
        if(u.Role=="Instructor")(await db.Instructors.FindAsync(Person))!.Name=u.DisplayName;
        if(u.Role=="Student")(await db.Students.FindAsync(Person))!.Name=u.DisplayName;
        await db.SaveChangesAsync();
        return Ok(new{u.DisplayName});
    }
    public record Invite([Required]string Role,int Id,[Required,MinLength(10)]string Password);
    [Authorize(Roles="Admin"),HttpPost("accounts")]
    public async Task<IActionResult> Add(Invite dto){
        var u=new User{Role=dto.Role,PersonId=dto.Id};
        if(dto.Role=="Instructor"){
            var x=await db.Instructors.FindAsync(dto.Id);
            if(x==null)return NotFound();
            u.DisplayName=x.Name;u.Email=x.Email;
        }else if(dto.Role=="Student"){
            var x=await db.Students.SingleOrDefaultAsync(s=>s.Id==dto.Id);
            if(x==null)return NotFound();
            u.DisplayName=x.Name;u.Email=x.Email;
        }else return BadRequest();
        if(await db.Users.AnyAsync(x=>x.Email==u.Email))return Conflict(new{message="Account already exists."});
        u.PasswordHash=hash.HashPassword(u,dto.Password);
        db.Users.Add(u);await db.SaveChangesAsync();
        return Ok(new{u.Email});
    }

    public record Address([Required,EmailAddress]string Email);
    public record ResetInput([Required,EmailAddress]string Email,[Required]string Code,[Required,MinLength(10)]string Password);
    [AllowAnonymous,HttpPost("forgot")]
    public async Task<IActionResult> Forgot(Address input){
        if(!env.IsDevelopment())return StatusCode(503);
        var email=input.Email.Trim().ToLowerInvariant();
        var u=await db.Users.SingleOrDefaultAsync(x=>x.Email==email);
        if(u!=null){
            var code=Convert.ToHexString(RandomNumberGenerator.GetBytes(16));
            u.Reset=hash.HashPassword(u,code);
            u.Deadline=DateTime.UtcNow.AddMinutes(15);
            await db.SaveChangesAsync();
            var path=Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),"Trainova",db.Database.GetDbConnection().Database=="TrainovaVerificationV4"?"VerificationOutbox":"Outbox");
            Directory.CreateDirectory(path);
            await System.IO.File.WriteAllTextAsync(Path.Combine(path,$"account-{u.Id}.txt"),email+Environment.NewLine+code);
        }
        return NoContent();
    }
    [AllowAnonymous,HttpPost("reset")]
    public async Task<IActionResult> Reset(ResetInput input){
        var email=input.Email.Trim().ToLowerInvariant();
        var u=await db.Users.SingleOrDefaultAsync(x=>x.Email==email);
        if(u?.Reset==null || u.Deadline<=DateTime.UtcNow || hash.VerifyHashedPassword(u,u.Reset,input.Code.Trim())==PasswordVerificationResult.Failed)
            return BadRequest(new{message="Invalid or expired recovery code."});
        Change(u,input.Password);
        await db.SaveChangesAsync();return NoContent();
    }
    void Change(User u,string password){
        u.PasswordHash=hash.HashPassword(u,password);u.Revision++;u.Reset=null;u.Deadline=null;
    }
    public record PasswordInput([Required]string Current,[Required,MinLength(10)]string Password);
    [HttpPut("password")]
    public async Task<IActionResult> Password(PasswordInput input){
        var u=(await db.Users.FindAsync(Account))!;
        if(hash.VerifyHashedPassword(u,u.PasswordHash,input.Current)==PasswordVerificationResult.Failed)
            return BadRequest(new{message="Check your current password."});
        Change(u,input.Password);await db.SaveChangesAsync();return NoContent();
    }
}
