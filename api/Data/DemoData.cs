using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using TrainingCenter.Api.Models;
using System.Text.Json;

namespace TrainingCenter.Api.Data;

public static class DemoData
{
    private record Sample(Student[] Students, Instructor[] Instructors, Course[] Courses, int[][] Links);
    public static async Task Initialize(TrainingCenterDbContext db, IPasswordHasher<User> hasher, string password)
    {
        await using var tx = await db.Database.BeginTransactionAsync();
        await db.Database.ExecuteSqlRawAsync("SELECT pg_advisory_xact_lock(725018)");
        if (await db.Users.AnyAsync() || await db.Students.AnyAsync() || await db.Courses.AnyAsync() || await db.Instructors.AnyAsync()) return;
        var data = JsonSerializer.Deserialize<Sample>(await File.ReadAllTextAsync(Path.Combine(AppContext.BaseDirectory, "sample.json")), JsonSerializerOptions.Web)!;
        db.Students.AddRange(data.Students);
        db.Instructors.AddRange(data.Instructors);
        await db.SaveChangesAsync();
        var accounts=new List<User>{new User{Email="admin@trainova.com",Role="Admin"}};
        accounts.AddRange(data.Instructors.Select(i=>new User{Email=i.Email,Role="Instructor",DisplayName=i.Name,PersonId=i.Id}));
        accounts.AddRange(data.Students.Select(i=>new User{Email=i.Email,Role="Student",DisplayName=i.Name,PersonId=i.Id}));
        var local=db.Database.GetDbConnection().Database=="TrainovaPortfolioV4";
        var logins=new List<string>{"Trainova V4 | Local demo only",""};
        foreach(var u in accounts){
            var pass=u.Role switch{"Admin"=>"123","Instructor"=>"1234",_=>"12345"};
            logins.Add($"{u.Role} | {u.DisplayName} | {u.Email} | {pass}");
            u.PasswordHash=hasher.HashPassword(u,pass);
            db.Users.Add(u);
        }
        var today = DateOnly.FromDateTime(DateTime.UtcNow.AddHours(3));
        for(int i=0;i<data.Courses.Length;i++)
        {
            var course=data.Courses[i];
            course.StartDate=today.AddDays(i==0?-14:i==4?-65:i*5-20);
            course.Hour=9+i;
            course.EndDate=course.StartDate.AddDays(60);
            course.InstructorId=data.Instructors[i].Id;
            db.Courses.Add(course);
        }
        await db.SaveChangesAsync();
        foreach(var link in data.Links)
            db.Enrollments.Add(new Enrollment {
                StudentId=data.Students[link[0]].Id, CourseId=data.Courses[link[1]].Id,
                Status=EnrollmentStatus.Active, EnrollmentDate=DateTime.UtcNow.AddDays(link[1]==4?-70:-link[2])
            });
        await db.SaveChangesAsync();
        foreach(var e in db.Enrollments.Local){
            var c=data.Courses.Single(x=>x.Id==e.CourseId);
            for(var d=c.StartDate;d<today&&d<=c.EndDate;d=d.AddDays(7)){
                if(d<DateOnly.FromDateTime(e.EnrollmentDate.AddHours(3)))continue;
                var status=((d.DayNumber+e.Id)%9) switch {0=>"Absent",1=>"Late",_=>"Present"};
                db.Marks.Add(new Mark{EnrollmentId=e.Id,Day=d,Status=status});
            }
        }
        await db.SaveChangesAsync();
        if(local){
            var folder=Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),"Trainova");
            Directory.CreateDirectory(folder);
            await File.WriteAllLinesAsync(Path.Combine(folder,"Demo-Accounts-V4.txt"),logins);
        }
        await tx.CommitAsync();
    }
}
