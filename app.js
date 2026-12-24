(function(global){
'use strict';
const BUTTON_DEFS=[
 ['menu','المنيو الإلكتروني'],['whatsapp','واتساب'],['call','اتصال'],['facebook','فيسبوك'],
 ['instagram','إنستجرام'],['location','اللوكيشن'],['review','تقييم Google'],['instapay','InstaPay'],
 ['wallet','نسخ رقم المحفظة'],['order_status','متابعة الطلب']];
const TEMPLATES={restaurant:'مطعم',cafe:'كافيه',shop:'محل',library:'مكتبة',clinic:'عيادة',salon:'صالون',company:'شركة',personal:'صفحة شخصية'};
function slugify(v){return String(v||'').trim().toLowerCase().replace(/[^a-z0-9-]+/g,'-').replace(/-+/g,'-').replace(/^-|-$/g,'').slice(0,50)}
function validSlug(v){return /^[a-z0-9][a-z0-9-]{1,48}[a-z0-9]$/.test(v)}
function publicBase(){const c=global.LINK_PLATFORM_CONFIG||{};if(c.publicBaseUrl)return c.publicBaseUrl.replace(/\/$/,'')+'/';
 if(typeof location!=='undefined'){const p=location.pathname.replace(/[^/]*$/,'');return location.origin+p}return ''}
function stableProfileUrl(slug,base){return (base||publicBase())+'profile.html?slug='+encodeURIComponent(slugify(slug))}
function defaultButtons(){return BUTTON_DEFS.map(([key,label])=>({key,label,visible:true}))}
function moveButton(buttons,index,dir){const a=buttons.slice();const j=index+dir;if(index<0||j<0||index>=a.length||j>=a.length)return a;[a[index],a[j]]=[a[j],a[index]];return a}
function demoProfile(){return{slug:'demo',business_name:'صفحة تجريبية — Demo',template:'shop',plan:'pro',status:'active',
 colors:{primary:'#0e7c3e',accent:'#c9a227',bg:'#f4faf2'},logo_url:'',
 data:{tagline:'دي صفحة تجريبية لعرض الشكل فقط، مش بيانات عميل حقيقي.',whatsapp:'',call:'',menu:'',facebook:'',instagram:'',location:'',review:'',instapay:'',wallet:'',address:'',hours:'',order_status:''},
 buttons:defaultButtons().map(b=>({...b,visible:['menu','whatsapp','location','review'].includes(b.key)}))}}
function esc(v){return String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))}
function safeUrl(v){v=String(v||'').trim();if(!v)return'';if(/^https?:\/\//i.test(v)||/^tel:/i.test(v))return v;return'https://'+v}
function digits(v){return String(v||'').replace(/\D/g,'')}
function waLink(phone){let d=digits(phone);if(d.startsWith('0'))d='20'+d.slice(1);return d?'https://wa.me/'+d:''}
async function rpc(name,args){const c=global.LINK_PLATFORM_CONFIG||{};if(!c.supabaseUrl||!c.supabaseAnonKey)throw new Error('Supabase غير مضبوط');
 const r=await fetch(c.supabaseUrl+'/rest/v1/rpc/'+name,{method:'POST',headers:{apikey:c.supabaseAnonKey,Authorization:'Bearer '+c.supabaseAnonKey,'Content-Type':'application/json'},body:JSON.stringify(args||{})});
 const t=await r.text();let data=null;try{data=t?JSON.parse(t):null}catch(e){data=t}
 if(!r.ok)throw new Error((data&&data.message)||('HTTP '+r.status));return data}
const LS='linkplatform_v1_';
function localProfiles(){try{return JSON.parse(localStorage.getItem(LS+'profiles')||'{}')}catch(e){return{}}}
function saveLocalProfile(p,password){const all=localProfiles();const old=all[p.slug];
 if(old&&password&&old._demoPassword&&old._demoPassword!==password)throw new Error('كلمة سر التعديل غير صحيحة');
 all[p.slug]={...p,_demoPassword:password||old?._demoPassword||''};localStorage.setItem(LS+'profiles',JSON.stringify(all));return p}
function localProfile(slug){const p=localProfiles()[slug];if(!p)return null;const{_demoPassword,...pub}=p;return pub}
function localEvent(slug,type,key){const k=LS+'events';const a=JSON.parse(localStorage.getItem(k)||'[]');a.push({slug,type,key,at:Date.now()});localStorage.setItem(k,JSON.stringify(a.slice(-5000)))}
function localStats(slug){const a=JSON.parse(localStorage.getItem(LS+'events')||'[]').filter(e=>e.slug===slug);
 const by={};a.filter(e=>e.type==='click'&&e.key).forEach(e=>by[e.key]=(by[e.key]||0)+1);
 return{views:a.filter(e=>e.type==='view').length,clicks:a.filter(e=>e.type==='click').length,by_button:by}}
function renderQr(el,url){if(!el)return;const qr=global.qrcode(0,'M');qr.addData(url);qr.make();el.innerHTML=qr.createSvgTag({cellSize:8,margin:24,scalable:true});el.dataset.qrUrl=url}
function downloadQrPng(url,filename){const qr=global.qrcode(0,'M');qr.addData(url);qr.make();const n=qr.getModuleCount(),cell=16,margin=64,size=n*cell+margin*2;
 const c=document.createElement('canvas');c.width=c.height=size;const x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,size,size);x.fillStyle='#000';
 for(let r=0;r<n;r++)for(let col=0;col<n;col++)if(qr.isDark(r,col))x.fillRect(margin+col*cell,margin+r*cell,cell,cell);
 const a=document.createElement('a');a.href=c.toDataURL('image/png');a.download=filename||'qr.png';a.click()}
function downloadQrSvg(url,filename){const qr=global.qrcode(0,'M');qr.addData(url);qr.make();
 const blob=new Blob([qr.createSvgTag({cellSize:16,margin:64,scalable:true})],{type:'image/svg+xml'});
 const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=filename||'qr.svg';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)}
global.LinkPlatform={BUTTON_DEFS,TEMPLATES,slugify,validSlug,stableProfileUrl,defaultButtons,moveButton,demoProfile,esc,safeUrl,digits,waLink,rpc,saveLocalProfile,localProfile,localEvent,localStats,renderQr,downloadQrPng,downloadQrSvg};
if(typeof module!=='undefined'&&module.exports)module.exports=global.LinkPlatform;
})(typeof window!=='undefined'?window:globalThis);
