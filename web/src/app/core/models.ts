export interface Student {
  id: number;
  name: string;
  age: number;
  email: string;
  phone: string;
  major: string;
}
export interface Instructor {
  id: number;
  name: string;
  email: string;
  specialization: string;
}
export interface Course {
  hour:number;
  specialization:string|null;
  id: number;
  title: string;
  description: string;
  capacity: number;
  startDate: string;
  endDate: string;
  instructorId: number | null;
  instructorName: string | null;
  registeredStudentCount: number;
}
export interface Details extends Course {
  instructorEmail: string | null;
  registeredStudentCount: number;
}
export interface StudentCourse {
  enrollmentId: number;
  courseId: number;
  title: string;
}
export interface CourseStudent {
  enrollmentId: number;
  studentId: number;
  name: string;
}
export interface Session {
  displayName: string;
  role: "Admin" | "Instructor" | "Student";
  token: string;
  email: string;
  expiration: string;
}
export interface Credentials {
  email: string;
  password: string;
}
export interface Enrollment {
  id: number;
  studentId: number;
  courseId: number;
  status: string;
  enrollmentDate: string;
}
