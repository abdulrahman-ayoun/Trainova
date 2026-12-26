import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import { setTimeout as delay } from "node:timers/promises";
const base = "http://localhost:5094/api/",
  dir = path.dirname(fileURLToPath(import.meta.url));
const password = process.env.TRAINOVA_DEMO_PASSWORD;
assert.ok(password?.length >= 10);
const server = spawn("dotnet", ["bin/Debug/net10.0/TrainingCenter.Api.dll"], {
  cwd: path.join(dir, "../api"),
  stdio: "inherit",
  env: {
    ...process.env,
    ASPNETCORE_ENVIRONMENT: "Development",
    ASPNETCORE_URLS: "http://localhost:5094",
    ConnectionStrings__Default:
      "Host=localhost;Database=TrainovaVerificationV4;Username=postgres",
    Logging__LogLevel__Default: "Warning",
  },
});
let checks = 0;
async function call(
  token,
  url,
  method = "GET",
  body = undefined,
  status = 200,
) {
  const res = await fetch(base + url, {
    method,
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: "Bearer " + token } : {}),
    },
    body: JSON.stringify(body),
  });
  const text = await res.text();
  assert.equal(
    res.status,
    status,
    method + " " + url + " " + (res.ok ? "" : text.slice(0, 240)),
  );
  checks++;
  return text ? JSON.parse(text) : null;
}
const login = async (email, password) =>
  (await call(null, "auth/login", "POST", { email, password })).token;
