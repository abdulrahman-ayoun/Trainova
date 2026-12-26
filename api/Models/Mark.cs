using TrainingCenter.Api.Data;
using Microsoft.EntityFrameworkCore;
namespace TrainingCenter.Api.Models;
public class Mark {
    public int EnrollmentId {get;set;}
    public DateOnly Day {get;set;}
    public string Status {get;set;}="";
}
public static class CalendarRules {
    public static bool Meets(this Course c,DateOnly date)=>date>=c.StartDate && date<=c.EndDate && (date.DayNumber-c.StartDate.DayNumber)%7==0;
    public static async Task ScheduleAlert(this TrainingCenterDbContext db,int course,string text){
        var ids=await db.Users.Where(u=>u.Role=="Student"&&db.Enrollments.Any(e=>e.CourseId==course&&e.StudentId==u.PersonId&&e.Status==EnrollmentStatus.Active)).Select(u=>u.Id).ToListAsync();
        foreach(var id in ids)db.Notices.Add(new Notice{UserId=id,Text=text});
    }
}
