import type {SharedSource,WindowFrame,AISession,Device,Entry} from './useRelay';
import type { Step } from './changes';
export type RelayMessage =
 | {type:'ready';protocolVersion:1;heartbeat?:boolean;inputInterval?:number;features?:string[]}
 | {type:'pong'}
 | {type:'devices';devices:Device[]}
 | {type:'preview';deviceId:string;sourceId:string;jpeg?:string;text?:string}
 | {type:'sources';sources:SharedSource[]}
 | {type:'subscribed';deviceId:string;sourceId:string}
 | ({type:'frame'} & WindowFrame)
 | {type:'screen';sourceId:string;text:string;sessions?:AISession[];messages?:Entry[]}
 | {type:'screen.changes';sourceId:string;steps:Step[]}
 | {type:'source.closed'}
 | {type:'result';requestId:string;ok:boolean;error?:string;text?:string;retry?:boolean;openedSourceId?:string};
const text=(value:unknown,max:number,min=1):value is string=>typeof value==='string'&&value.length>=min&&value.length<=max;
const integer=(value:unknown,min:number,max:number):value is number=>typeof value==='number'&&Number.isSafeInteger(value)&&value>=min&&value<=max;
const object=(value:unknown)=>value!==null&&typeof value==='object'&&!Array.isArray(value)?value as Record<string,unknown>:null;
const optional=(value:unknown,check:(value:unknown)=>boolean)=>value===undefined||check(value);
const list=(value:unknown,max:number,check:(value:unknown)=>boolean)=>Array.isArray(value)&&value.length<=max&&value.every(check);
const picture=(value:unknown)=>text(value,1_000_000)&&/^\/9j\/[A-Za-z0-9+/]*={0,2}$/.test(value);
function about(value:unknown){const a=object(value);return !!a&&optional(a.text,value=>text(value,1_000,0))&&optional(a.preview,value=>text(value,4_000,0));}
function question(value:unknown){const q=object(value);return !!q&&text(q.id,500)&&text(q.question,500)&&list(q.options,8,option=>text(option,200))&&optional(q.many,many=>typeof many==='boolean')&&optional(q.full,full=>text(full,4_000))&&optional(q.about,value=>list(value,8,about));}
function waiting(value:unknown){const w=object(value);return !!w&&text(w.id,100)&&(w.kind==='approval'||(w.kind==='question'&&list(w.questions,6,question)))&&text(w.title,200)&&optional(w.detail,detail=>text(detail,2_000,0));}
function entry(value:unknown){const e=object(value);return !!e&&(e.who==='you'||e.who==='assistant'||e.who==='step')&&text(e.text,20_000,0)&&optional(e.detail,detail=>text(detail,8_000,0));}
function device(value:unknown){const d=object(value);return !!d&&text(d.id,100)&&text(d.name,80)&&typeof d.online==='boolean'&&(d.lastSeen===undefined||d.lastSeen===null||integer(d.lastSeen,0,Number.MAX_SAFE_INTEGER));}
const status=(value:unknown)=>value==='working'||value==='ready';
function session(value:unknown){const s=object(value);return !!s&&(s.provider==='codex'||s.provider==='claude')&&text(s.id,100)&&text(s.name,160)&&optional(s.status,status)&&optional(s.openIn,value=>text(value,40));}
function setting(value:unknown){const s=object(value);return !!s&&(s.id==='permissions'||s.id==='model'||s.id==='effort')&&optional(s.value,value=>text(value,100))&&list(s.options,40,value=>{const o=object(value);return !!o&&text(o.value,100)&&text(o.label,100)&&optional(o.about,about=>text(about,300,0));});}
function source(value:unknown){const s=object(value);return !!s&&text(s.id,100)&&text(s.deviceId,100)&&text(s.name,160)&&text(s.deviceName,80)&&(s.kind==='window'||s.kind==='terminal'||s.kind==='chat')&&typeof s.interactive==='boolean'&&(s.keepUnlocked===undefined||typeof s.keepUnlocked==='boolean')&&(s.aiWorkspace===undefined||typeof s.aiWorkspace==='boolean')&&(s.workspaceId===undefined||text(s.workspaceId,100))&&(s.sessionId===undefined||text(s.sessionId,100))&&(s.provider===undefined||s.provider==='codex'||s.provider==='claude')&&optional(s.status,status)&&optional(s.openIn,value=>text(value,40))&&optional(s.waiting,value=>list(value,5,waiting))&&optional(s.settings,value=>list(value,3,setting))&&optional(s.dictation,value=>integer(value,0,100))&&optional(s.away,value=>typeof value==='boolean');}
export function readRelayMessage(raw:string):RelayMessage {
 if(typeof raw!=='string')throw new Error('Relay messages must be text');
 const value:unknown=JSON.parse(raw),m=object(value);
 if(!m)throw new Error('Invalid relay message');
 let valid=false;
 switch(m.type){
  case 'ready':valid=m.protocolVersion===1&&(m.heartbeat===undefined||typeof m.heartbeat==='boolean')&&(m.inputInterval===undefined||integer(m.inputInterval,0,1000))&&optional(m.features,value=>list(value,50,name=>text(name,50)));break;
  case 'pong':valid=true;break;
  case 'devices':valid=list(m.devices,1000,device);break;
  case 'preview':valid=text(m.sourceId,100)&&text(m.deviceId,100)&&optional(m.jpeg,picture)&&optional(m.text,value=>text(value,1_000,0));break;
  case 'sources':valid=Array.isArray(m.sources)&&m.sources.every(source);break;
  case 'subscribed':valid=text(m.sourceId,100)&&text(m.deviceId,100);break;
  case 'source.closed':valid=true;break;
  case 'frame':valid=text(m.sourceId,100)&&integer(m.frameId,0,Number.MAX_SAFE_INTEGER)&&integer(m.width,1,4096)&&integer(m.height,1,4096)&&picture(m.jpeg);break;
  case 'screen':valid=text(m.sourceId,100)&&text(m.text,65_536,0)&&(m.sessions===undefined||(Array.isArray(m.sessions)&&m.sessions.length<=256&&m.sessions.every(session)))&&optional(m.messages,value=>list(value,400,entry));break;
  case 'screen.changes':valid=text(m.sourceId,100)&&list(m.steps,20_000,step=>typeof step==='string'||(Array.isArray(step)&&step.length===2&&step.every(value=>integer(value,0,1_100_000))));break;
  case 'result':valid=text(m.requestId,100)&&typeof m.ok==='boolean'&&(m.error===undefined||text(m.error,200,0))&&optional(m.text,value=>text(value,8_000,0))&&optional(m.retry,value=>typeof value==='boolean')&&(m.openedSourceId===undefined||text(m.openedSourceId,100));break;
 }
 if(!valid)throw new Error('Invalid or unsupported relay message');
 return value as RelayMessage;
}
