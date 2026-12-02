/* Altair Career OS — dependency-free domain logic. */
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.CareerCore=api;})(globalThis,function(){
'use strict';
const STATUSES=['Unreviewed','Shortlisted','Preparing','Applied','Interview','Offer','Rejected'];
const LEVELS=['Intern','Fresher','Junior','Mid','Senior','Unknown'];
const MODES=['Remote','Hybrid','Onsite','Unknown'];
const SCHEDULES=['Office hours','Shift / Flexible','Unknown'];
const JOB_FIELDS=['company','role','level','mode','schedule','location','url','source','salary','deadline','skills','description','status','notes','profileId','cover','created','updated','statusChangedAt','appliedAt','coverBasis'];
const PROFILE_FIELDS=['name','target','skills','evidence','portfolio','cv','notes','updated'];
const uid=()=>globalThis.crypto?.randomUUID?.()||Math.random().toString(36).slice(2)+Date.now().toString(36);
const obj=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const str=x=>typeof x==='string'?x:'';
const clamp=(x,min=0,max=100,fallback=50)=>x===''||x==null||!Number.isFinite(Number(x))?fallback:Math.max(min,Math.min(max,Number(x)));
const enumVal=(x,values,def)=>values.includes(x)?x:def;
function safeUrl(raw){const s=str(raw).trim();if(!s)return '';try{const u=new URL(s);return ['http:','https:'].includes(u.protocol)&&!u.username&&!u.password?u.href:''}catch{return ''}}
function validDate(s){if(!/^\d{4}-\d{2}-\d{2}$/.test(s))return '';const d=new Date(s+'T00:00:00Z');return Number.isFinite(+d)&&d.toISOString().slice(0,10)===s?s:''}
function localDate(now=new Date()){return [now.getFullYear(),String(now.getMonth()+1).padStart(2,'0'),String(now.getDate()).padStart(2,'0')].join('-')}
function daysLeft(date,now=new Date()){const d=validDate(date);return d?(Date.parse(d)-Date.parse(localDate(now)))/86400000:null}
function cleanRecord(raw,fields){const r={id:str(raw.id)||uid()};for(const k of fields)r[k]=str(raw[k]);return r}
function normalizeJob(raw){if(!obj(raw))throw Error('Invalid job record');const j=cleanRecord(raw,JOB_FIELDS);
j.level=enumVal(j.level,LEVELS,'Unknown');j.mode=enumVal(j.mode,MODES,'Unknown');j.schedule=enumVal(j.schedule,SCHEDULES,'Unknown');j.status=enumVal(j.status,STATUSES,'Unreviewed');j.url=safeUrl(j.url);j.deadline=validDate(j.deadline);j.importance=clamp(raw.importance);j.tasks=Object.fromEntries(Object.entries(obj(raw.tasks)?raw.tasks:{}).filter(([k,v])=>k!=='__proto__'&&typeof v==='boolean'));for(const k of Object.keys(j.tasks))if(k.startsWith('gap-')){const ck='gap-'+canonicalSkill(k.slice(4));if(!(ck in j.tasks))j.tasks[ck]=j.tasks[k]}j.created=j.created||new Date().toISOString();j.coverAutoDisabled=raw.coverAutoDisabled===true;j.origins=Object.fromEntries(Object.entries(obj(raw.origins)?raw.origins:{}).filter(([k,v])=>JOB_FIELDS.includes(k)&&['detected','inferred','unknown','user-confirmed'].includes(v)));return j}
function normalizeProfile(raw){if(!obj(raw))throw Error('Invalid profile record');return cleanRecord(raw,PROFILE_FIELDS)}
function normalizeWorkspace(raw,defaults,strict=false){if(!obj(raw)||!Array.isArray(raw.jobs)||!Array.isArray(raw.profiles))throw Error('Invalid workspace: jobs and profiles must be arrays');if(raw.schemaVersion!=null&&![1,2].includes(raw.schemaVersion))throw Error('Unsupported workspace version');
for(const k of ['sources','repos','logs'])if(raw[k]!=null&&!Array.isArray(raw[k]))throw Error('Invalid '+k);
const check=(items,label)=>{const ids=new Set();for(const x of items){if(!obj(x))throw Error('Invalid '+label+' record');if((strict&&!str(x.id))||(str(x.id)&&ids.has(x.id)))throw Error('Missing or duplicate '+label+' ID');if(x.id)ids.add(x.id);}};
check(raw.jobs,'job');check(raw.profiles,'profile');for(const k of ['sources','repos','logs'])check(raw[k]??defaults[k]??[],k);
if(strict){for(const j of raw.jobs){for(const k of JOB_FIELDS)if(j[k]!=null&&typeof j[k]!=='string')throw Error('Invalid job field: '+k);if(j.tasks!=null&&(!obj(j.tasks)||Object.values(j.tasks).some(v=>typeof v!=='boolean')))throw Error('Invalid checklist');if(j.url&&!safeUrl(j.url))throw Error('Unsafe job URL');if(j.deadline&&!validDate(j.deadline))throw Error('Invalid deadline');if(j.importance!=null&&(!Number.isFinite(Number(j.importance))||Number(j.importance)<0||Number(j.importance)>100))throw Error('Invalid interest');for(const [k,vals] of [['level',LEVELS],['mode',MODES],['schedule',SCHEDULES],['status',STATUSES]])if(j[k]&&!vals.includes(j[k]))throw Error('Invalid '+k);}
for(const p of raw.profiles)for(const k of PROFILE_FIELDS)if(p[k]!=null&&typeof p[k]!=='string')throw Error('Invalid profile field: '+k);for(const k of ['sources','repos'])for(const r of raw[k]??[])if(r.url&&!safeUrl(r.url))throw Error('Unsafe '+k+' URL');}
const d={schemaVersion:2,revision:Number.isSafeInteger(raw.revision)&&raw.revision>=0?raw.revision:0,jobs:raw.jobs.map(normalizeJob),profiles:raw.profiles.map(normalizeProfile),sources:(raw.sources??defaults.sources??[]).map(r=>({...cleanRecord(r,['name','url','type','note']),url:safeUrl(r.url)})),repos:(raw.repos??defaults.repos??[]).map(r=>({...cleanRecord(r,['name','url','purpose','status']),url:safeUrl(r.url)})),logs:(raw.logs??[]).map(r=>cleanRecord(r,['date','text'])).slice(0,400),lang:raw.lang==='en'?'en':'vi',prefs:normalizePrefs(raw.prefs),lastBackup:str(raw.lastBackup)};
for(const j of d.jobs)if(j.profileId&&!d.profiles.some(p=>p.id===j.profileId))j.profileId='';
return d}
const words=s=>str(s).normalize('NFKC').toLowerCase().split(/[,;\n]+/).map(x=>x.trim()).filter(Boolean);
function scoreJob(j,p,now=new Date()){const required=skillSet(j.skills),sk=skillSet(p?.skills),matches=[],missing=[],proved=[];for(const x of required){if(sk.includes(x)){matches.push(x);if(hasEvidence(p?.evidence,x))proved.push(x)}else missing.push(x)}
const skill=required.length?Math.round(100*(proved.length+.6*(matches.length-proved.length))/required.length):50;const target=norm(p?.target),roleText=norm(j.role);const role=target&&roleText?(containsTerm(roleText,target)||containsTerm(target,roleText)?100:55):60;
const level=['Intern','Fresher','Junior'].includes(j.level)?100:j.level==='Unknown'?50:35;const schedule=j.mode==='Remote'?90:j.schedule==='Office hours'?95:j.schedule==='Shift / Flexible'?55:75;
const fit=Math.round(.55*skill+.2*role+.15*level+.1*schedule),days=daysLeft(j.deadline,now),expired=days!==null&&days<0,urgency=days===null?55:expired?0:Math.max(0,100-days*4),priority=expired?0:Math.round(clamp(.65*fit+.2*urgency+.15*clamp(j.importance)));
return {fit,priority,skill,role,level,schedule,urgency,expired,days,confidence:confidenceFor(j,p),matches,missing,proved,profile:p||null}}
function addAudit(d,msg,now=new Date()){if(msg)d.logs=[{id:uid(),date:now.toISOString(),text:msg},...d.logs].slice(0,400);return d}

// Phase 2 — bilingual input and import.
const SKILL_ALIASES={
 'seo':['seo','search engine optimization','tối ưu hóa công cụ tìm kiếm'],
 'sem':['sem','search engine marketing'],
 'google analytics 4':['ga4','google analytics 4'],
 'google analytics':['google analytics'],
 'google ads':['google ads','google adwords','adwords'],
 'meta ads':['meta ads','facebook ads','quảng cáo facebook'],
 'ppc':['ppc','pay per click','pay-per-click'],
 'copywriting':['copywriting','viết quảng cáo'],
 'content writing':['content writing','viết nội dung'],
 'content marketing':['content marketing','tiếp thị nội dung'],
 'social media':['social media','mạng xã hội'],
 'social media management':['social media management','quản lý mạng xã hội'],
 'email marketing':['email marketing','tiếp thị qua email'],
 'market research':['market research','nghiên cứu thị trường'],
 'data analysis':['data analysis','phân tích dữ liệu'],
 'excel':['excel','microsoft excel'],
 'google sheets':['google sheets'],
 'canva':['canva'],
 'adobe photoshop':['photoshop','adobe photoshop'],
 'adobe illustrator':['illustrator','adobe illustrator'],
 'adobe premiere pro':['premiere pro','adobe premiere pro'],
 'capcut':['capcut'],'figma':['figma'],'video editing':['video editing','dựng video','chỉnh sửa video'],
 'graphic design':['graphic design','thiết kế đồ họa'],'creative writing':['creative writing','viết sáng tạo'],
 'crm':['crm','customer relationship management'],'wordpress':['wordpress'],'html':['html'],
 'javascript':['javascript','js'],'java':['java'],'python':['python'],'sql':['sql'],
 'english':['english','tiếng anh'],'communication':['communication','giao tiếp'],
 'teamwork':['teamwork','làm việc nhóm'],'project management':['project management','quản lý dự án'],
 'ai tools':['ai tools','công cụ ai'],'chatgpt':['chatgpt'],'tiktok ads':['tiktok ads'],
 'performance marketing':['performance marketing'],'brand strategy':['brand strategy','chiến lược thương hiệu'],
 'google search console':['google search console','gsc'],'content strategy':['content strategy','chiến lược nội dung'],
 'storytelling':['storytelling'],'capability presentation':['presentation skills','kỹ năng thuyết trình']
};
const aliasIndex=new Map(Object.entries(SKILL_ALIASES).flatMap(([key,aliases])=>[key,...aliases].map(x=>[x,key])));const termCache=new Map();
const norm=s=>str(s).normalize('NFKC').toLowerCase().replace(/\s+/g,' ').trim();
const rxEscape=s=>s.replace(/[.*+?^$(){}|[\]\\]/g,'\\$&');
function containsTerm(text,term){if(!term)return false;let r=termCache.get(term);if(!r){r=new RegExp('(?:^|[^\\p{L}\\p{N}])'+rxEscape(term)+'(?=$|[^\\p{L}\\p{N}])','iu');if(termCache.size>=256)termCache.clear();termCache.set(term,r)}return r.test(text)}
function canonicalSkill(s){const n=norm(s);return aliasIndex.get(n)||n}
function extractSkills(text){const n=norm(text),hits=[];for(const [k,aliases] of Object.entries(SKILL_ALIASES)){if(aliases.some(a=>containsTerm(n,a)))hits.push(k)}if(hits.includes('google analytics 4'))return hits.filter(x=>x!=='google analytics'||/\bgoogle analytics\b(?!\s*4)/i.test(n));return hits}
function canonicalUrl(raw){const safe=safeUrl(raw);if(!safe)return '';const u=new URL(safe);u.hash='';for(const key of [...u.searchParams.keys()])if(/^utm_/i.test(key)||['fbclid','gclid','trk'].includes(key))u.searchParams.delete(key);u.searchParams.sort();return u.href}
function sourceFor(raw){const url=safeUrl(raw);if(!url)return '';const h=new URL(url).hostname.toLowerCase();const map=[['linkedin.com','LinkedIn Jobs'],['topcv.vn','TopCV'],['vietnamworks.com','VietnamWorks'],['glints.com','Glints'],['ybox.vn','YBOX'],['wellfound.com','Wellfound']];return map.find(([d])=>h===d||h.endsWith('.'+d))?.[1]||h}
function parseDeadline(text){const s=str(text);let m=s.match(/(?:^|\D)(\d{4})[-\/](\d{1,2})[-\/](\d{1,2})(?!\d)/);if(m)return validDate([m[1],m[2].padStart(2,'0'),m[3].padStart(2,'0')].join('-'));m=s.match(/(?:^|\D)(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{4})(?!\d)/);if(m)return validDate([m[3],m[2].padStart(2,'0'),m[1].padStart(2,'0')].join('-'));return ''}
function parseJD(text,rawUrl=''){const raw=str(text),lines=raw.split(/\r?\n/).map(s=>s.trim()).filter(Boolean),origins={},job={description:raw,url:canonicalUrl(rawUrl),company:'',role:'',level:'Unknown',mode:'Unknown',schedule:'Unknown',location:'',salary:'',deadline:'',skills:'',source:''};
const set=(k,v,o='detected')=>{if(v){job[k]=v;origins[k]=o}};
const label=(pattern)=>{for(const l of lines){const m=l.match(pattern);if(m?.[1]?.trim())return m[1].trim()}return ''};
set('company',label(/^(?:company(?: name)?|employer|công ty|doanh nghiệp|nhà tuyển dụng)\s*[:：-]\s*(.+)$/iu));
set('role',label(/^(?:job title|position|role|vị trí(?: tuyển dụng)?|chức danh)\s*[:：-]\s*(.+)$/iu));
if(!job.role){const head=lines.slice(0,5).find(l=>l.length<=110&&/^(?:tuyển(?: dụng)?\s+)?(?:.*\b(?:intern|fresher|junior|specialist|executive|manager|assistant|marketing|copywriter|designer|content creator)\b|.*(?:thực tập sinh|nhân viên|chuyên viên|trợ lý))/iu.test(l)&&!/[.!?]$/.test(l)&&!/(?:company|công ty|requirements|yêu cầu|benefits|quyền lợi)\s*[:：]/iu.test(l));set('role',head?.replace(/^tuyển(?: dụng)?\s+/iu,''),'inferred')}
const lvl=label(/^(?:level|seniority|cấp bậc)\s*[:：-]\s*(.+)$/iu)||job.role;
const lev=[[/\bintern(?:ship)?\b|thực tập/iu,'Intern'],[/\bfresher\b|mới tốt nghiệp/iu,'Fresher'],[/\bjunior\b/iu,'Junior'],[/\bsenior\b|trưởng nhóm/iu,'Senior'],[/\bmid(?:-level)?\b/iu,'Mid']].filter(([r])=>r.test(lvl));if(lev.length===1)set('level',lev[0][1]);
const modeLine=label(/^(?:work arrangement|work mode|work type|working model|hình thức(?: làm việc)?|chế độ làm việc)\s*[:：-]\s*(.+)$/iu);
const modeText=modeLine&&!/(?:not remote|no remote|remote not|không (?:làm việc )?từ xa|không remote)/iu.test(modeLine)?modeLine:modeLine?'':lines.filter(l=>/remote|hybrid|on[- ]?site|từ xa|tại văn phòng|kết hợp/iu.test(l)&&!/not remote|no remote|không (?:làm việc )?từ xa|không remote/iu.test(l)).join('\n');
const modes=[[/\bremote\b|từ xa/iu,'Remote'],[/\bhybrid\b|làm việc kết hợp/iu,'Hybrid'],[/\bon[- ]?site\b|tại văn phòng/iu,'Onsite']].filter(([r])=>r.test(modeText));if(modes.length===1)set('mode',modes[0][1],modeLine?'detected':'inferred');
const scheduleLine=label(/^(?:schedule|working hours|work hours|giờ làm(?: việc)?|thời gian làm việc)\s*[:：-]\s*(.+)$/iu);const sched=scheduleLine||raw;
const sch=[[/office hours|giờ hành chính/iu,'Office hours'],[/shift|flexible|theo ca|linh hoạt/iu,'Shift / Flexible']].filter(([r])=>r.test(sched));if(sch.length===1)set('schedule',sch[0][1],scheduleLine?'detected':'inferred');
set('location',label(/^(?:location|workplace|address|địa điểm(?: làm việc)?|địa chỉ)\s*[:：-]\s*(.+)$/iu));
set('salary',label(/^(?:salary|compensation|pay|lương|mức lương|thu nhập|phụ cấp)\s*[:：-]\s*(.+)$/iu));
const deadLine=lines.find(l=>/deadline|closing date|apply by|hạn(?: nộp| ứng tuyển| chót)|hết hạn/iu.test(l));set('deadline',parseDeadline(deadLine));
const skillLine=label(/^(?:required skills|skills|kỹ năng(?: yêu cầu)?)\s*[:：-]\s*(.+)$/iu);
const detected=skillLine?words(skillLine).filter(s=>!/(?:\bno\b|\bnot required\b|không yêu cầu)/iu.test(s)).map(canonicalSkill):extractSkills(lines.filter(l=>!/(?:\bno\b.*\brequired\b|\bnot required\b|không yêu cầu)/iu.test(l)).join('\n'));
set('skills',[...new Set(detected)].join(', '),skillLine?'detected':'inferred');
if(job.url){origins.url='user-confirmed';set('source',sourceFor(job.url))}
return {...job,origins};
}
function duplicateJob(j,existing){const url=canonicalUrl(j.url),desc=norm(j.description);return existing.find(x=>x.id!==j.id&&((url&&canonicalUrl(x.url)===url)||(desc.length>=30&&desc===norm(x.description)&&(!j.role||!x.role||norm(x.role)===norm(j.role)))))||null}
const CSV_FIELDS=['company','role','level','mode','schedule','location','url','source','salary','deadline','skills','description','status','notes'];
function parseCSV(text){let rows=[],row=[],v='',quoted=false,closed=false;const t=str(text).replace(/^\uFEFF/,'');const cell=()=>{row.push(v);v='';closed=false};const end=()=>{cell();if(row.some(x=>x!==''))rows.push(row);row=[]};for(let i=0;i<t.length;i++){const c=t[i];if(quoted){if(c==='"'){if(t[i+1]==='"'){v+='"';i++}else{quoted=false;closed=true}}else v+=c;continue}if(c===','){cell();continue}if(c==='\r'||c==='\n'){if(c==='\r'&&t[i+1]==='\n')i++;end();continue}if(closed)throw Error('Invalid CSV after closing quote');if(c==='"'){if(v)throw Error('Unexpected CSV quote');quoted=true}else v+=c}if(quoted)throw Error('Unclosed CSV quote');end();return rows}
function prepareCSV(text,existing=[]){const rows=parseCSV(text);if(!rows.length)throw Error('Empty CSV');const head=rows.shift().map(x=>norm(x));if(!head.includes('role'))throw Error('CSV needs role column');if(new Set(head).size!==head.length)throw Error('Duplicate CSV header');const jobs=[],duplicates=[],errors=[];rows.forEach((row,i)=>{try{if(row.length!==head.length)throw Error('Column count mismatch');const raw={};head.forEach((k,n)=>{if(CSV_FIELDS.includes(k))raw[k]=row[n]});if(!raw.role?.trim())throw Error('Missing role');if(raw.url&&!safeUrl(raw.url))throw Error('Invalid URL');if(raw.deadline&&!validDate(raw.deadline))throw Error('Invalid deadline; use YYYY-MM-DD');for(const [k,v] of [['level',LEVELS],['mode',MODES],['schedule',SCHEDULES],['status',STATUSES]])if(raw[k]&&!v.includes(raw[k]))throw Error('Invalid '+k);const parsed=parseJD(raw.description,raw.url);const merged={...parsed,...Object.fromEntries(Object.entries(raw).filter(([,v])=>v.trim()!==''))};merged.source=merged.source||sourceFor(merged.url);const j=normalizeJob({...merged,id:uid()});if(duplicateJob(j,[...existing,...jobs]))duplicates.push(i+2);else jobs.push(j)}catch(e){errors.push({row:i+2,error:e.message})}});return {jobs,duplicates,errors,total:rows.length}}


function skillSet(text){return [...new Set(words(text).map(canonicalSkill).filter(Boolean))]}
function skillTerms(k){return [...new Set([k,...(Object.hasOwn(SKILL_ALIASES,k)?SKILL_ALIASES[k]:[])])]}
function hasEvidence(text,skill){const aliases=skillTerms(skill);return str(text).split(/[\n;.!?]+/).some(raw=>{const s=norm(raw);if(!aliases.some(a=>containsTerm(s,a)))return false;if(/(?:\b(?:no|not|never|without|lack(?:ing)?|learning only|unfamiliar|beginner only)\b|chưa|không có|không biết|thiếu kinh nghiệm|đang học)/iu.test(s))return false;let rest=s;for(const a of aliases)rest=rest.replace(new RegExp('(?:^|[^\\p{L}\\p{N}])'+rxEscape(a)+'(?=$|[^\\p{L}\\p{N}])','giu'),' ');return /\b(?:built|create[ds]?|develop(?:ed)?|design(?:ed)?|manage[ds]?|optimiz\w*|improv\w*|produc\w*|completed|implemented|led|wrote|published|used|project|portfolio|campaign|report|case study|certificate|certified|experience|internship|audit|research|analysis|dashboard)\b|đã |thực hiện|triển khai|xây dựng|thiết kế|quản lý|tối ưu|chiến dịch|dự án|báo cáo|chứng chỉ|nghiên cứu|phân tích|viết |phát triển|tăng |giảm |kết quả/iu.test(rest)||/\d+\s*(?:years?|months?|articles?|posts?|reports?|projects?|%|năm|tháng|bài|dự án)/iu.test(rest)})}
function confidenceFor(j,p){const a=[j.role,j.company,j.description,skillSet(j.skills).length,j.level&&j.level!=='Unknown',j.mode&&j.mode!=='Unknown',j.deadline||j.url],b=[p?.target,skillSet(p?.skills).length,p?.evidence,p?.cv||p?.portfolio];return Math.round(60*a.filter(Boolean).length/a.length+40*b.filter(Boolean).length/b.length)}
function recommendProfile(j,profiles,now=new Date()){return profiles.map(p=>({...scoreJob(j,p,now),profile:p})).sort((a,b)=>b.fit-a.fit||b.confidence-a.confidence||b.proved.length-a.proved.length||str(a.profile.id).localeCompare(str(b.profile.id)))}
function coverBasis(j,p,lang){const s=JSON.stringify([j.company,j.role,j.skills,j.description,p?.id,p?.name,p?.target,p?.skills,p?.evidence,p?.cv,p?.portfolio,lang]);let h=2166136261;for(let i=0;i<s.length;i++)h=Math.imul(h^s.charCodeAt(i),16777619);return (h>>>0).toString(36)}
function coverDraft(j,p,lang='vi'){const s=scoreJob(j,p),vi=lang==='vi',role=j.role||(vi?'[Vị trí]':'[Role]'),company=j.company||(vi?'bộ phận tuyển dụng':'Hiring Team');const target=p?.target?(vi?'Định hướng nghề nghiệp của tôi là ':'My career focus is ')+p.target+'.':'';const claims=s.proved.length?(vi?'Các kỹ năng liên quan được đề cập trong hồ sơ của tôi gồm: ':'Relevant skills referenced in my profile evidence include: ')+s.proved.join(', ')+'.':'';const artifact=p?.cv||p?.portfolio?(vi?'Tôi sẵn sàng cung cấp CV và các tài liệu liên quan để anh/chị xem xét.':'I would be glad to share my CV and relevant work for review.'):'';
return [vi?'Kính gửi '+company+',':'Dear '+company+',',vi?'Tôi quan tâm đến vị trí '+role+' và mong muốn trao đổi thêm về các yêu cầu của công việc.':'I am interested in the '+role+' position and would welcome a discussion about its requirements.',[target,claims,artifact].filter(Boolean).join(' '),vi?'Cảm ơn anh/chị đã dành thời gian xem xét.':'Thank you for your time and consideration.',vi?'Trân trọng,\nAltair':'Best regards,\nAltair'].filter(Boolean).join('\n\n')}
function applyCoverIfEmpty(j,p,lang){if(!j.cover&&!j.coverAutoDisabled&&j.role&&p){j.cover=coverDraft(j,p,lang);j.coverBasis=coverBasis(j,p,lang);return true}return false}
function coverStale(j,p,lang){return Boolean(j.cover&&j.coverBasis!==coverBasis(j,p,lang))}


const ACTIVE=['Unreviewed','Shortlisted','Preparing'];
function isApplicationOpen(j){return ACTIVE.includes(j.status)}
function transitionStatus(j,status,now=new Date()){if(!STATUSES.includes(status))throw Error('Invalid status');if(j.status===status)return false;j.status=status;j.statusChangedAt=now.toISOString();if(status==='Applied'&&!j.appliedAt)j.appliedAt=j.statusChangedAt;return true}
function suggestedStatus(j,s){if(j.status==='Unreviewed'&&s.profile&&s.confidence>=60&&s.fit>=65&&!s.expired)return 'Shortlisted';if(j.status==='Shortlisted'&&j.tasks?.research&&j.tasks?.cv&&!s.expired)return 'Preparing';if(j.status==='Preparing'&&['research','cv','proof','cover','apply'].every(k=>j.tasks?.[k])&&!s.expired)return 'Applied';return ''}
function nextActions(jobs,scoreFn,now=new Date()){const out=[];for(const j of jobs){if(['Offer','Rejected'].includes(j.status))continue;const s=scoreFn(j),push=(type,rank)=>out.push({id:j.id,type,rank,days:s.days});if(isApplicationOpen(j)&&s.expired){push('expired',100);continue}if(isApplicationOpen(j)&&s.days!==null&&s.days>=0&&s.days<=3)push('deadline',95-s.days);if(isApplicationOpen(j)&&s.confidence<50)push('verify',75);const step=suggestedStatus(j,s);if(step)push('suggest:'+step,65);if(j.status==='Applied'&&j.appliedAt&&Number.isFinite(Date.parse(j.appliedAt))&&(now-Date.parse(j.appliedAt))/86400000>=7)push('followup',60);if(j.status==='Interview')push('interview',85);if(j.status==='Preparing'&&!j.tasks?.cover)push('cover',55)}return out.sort((a,b)=>b.rank-a.rank||a.id.localeCompare(b.id))}
function sourceSearchLink(source,profile){const url=safeUrl(source?.url);if(!url)return '';const q='site:'+new URL(url).hostname+' '+(str(profile?.target).trim()||'marketing')+' (intern OR fresher OR junior)';const target=new URL('https://www.google.com/search');target.searchParams.set('q',q);return target.href}
function githubRepoUrl(raw){const safe=safeUrl(raw);if(!safe)return '';const u=new URL(safe);if(u.hostname.toLowerCase()!=='github.com')return '';const p=u.pathname.split('/').filter(Boolean);if(p.length<2||!p.slice(0,2).every(x=>/^[a-zA-Z0-9_.-]+$/.test(x)))return '';return 'https://github.com/'+p[0].toLowerCase()+'/'+p[1].replace(/\.git$/i,'').toLowerCase()}
function csvSafeCell(x){const s=str(x);return '"'+(/^[\s\uFEFF]*[=+\-@]/.test(s)||/^[\t\r\n]/.test(s)?"'"+s:s).replace(/"/g,'""')+'"'}


function normalizePrefs(raw){const p=obj(raw)?raw:{},out={};for(const [k,vals] of [['status',['All',...STATUSES]],['mode',['All',...MODES]],['level',['All',...LEVELS]],['schedule',['All',...SCHEDULES]],['deadline',['All','Open','Due soon','Expired','No deadline']],['sort',['Priority','Fit','Newest','Deadline']]])out[k]=vals.includes(p[k])?p[k]:k==='sort'?'Priority':'All';out.query=str(p.query).slice(0,500);out.sourceProfile=str(p.sourceProfile);return out}
function readRevision(raw){if(!raw)return 0;try{const v=JSON.parse(raw)?.revision;return Number.isSafeInteger(v)&&v>=0?v:0}catch{return 0}}
function snapshotEligible(raw,maxBytes=1024*1024){return typeof raw==='string'&&raw.length>0&&raw.length*2<=maxBytes}
function backupSummary(d){return {jobs:d.jobs.length,profiles:d.profiles.length,sources:d.sources.length,repos:d.repos.length,logs:d.logs.length}}

return {STATUSES,LEVELS,MODES,SCHEDULES,JOB_FIELDS,PROFILE_FIELDS,uid,clamp,safeUrl,validDate,localDate,daysLeft,normalizeJob,normalizeProfile,normalizeWorkspace,words,scoreJob,addAudit,SKILL_ALIASES,canonicalSkill,containsTerm,extractSkills,canonicalUrl,sourceFor,parseJD,duplicateJob,parseCSV,prepareCSV,CSV_FIELDS,skillSet,hasEvidence,confidenceFor,recommendProfile,coverBasis,coverDraft,applyCoverIfEmpty,coverStale,isApplicationOpen,transitionStatus,suggestedStatus,nextActions,sourceSearchLink,githubRepoUrl,csvSafeCell,normalizePrefs,readRevision,snapshotEligible,backupSummary};
});
