using System.ComponentModel.DataAnnotations;

namespace TrainingCenter.Api.DTOs.Auth;

public class LoginDto
{
    [Required, EmailAddress] public string Email { get; set; } = "";
    [Required] public string Password { get; set; } = "";
}

public class RegisterDto : TrainingCenter.Api.DTOs.Students.CreateStudentDto
{
    [Required, MinLength(10)] public string Password { get; set; } = "";
}

public record AuthResponseDto(string Token, DateTime Expiration, string Email, string Role, string DisplayName);
