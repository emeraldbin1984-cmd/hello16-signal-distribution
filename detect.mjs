import fs from 'node:fs';
const env=process.env;
async function get(path,local=false){
 const headers={'User-Agent':'hello16-signal-ci','Accept':'application/vnd.github+json'};
 headers.Authorization='Bearer '+env.GH_TOKEN;
 const res=await fetch('https://api.github.com/repos/'+(local?env.GITHUB_REPOSITORY:'signalapp/Signal-Desktop')+'/'+path,{headers,redirect:'error',signal:AbortSignal.timeout(15000)});
 if(!res.ok)throw Error('GitHub release/history query failed: '+res.status);
 return res.json();
}
const r=await get('releases/latest');
if(r.draft||r.prerelease||!/^v\d+\.\d+\.\d+$/.test(r.tag_name))throw Error('Expected stable Signal version');
const now=new Date(),month=now.toISOString().slice(0,7);
const mac=env.PLATFORM==='mac';
const max=mac?120:300, reserve=mac?40:60;
const history=await get('actions/workflows/'+(mac?'mac':'signal')+'.yml/runs?per_page=100&branch=main',true);
const published=(await get('releases?per_page=30',true)).some(item=>!item.draft&&!item.prerelease&&item.tag_name==='signal-'+(mac?'mac-arm64':'win64')+'-'+r.tag_name);
let count=0,seen=published;
let attempts=0;
for(const run of history.workflow_runs){
 if(String(run.id)===env.GITHUB_RUN_ID)continue;
 if(run.created_at.slice(0,7)!==month && (seen || count>0))break;
 const jobs=await get('actions/runs/'+run.id+'/jobs?filter=all&per_page=100',true);
 for(const job of jobs.jobs){
  if(!/^Build v[0-9]+\.[0-9]+\.[0-9]+$/.test(job.name)||job.conclusion==='skipped')continue;
  // An unassigned runner consumed no compute and ran no compatibility checks.
  if(!job.runner_id && job.steps?.length===0 && ['cancelled','failure','timed_out'].includes(job.conclusion))continue;
  if(job.name==='Build '+r.tag_name){
   if(mac)attempts++;else seen=true;
  }
  if(run.created_at.startsWith(month)){
   const duration=Date.parse(job.completed_at)-Date.parse(job.started_at);
   count+=Number.isFinite(duration)&&duration>0 ? Math.ceil(duration/60000) : reserve;
  }
 }
 if(run.created_at.slice(0,7)!==month && jobs.jobs.some(j=>j.name.startsWith('Build v')))break;
}
if(mac&&!published&&attempts>=3)seen=true;
const note=count+reserve>max?'Monthly build cap reached':seen&&env.FORCE!=='true'?'Published or retry limit reached.':'Build requested';
console.log(r.tag_name,note,'Used minutes / ceiling:',count,max);
fs.appendFileSync(env.GITHUB_STEP_SUMMARY,'Signal '+r.tag_name+' — '+note+'\n');
if(count+reserve<=max&&(!seen||env.FORCE==='true'))fs.appendFileSync(env.GITHUB_OUTPUT,'tag='+r.tag_name+'\n');

