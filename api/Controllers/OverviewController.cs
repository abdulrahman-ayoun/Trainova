using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using TrainingCenter.Api.Models;
using TrainingCenter.Api.Data;

namespace TrainingCenter.Api.Controllers;

[Microsoft.AspNetCore.Authorization.Authorize(Roles="Admin")]
[ApiController, Route("api/overview")]
public class OverviewController(TrainingCenterDbContext db) : ControllerBase
{
    [HttpGet]
    public async Task<IActionResult> Overview()
    {
        var now = DateTime.UtcNow.Date;
        var since = now.AddDays(-55);
        var dates = await db.Enrollments.Where(x=>x.EnrollmentDate>=since)
            .Select(x=>x.EnrollmentDate).ToListAsync();
        
        var weeks=Enumerable.Range(0,8).Select(i=>dates.Count(d=>(now-d.Date).Days/7==7-i)).ToArray();
        return Ok(new { students=await db.Students.CountAsync(), weeks });
    }
}
