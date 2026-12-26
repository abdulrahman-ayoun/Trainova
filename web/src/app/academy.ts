import {Component,inject,signal} from '@angular/core'
import {RouterLink,ActivatedRoute} from '@angular/router'
import {HttpClient} from '@angular/common/http'
import {FormsModule} from '@angular/forms'
import {DatePipe} from '@angular/common'
import {forkJoin} from 'rxjs'
import {Page,State,notify} from './shared/ui'
import {api} from './core/services'
type ClassInfo={id:number,title:string,teacher:string,hour:number,startDate:string,endDate:string}
type Person={id:number,name:string,studentId:number,courseId:number,enrollmentDate:string}
type Mark={enrollmentId:number,day:string,status:string}
type Academy={now:string,courses:ClassInfo[],rows:Person[],marks:Mark[]}
const shift=(d:string,n:number)=>new Date(Date.parse(d)+n*86400000).toISOString().slice(0,10)
@Component({imports:[RouterLink,FormsModule,DatePipe,State],template:`
<app-state [busy]="busy()" [error]="error()"/>
@if(ready()){
<div class="heading"><div><span class="tag">{{auth.session()?.role}}</span>
<h1>{{titles[path]}}</h1></div>
@if(!auth.staff()){<a class="button" routerLink="/courses">Browse courses →</a>}
@else if(path!=='attendance'){<a class="button" routerLink="/attendance">Attendance →</a>}</div>
@if(path==='dashboard'){
<div class="numbers">
@for(m of metrics();track m[0]){<article><p>{{m[0]}}</p><strong>{{m[1]}}</strong></article>}
</div>
<article class="summary"><small>NEXT SESSION · AMMAN</small>
@if(next();as n){<h2><a [routerLink]="['/courses',n.c.id]">{{n.c.title}}</a></h2><p>{{n.date|date:'EEE, MMM d'}} · {{time(n.c)}} · {{n.c.teacher}}</p>}@else{<p>No upcoming sessions</p>}
<a routerLink="/schedule">Weekly schedule →</a></article>
}
@if(path==='dashboard'||path==='mine'){
@if(path==='mine'){<div class="tabs">@for(f of ['All','Active','Upcoming','Completed'];track f){<button [class.quiet]="filter!==f" (click)="filter=f">{{f}}</button>}</div>}
@else{<h2>{{auth.staff()?'Assigned courses':'My learning'}}</h2>}
<div class="grid">
@for(c of selected();track c.id){
<article><span class="tag">{{phase(c)}}</span><h2><a [routerLink]="['/courses',c.id]">{{c.title}}</a></h2>
<p>{{c.teacher||'Unassigned'}} · {{time(c)}}</p><p>{{c.startDate|date}} – {{c.endDate|date}}</p>
<div class="track"><div [style.width.%]="progress(c)"></div></div>
<p>{{progress(c)}}% of scheduled sessions elapsed</p>
@if(auth.staff()){<a routerLink="/attendance" [queryParams]="{course:c.id}">{{people(c).length}} students · Take attendance →</a>}
@else{<a [routerLink]="['/courses',c.id]">Details →</a>}</article>
}@empty{<p>No courses in this view.</p>}</div>}
@if(path==='dashboard'||path==='notifications'){
<h2>{{path==='dashboard'?'Recent updates':'Activity history'}}</h2>
@for(n of notices.slice(0,path==='dashboard'?3:100);track n.id){<article class="row"><strong>{{n.text}}</strong><small>{{n.created|date:'short'}}</small></article>}@empty{<p>No notifications yet.</p>}}
@if(path==='schedule'){
<div class="tools"><button class="quiet" (click)="week=week-1">← Previous</button><button (click)="week=0">Today</button><button class="quiet" (click)="week=week+1">Next →</button></div>
<p>Weekly sessions · Amman time</p>
@for(day of days();track day){
<article class="dayline" [class.today]="day===today"><strong>{{day|date:'EEE, MMM d'}} {{day===today?'· Today':''}}</strong><div>
@for(slot of on(day);track slot.c.id){<a [routerLink]="['/courses',slot.c.id]">{{time(slot.c)}} · {{slot.c.title}} · {{slot.c.teacher}}</a>}@empty{<small>Free</small>}</div></article>}}
@if(path==='roster'&&auth.staff()){
<label>Search students<input type="search" [(ngModel)]="term" placeholder="Name or student ID"></label>
@for(r of unique();track r.studentId){<article class="row"><div><strong>{{r.name}} · #{{r.studentId}}</strong><p>{{shared(r)}}</p></div><span class="tag">{{ratio(studentMarks(r))}} attendance</span></article>}@empty{<p>No matching students.</p>}}
@if(path==='attendance'){
<div class="tools"><label>Course<select [(ngModel)]="course" (ngModelChange)="pick()">@for(c of data.courses;track c.id){<option [ngValue]="c.id">{{c.title}}</option>}</select></label>
@if(auth.staff()){<label>Session<select [(ngModel)]="day" (ngModelChange)="draft={}">@for(d of dates();track d){<option [value]="d">{{d|date:'MMM d, yyyy'}}</option>}</select></label>}
</div>
@if(current();as c){
<article class="report"><div class="dial" [style.background]="ring()"><b>{{ratio(records())}}</b></div>
<div><h2>{{c.title}}</h2><p>{{count('Present')}} present · {{count('Late')}} late · {{count('Absent')}} absent</p>
<small>Late counts as attended. Unmarked sessions are excluded.</small></div></article>
@if(auth.staff()){
@if(day){<div class="heading"><h2>Class register</h2><button [disabled]="busy()||!changed()" (click)="save()">Save attendance</button></div>
@for(r of eligible();track r.id){
<article class="row roll"><strong>{{r.name}} · #{{r.studentId}}</strong><div class="tabs">
@for(s of ['Present','Late','Absent'];track s){<button [attr.data-status]="s" [class.quiet]="value(r)!==s" (click)="draft[r.id]=s">{{s}}</button>}</div></article>
}@empty{<p>No students enrolled on this date.</p>}}@else{<p>No session has started yet.</p>}}
@else{
<h2>Session history</h2>
@for(d of dates();track d){<article class="row"><strong>{{d|date}}</strong><span class="tag">{{myStatus(d)}}</span></article>}@empty{<p>No sessions yet.</p>}}
}@else{<p>No courses yet.</p>}}
}`})
export class Personal extends Page{
 h=inject(HttpClient);route=inject(ActivatedRoute).snapshot;path=this.route.routeConfig!.path!;
 titles:Record<string,string>={dashboard:'Hello, '+this.auth.session()?.displayName,mine:'My courses',schedule:'Weekly schedule',attendance:this.auth.staff()?'Attendance':'My attendance',roster:'My students',notifications:'Notifications'}
 data!:Academy;today='';notices:any[]=[];course=Number(this.route.queryParams['course']);day='';filter='All';term='';week=0;draft:Record<number,string>={};ready=signal(false)
 slots:{date:string,c:ClassInfo}[]=[]
 constructor(){super();this.load()}
 load(){this.run(forkJoin([this.h.get<Academy>(api+'academy'),this.h.get<any[]>(api+'me/notices')]),([data,notes])=>{
 this.data=data;this.today=data.now.slice(0,10);this.notices=notes;this.slots=[]
 for(const c of data.courses){for(let d=c.startDate;d<=c.endDate;d=shift(d,7))this.slots.push({date:d,c})}
 this.slots.sort((a,b)=>a.date.localeCompare(b.date)||a.c.hour-b.c.hour)
 if(!this.current())this.course=data.courses[0]?.id
 this.pick();this.ready.set(true)
 })}
 phase(c:ClassInfo){return c.endDate<this.today?'Completed':c.startDate>this.today?'Upcoming':'Active'}
 selected(){return this.data.courses.filter(c=>this.filter==='All'||this.filter===this.phase(c))}
 time(c:ClassInfo){return String(c.hour).padStart(2,'0')+':00 – '+(c.hour+1)+':00'}
 progress(c:ClassInfo){let s=this.slots.filter(x=>x.c.id===c.id);return Math.round(100*s.filter(x=>x.date<this.today||x.date===this.today&&c.hour<Number(this.data.now.slice(11,13))).length/s.length)}
 next(){return this.slots.find(x=>x.date>this.today||x.date===this.today&&x.c.hour>Number(this.data.now.slice(11,13)))}
 days(){return Array.from({length:7},(_,i)=>shift(this.today,this.week*7+i-new Date(this.today).getUTCDay()))}
 on(day:string){return this.slots.filter(x=>x.date===day)}
 people(c:ClassInfo){return this.data.rows.filter(x=>x.courseId===c.id)}
 unique(){return Array.from(new Map(this.data.rows.map(x=>[x.studentId,x])).values()).filter(x=>(x.name+' '+x.studentId).toLowerCase().includes(this.term.trim().toLowerCase()))}
 shared(r:Person){return this.data.courses.filter(c=>this.people(c).some(x=>x.studentId===r.studentId)).map(c=>c.title).join(' · ')}
 studentMarks(r:Person){return this.data.marks.filter(m=>this.data.rows.some(x=>x.id===m.enrollmentId&&x.studentId===r.studentId))}
 ratio(ms:Mark[]){return ms.length?Math.round(100*ms.filter(x=>x.status!=='Absent').length/ms.length)+'%':'—'}
 metrics(){const cs=this.data.courses;return [['Courses',cs.length],this.auth.staff()?['Students',this.unique().length]:['Active',cs.filter(c=>this.phase(c)==='Active').length],['Attendance',this.ratio(this.data.marks)],['Completed',cs.filter(c=>this.phase(c)==='Completed').length]]}
 current(){return this.data.courses.find(x=>x.id===this.course)}
 dates(){return this.slots.filter(x=>x.c.id===this.course&&x.date<=this.today&&(this.auth.staff()||this.eligible(x.date).length)).map(x=>x.date).reverse()}
 eligible(day=this.day){return this.data.rows.filter(x=>x.courseId===this.course&&new Date(Date.parse(x.enrollmentDate)+10800000).toISOString().slice(0,10)<=day)}
 pick(){this.day=this.dates()[0]||'';this.draft={}}
 records(){return this.data.marks.filter(m=>this.data.rows.some(x=>x.courseId===this.course&&x.id===m.enrollmentId))}
 ring(){const n=this.ratio(this.records());return 'conic-gradient(var(--mint) '+(n==='—'?'0%':n)+',var(--line) 0)'}
 count(s:string){return this.records().filter(x=>x.status===s).length}
 myStatus(d:string){return this.records().find(m=>m.day===d)?.status||'Not marked'}
 value(r:Person){return this.draft[r.id]||this.data.marks.find(m=>m.enrollmentId===r.id&&m.day===this.day)?.status}
 changed(){return Object.keys(this.draft).length>0}
 save(){const day=this.day;this.run(this.h.put(api+'academy/'+this.course+'/marks',{day,entries:Object.entries(this.draft).map(([id,status])=>({enrollmentId:+id,status}))}),()=>{notify('Attendance saved');this.draft={};this.run(this.h.get<Academy>(api+'academy'),d=>this.data=d)})}
}