try {
  for (let i = 0; i < 300; i++) {
    if (server.exitCode !== null) throw Error("Server stopped");
    try {
      await fetch(base + "courses");
      break;
    } catch {
      await delay(300);
    }
  }
  await call(null, "students", "GET", undefined, 401);
  const a = await login("admin@trainova.com", "123"),
    t = await login("leen.haddad@trainova.com", "1234"),
    s = await login("ahmad.nasser@trainova.com", "12345"),
    d = await login("dana.mansour@trainova.com", "12345");
  await call(s, "students", "GET", undefined, 403);
  await call(t, "students", "GET", undefined, 403);
  await call(t, "me/courses/1", "POST", {}, 403);
  await call(s, "enrollments", "POST", { studentId: 2, courseId: 1 }, 403);
  await call(s, "me/accounts", "POST", { role: "Admin", id: 1, password }, 403);
  await call(s, "courses/1/students", "GET", undefined, 403);
  await call(t, "courses/2/students", "GET", undefined, 404);
  await call(t, "courses/2", "GET", undefined, 403);
  assert.ok((await call(t, "courses")).every((c) => c.instructorId === 1));
  await call(a, "overview");
  const data=await call(t,'academy'), day=data.now.slice(0,10)
  assert.ok(data.rows.every(r=>r.courseId===1))
  const first=data.rows[0], address=(await call(a,'students/'+first.studentId)).email
  const other=await login(address,'12345')
  const entry={enrollmentId:first.id,status:'Present'}, sheet={day,entries:[entry]}
  await call(s,'academy/1/marks','PUT',sheet,403)
  await call(t,'academy/2/marks','PUT',sheet,403)
  await call(t,'academy/1/marks','PUT',{...sheet,day:'2099-01-01'},400)
  await call(t,'academy/1/marks','PUT',{day,entries:[{...entry,status:'Invalid'}]},400)
  await call(t,'academy/1/marks','PUT',sheet,204)
  assert.equal((await call(other,'academy')).marks.find(x=>x.enrollmentId===first.id&&x.day===day).status,'Present')
  assert.ok(!(await call(s,'academy')).marks.some(x=>x.enrollmentId===first.id))
  entry.status='Late'
  await call(t,'academy/1/marks','PUT',sheet,204)
  assert.equal((await call(a,'academy')).marks.find(x=>x.enrollmentId===first.id&&x.day===day).status,'Late')
  await call(t,'academy/1','PUT',{hour:14,description:'UX workshop'},204)
  await call(t,'academy/2','PUT',{hour:14,description:'UX workshop'},403)
  assert.ok((await call(other,'me/notices')).some(n=>n.text.includes('Weekly time')))
  await call(other,'me/profile','PUT',{name:first.name,phone:'0791111111'},200)
  assert.equal((await call(other,'me/profile')).phone,'0791111111')
  const stamp = Date.now();
  const profile = {
    name: "QA Student",
    email: "test" + stamp + "@trainova.com",
    age: 21,
    phone: "0000000",
    major: "Design",
    password,
    role: "Admin",
  };
  await call(null, "auth/register", "POST", profile, 201);
  await call(null, "auth/register", "POST", profile, 409);
  const student = await login(profile.email, password);
  await call(student, "students", "GET", undefined, 403);
  const course = {
    title: "QA " + stamp,
    description: "Seat test",
    capacity: 1,
    startDate: "2030-01-01",
    endDate: "2030-05-01",
    instructorId: 1,
  };
  const { id } = await call(a, "courses", "POST", course, 201);
  const mine = "me/courses/" + id;
  await call(student, mine, "POST", { studentId: 1 }, 201);
  await call(student, mine, "POST", {}, 409);
  await call(d, mine, "POST", {}, 409);
  await call(s, mine, "DELETE", undefined, 404);
  assert.equal(
    (await call(t, "courses/" + id + "/students"))[0].name,
    profile.name,
  );
  assert.ok((await call(student, "me/courses")).some((x) => x.courseId === id));
  await call(student, mine, "DELETE", undefined, 204);
  assert.equal((await call(s, "courses/" + id)).registeredStudentCount, 0);
  const seats = await Promise.all(
    [d, s].map((token) =>
      fetch(base + mine, {
        method: "POST",
        headers: { Authorization: "Bearer " + token },
      }),
    ),
  );
  assert.deepEqual(seats.map((r) => r.status).sort(), [201, 409]);
  checks++;
  const roster = await call(a, "courses/" + id + "/students");
  assert.equal(roster.length, 1);
  await call(
    a,
    "enrollments/" + roster[0].enrollmentId + "/cancel",
    "PUT",
    {},
    204,
  );
  const result = await call(
    a,
    "enrollments",
    "POST",
    { studentId: 1, courseId: id },
    201,
  );
  await call(a, "enrollments/" + result.id + "/cancel", "PUT", {}, 204);
  assert.ok(
    (await call(t, "me/notices")).some((n) => n.text.includes("cancelled")),
  );
  await call(t, "me/read", "PUT", {}, 204);
  assert.ok((await call(t, "me/notices")).every((n) => n.seen));
  await call(student, "me/profile", "PUT", { name: "New Name" });
  await call(null, "me/forgot", "POST", { email: profile.email }, 204);
  const out = path.join(
    process.env.LOCALAPPDATA || path.join(os.homedir(), ".local", "share"),
    "Trainova",
    "VerificationOutbox",
  );
  const code = fs
    .readdirSync(out)
    .map((f) => fs.readFileSync(path.join(out, f), "utf8"))
    .find((v) => v.startsWith(profile.email))
    .trim()
    .split("\n")
    .at(-1);
  const reset = { email: profile.email, password: password + "New", code };
  await call(null, "me/reset", "POST", reset, 204);
  await call(null, "me/reset", "POST", reset, 400);
  await call(student, "me/courses", "GET", undefined, 401);
  await login(profile.email, reset.password);
  const teacher={name:"Test Trainer",email:"trainer"+stamp+"@trainova.com",specialization:"Design"};
  const rec=await call(a,"instructors","POST",teacher,201);
  await call(a,"me/accounts","POST",{role:"Instructor",id:rec.id,password});
  const created=await login(teacher.email,password);
  assert.deepEqual(await call(created,"courses"),[]);
  await call(a,"courses/"+id+"/instructor","PUT",{instructorId:rec.id},204);
  assert.equal((await call(created,"courses"))[0].id,id);
  await call(t,"courses/"+id+"/students","GET",undefined,404);
  const slot={...course,instructorId:null,hour:10,startDate:'2032-04-01',endDate:'2032-04-30',capacity:5}
  const make=async (suffix,changes={})=>(await call(a,'courses','POST',{...slot,...changes,title:'Slot '+stamp+suffix},201)).id
  const one=await make('A'),two=await make('B',{startDate:'2032-04-08'}),three=await make('C',{hour:11}),four=await make('D',{startDate:'2032-04-02'}),five=await make('E',{startDate:'2032-05-06',endDate:'2032-05-30'})
  const join=(cid,status=201)=>call(s,'me/courses/'+cid,'POST',{},status)
  await join(one)
  assert.match((await join(two,409)).message,/Schedule conflict/)
  await call(a,'enrollments','POST',{studentId:1,courseId:two},409)
  await join(three);await join(four);await join(five)
  await call(a,'academy/'+three,'PUT',{description:'Clash',hour:10},409)
  await call(a,'courses/'+four,'PUT',slot,409)
  assert.equal((await call(s,'courses/'+three)).hour,11)
  assert.equal((await call(s,'courses/'+two)).registeredStudentCount,0)
  for(const cid of [one,three,four,five])await call(s,'me/courses/'+cid,'DELETE',undefined,204)
  await join(two);await call(s,'me/courses/'+two,'DELETE',undefined,204)
  const parallel=await Promise.all([one,two].map(cid=>fetch(base+'me/courses/'+cid,{method:'POST',headers:{Authorization:'Bearer '+s}})))
  assert.deepEqual(parallel.map(r=>r.status).sort(),[201,409]);checks++
  await call(s,'me/courses/'+(parallel[0].ok?one:two),'DELETE',undefined,204)
  await call(a,'courses/'+one+'/instructor','PUT',{instructorId:rec.id},204)
  await call(a,'courses/'+two+'/instructor','PUT',{instructorId:rec.id},409)
  await call(a,'courses','POST',{...slot,instructorId:rec.id},409)
  await call(a,'courses','POST',{...slot,hour:23},400)
  const sara=(await call(a,"students?name=Sara%20Hamdan"))[0];
  if(sara){
    const active=await call(a,"students/"+sara.id+"/courses");
    if(active.length)await call(a,"students/"+sara.id,"DELETE",undefined,409);
    for(const link of active)await call(a,"enrollments/"+link.enrollmentId+"/cancel","PUT",{},204);
    await call(a,"students/"+sara.id,"DELETE",undefined,204);
    await call(a,"students/"+sara.id,"GET",undefined,404);
  }
  await call(created,"me/password","PUT",{current:password,password:password+"Changed"},204);
  await call(created,"courses","GET",undefined,401);
  await login(teacher.email,password+"Changed");
  const own=(await call(a,"students?name=New%20Name")).find(x=>x.email===profile.email);
  await call(a,"students/"+own.id,"DELETE",undefined,204);
  await call(null,"auth/login","POST",{email:profile.email,password:reset.password},401);
  console.log("PASS", checks, "API checks");
} finally {
  server.kill();
}
