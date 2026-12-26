using Microsoft.IdentityModel.Tokens;
using Microsoft.AspNetCore.Identity;
using TrainingCenter.Api.Services;
using TrainingCenter.Api.Models;
using System.Security.Cryptography;
using Microsoft.EntityFrameworkCore;
using Npgsql;
using TrainingCenter.Api.Data;

var builder = WebApplication.CreateBuilder(args);
var connection = new NpgsqlConnectionStringBuilder(builder.Configuration.GetConnectionString("Default"));
connection.Password = Environment.GetEnvironmentVariable("TRAINING_DB_PASSWORD") ?? connection.Password;
builder.Services.AddDbContext<TrainingCenterDbContext>(options =>
    options.UseNpgsql(connection.ConnectionString));
builder.Services.AddControllers();
builder.Services.AddOpenApi();
builder.Services.AddProblemDetails();
builder.Services.AddCors(options => options.AddDefaultPolicy(policy =>
    policy.WithOrigins(builder.Configuration["AngularOrigin"]!).AllowAnyHeader().AllowAnyMethod()));

builder.Services.AddScoped<EnrollmentService>();
builder.Services.AddScoped<AuthService>();
builder.Services.AddScoped<IPasswordHasher<User>, PasswordHasher<User>>();
var secret = builder.Configuration["Jwt:Key"];
var key = new SymmetricSecurityKey(string.IsNullOrEmpty(secret)
    ? RandomNumberGenerator.GetBytes(32) : Convert.FromBase64String(secret));
builder.Services.AddSingleton(new SigningCredentials(key, SecurityAlgorithms.HmacSha256));
builder.Services.AddAuthentication("Bearer").AddJwtBearer(options =>
{
    options.MapInboundClaims = false;
    options.Events=new Microsoft.AspNetCore.Authentication.JwtBearer.JwtBearerEvents{
        OnTokenValidated=async ctx=>{
            var db=ctx.HttpContext.RequestServices.GetRequiredService<TrainingCenterDbContext>();
            var u=await db.Users.FindAsync(int.Parse(ctx.Principal!.FindFirst("sub")!.Value));
            if(u==null || u.Revision.ToString()!=ctx.Principal.FindFirst("rev")?.Value ||
              (u.Role=="Student" && !await db.Students.AnyAsync(s=>s.Id==u.PersonId)) ||
              (u.Role=="Instructor" && !await db.Instructors.AnyAsync(i=>i.Id==u.PersonId))) ctx.Fail("Session ended");
        }
    };
    options.TokenValidationParameters = new TokenValidationParameters
    {
        RoleClaimType = "role", ValidateIssuerSigningKey = true, IssuerSigningKey = key,
        ValidateIssuer = true, ValidIssuer = builder.Configuration["Jwt:Issuer"],
        ValidateAudience = true, ValidAudience = builder.Configuration["Jwt:Audience"],
        ValidateLifetime = true, ClockSkew = TimeSpan.Zero
    };
});
builder.Services.AddAuthorization();

var app = builder.Build();
if (app.Environment.IsDevelopment() && (connection.Database == "TrainovaPortfolioV4" || connection.Database == "TrainovaVerificationV4") &&
    (connection.Database=="TrainovaPortfolioV4" || Environment.GetEnvironmentVariable("TRAINOVA_DEMO_PASSWORD") is { Length: >= 10 }))
{
    var demoPassword=Environment.GetEnvironmentVariable("TRAINOVA_DEMO_PASSWORD")??"";
    using var scope = app.Services.CreateScope();
    await scope.ServiceProvider.GetRequiredService<TrainingCenterDbContext>().Database.EnsureCreatedAsync();
    await DemoData.Initialize(scope.ServiceProvider.GetRequiredService<TrainingCenterDbContext>(),
        scope.ServiceProvider.GetRequiredService<IPasswordHasher<User>>(), demoPassword);
}
app.UseExceptionHandler();
app.UseStatusCodePages();
app.Use(async (context,next) =>
{
    try { await next(); }
    catch (DbUpdateException ex) when (!context.Response.HasStarted &&
        ex.InnerException is PostgresException {SqlState: "23503" or "23505"})
    {
        context.Response.StatusCode = 409;
        await context.Response.WriteAsJsonAsync(new {message = "Linked data changed. Refresh and try again."});
    }
});
if (app.Environment.IsDevelopment())
    app.MapOpenApi();
app.UseCors();
app.UseAuthentication();
app.UseAuthorization();
app.MapControllers();
app.Run();
