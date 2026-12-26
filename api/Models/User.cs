namespace TrainingCenter.Api.Models;

public class User
{
    public string Photo {get;set;}="";
    public int? PersonId { get; set; }
    public string DisplayName { get; set; } = "Administrator";
    public int Revision { get; set; }
    public string? Reset { get; set; }
    public DateTime? Deadline { get; set; }
    public string Role { get; set; } = "Student";
    public int Id { get; set; }
    public string Email { get; set; } = string.Empty;
    public string PasswordHash { get; set; } = string.Empty;
}

public class Notice {
 public int Id {get;set;}
 public int UserId {get;set;}
 public string Text {get;set;}="";
 public bool Seen {get;set;}
 public DateTime Created {get;set;}=DateTime.UtcNow;
}
