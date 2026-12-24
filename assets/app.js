(function(global){
'use strict';
const BUTTON_DEFS=[
 ['menu','شوف المنيو'],['whatsapp','واتساب'],['call','اتصال'],['facebook','فيسبوك'],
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
function isoDay(offsetDays){const d=new Date();d.setDate(d.getDate()+(offsetDays||0));return d.toISOString().slice(0,10)}
function demoProfile(){return{slug:'demo',business_name:'صفحة تجريبية — Demo',template:'shop',plan:'pro',status:'active',
 colors:{primary:'#0e7c3e',accent:'#c9a227',bg:'#f4faf2'},logo_url:'',
 data:{tagline:'دي صفحة تجريبية لعرض الشكل فقط، مش بيانات عميل حقيقي.',tagline_en:'A demo page showing the layout only — not a real client.',
 whatsapp:'',call:'',menu:'',facebook:'',instagram:'',location:'',review:'',instapay:'',wallet:'',address:'',hours:'',order_status:'',
 status_enabled:true,appointment_enabled:true,currency:'EGP',
 appointment_services:[{name:'استشارة',name_en:'Consultation'},{name:'حجز خدمة',name_en:'Service booking'}],
 branches:[{id:'main',name:'الفرع الرئيسي',name_en:'Main branch',address:'عنوان تجريبي',hours:'يوميًا 10 صباحًا – 10 مساءً'},
           {id:'branch-2',name:'فرع تجريبي تاني',name_en:'Second demo branch',address:'عنوان تجريبي آخر',hours:'يوميًا 11 صباحًا – 11 مساءً'}],
 offers:[{id:'demo-offer',title:'عرض تجريبي مؤقت',title_en:'Temporary demo offer',description:'مثال على عرض بيظهر ويختفي حسب التاريخ.',description_en:'An example offer shown only within its dates.',starts_at:isoDay(-1),ends_at:isoDay(14)}],
 catalog:[]},
 buttons:defaultButtons().map(b=>({...b,visible:['menu','whatsapp','location','review','order_status'].includes(b.key)}))}}
function esc(v){return String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))}
function safeUrl(v){v=String(v||'').trim();if(!v)return'';
 if(/^(javascript|data|vbscript):/i.test(v))return'';
 if(/^https?:\/\//i.test(v)||/^tel:/i.test(v)||/^mailto:/i.test(v))return v;
 if(/^[^\s]+\.[^\s]+/.test(v))return'https://'+v;return''}
function safeImageUrl(v){v=String(v||'').trim();if(!v)return'';
 if(/^data:image\/(png|jpe?g|webp|gif|svg\+xml);/i.test(v))return v;return safeUrl(v)}
function digits(v){return String(v||'').replace(/\D/g,'')}
function phoneDigits(v){return String(v||'').replace(/[٠-٩]/g,d=>'٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/[۰-۹]/g,d=>'۰۱۲۳۴۵۶۷۸۹'.indexOf(d)).replace(/\D/g,'')}
function validEgyptianMobile(v){const d=phoneDigits(v);return /^01[0125]\d{8}$/.test(d)||/^201[0125]\d{8}$/.test(d)||/^00201[0125]\d{8}$/.test(d)}
function validWhatsAppPhone(v){const raw=String(v||'').trim();if(validEgyptianMobile(raw))return true;
 if(!/^(\+|00)/.test(raw))return false;let d=phoneDigits(raw);if(d.startsWith('00'))d=d.slice(2);
 if(d.startsWith('20'))return validEgyptianMobile(d);
 return /^[1-9]\d{9,14}$/.test(d)}
function waLink(phone){let d=digits(phone);if(d.startsWith('0'))d='20'+d.slice(1);return d?'https://wa.me/'+d:''}
function waLinkText(phone,text){const base=waLink(phone);return base?base+(text?'?text='+encodeURIComponent(text):''):''}
function telLink(phone){const d=digits(phone);return d?'tel:'+(String(phone).trim().startsWith('+')?'+':'')+d:''}

/* ---------- campaign source (?src=) ---------- */
function cleanSource(v){return String(v||'').trim().toLowerCase().replace(/[^a-z0-9_-]+/g,'-').replace(/^-+|-+$/g,'').slice(0,40)}
function campaignSource(search){
 let src='';
 try{const q=new URLSearchParams(search!=null?search:(typeof location!=='undefined'?location.search:''));
  src=cleanSource(q.get('src')||q.get('utm_source')||q.get('ref')||'')}catch(e){}
 if(!src&&typeof sessionStorage!=='undefined'){try{src=cleanSource(sessionStorage.getItem('hamzat_src')||'')}catch(e){}}
 if(src&&typeof sessionStorage!=='undefined'){try{sessionStorage.setItem('hamzat_src',src)}catch(e){}}
 return src}
function withSource(url,src){if(!url||!src)return url||'';
 return url+(url.includes('?')?'&':'?')+'src='+encodeURIComponent(src)}

/* ---------- language / theme (auto + manual toggle) ---------- */
const PUBLIC_I18N={
 ar:{langName:'العربية',themeAuto:'تلقائي',themeLight:'فاتح',themeDark:'داكن',home:'همزة وصل',terms:'الشروط',privacy:'الخصوصية',
  orderStatus:'متابعة الطلب',monthlyReport:'التقرير الشهري',demoBadge:'Demo — صفحة تجريبية',trialBadge:'نسخة تجريبية',
  trialWatermark:'نسخة تجريبية — همزة وصل',pausedTitle:'الصفحة متوقفة مؤقتًا',
  pausedBody:'أهلًا بيك. الصفحة دي متوقفة مؤقتًا دلوقتي، وهنرجع قريب إن شاء الله. شكرًا لتفهمك.',
  notFoundTitle:'الصفحة غير موجودة أو غير مفعّلة',notFoundBody:'اتأكد من الرابط أو تواصل مع صاحب النشاط.',
  noLinks:'لسه مفيش روابط مفعّلة في الصفحة دي.',qrHint:'امسح QR أو قرّب موبايلك من NFC للوصول لنفس الصفحة دائمًا.',
  branches:'الفروع',chooseBranch:'اختر الفرع',branchPage:'صفحة الفرع',allBranches:'كل الفروع',
  offers:'عروض مؤقتة',offerEnds:'ينتهي في',offerToday:'آخر يوم النهاردة',offerDays:'باقي {n} يوم',orderOffer:'اطلب العرض واتساب',
  catalog:'الكتالوج',orderWhatsApp:'اطلب واتساب',unavailable:'غير متاح حاليًا',priceOnRequest:'السعر عند الطلب',
  selectedTotal:'إجمالي المختار',orderAll:'اطلب المختار كله واتساب',noWhatsApp:'رقم واتساب النشاط غير مضاف في الصفحة دي لسه.',
  appointment:'طلب حجز موعد',apptName:'الاسم',apptPhone:'رقم الموبايل / واتساب',apptService:'الخدمة',apptBranch:'الفرع',
  apptDate:'التاريخ المفضل',apptTime:'الوقت المفضل',apptNotes:'ملاحظات (اختياري)',apptSubmit:'إرسال طلب الحجز',
  apptSending:'جاري إرسال طلب الحجز…',apptSaved:'تم استلام طلب الحجز. النشاط هيتواصل معاك للتأكيد.',
  apptCode:'كود الطلب',apptFailed:'تعذر حفظ طلب الحجز إلكترونيًا دلوقتي. بياناتك لسه موجودة — ابعتها واتساب عشان ما تضيعش.',
  apptWhatsApp:'إرسال طلب الحجز واتساب',apptInvalid:'راجع الاسم ورقم الموبايل والتاريخ قبل الإرسال.',
  reviewGoogle:'قيّمنا على Google ⭐',menu:'شوف المنيو',
  walletCopied:'تم نسخ رقم المحفظة ✓',currency:'جنيه'},
 en:{langName:'English',themeAuto:'Auto',themeLight:'Light',themeDark:'Dark',home:'Hamzat Wasl',terms:'Terms',privacy:'Privacy',
  orderStatus:'Track your order',monthlyReport:'Monthly report',demoBadge:'Demo page',trialBadge:'Trial',
  trialWatermark:'Trial — Hamzat Wasl',pausedTitle:'This page is temporarily paused',
  pausedBody:'Hello, and thanks for stopping by. This page is paused for now and will be back soon.',
  notFoundTitle:'Page not found or not active',notFoundBody:'Check the link or contact the business.',
  noLinks:'No links are active on this page yet.',qrHint:'Scan the QR code or tap NFC to reach this same page, always.',
  branches:'Branches',chooseBranch:'Choose a branch',branchPage:'Branch page',allBranches:'All branches',
  offers:'Limited-time offers',offerEnds:'Ends',offerToday:'Last day today',offerDays:'{n} days left',orderOffer:'Order this offer on WhatsApp',
  catalog:'Catalog',orderWhatsApp:'Order on WhatsApp',unavailable:'Currently unavailable',priceOnRequest:'Price on request',
  selectedTotal:'Selected total',orderAll:'Order selected items on WhatsApp',noWhatsApp:'This business has not added a WhatsApp number yet.',
  appointment:'Book an appointment',apptName:'Name',apptPhone:'Mobile / WhatsApp number',apptService:'Service',apptBranch:'Branch',
  apptDate:'Preferred date',apptTime:'Preferred time',apptNotes:'Notes (optional)',apptSubmit:'Send booking request',
  apptSending:'Sending your booking request…',apptSaved:'Your booking request was received. The business will contact you to confirm.',
  apptCode:'Request code',apptFailed:'We could not save the booking online right now. Your details are still here — send them on WhatsApp so nothing is lost.',
  apptWhatsApp:'Send booking request on WhatsApp',apptInvalid:'Please check your name, mobile number and date before sending.',
  reviewGoogle:'Review us on Google ⭐',menu:'Electronic menu',
  walletCopied:'Wallet number copied ✓',currency:'EGP'}};
const BUTTON_LABELS_EN={menu:'Electronic menu',whatsapp:'WhatsApp',call:'Call us',facebook:'Facebook',instagram:'Instagram',
 location:'Location',review:'Review us on Google ⭐',instapay:'InstaPay',wallet:'Copy wallet number',order_status:'Track your order',
 website:'Website',tiktok:'TikTok',youtube:'YouTube',telegram:'Telegram',email:'Email'};
function t(lang,key){const d=PUBLIC_I18N[lang]||PUBLIC_I18N.ar;return d[key]||PUBLIC_I18N.ar[key]||key}
function storedPref(key){try{return localStorage.getItem(key)||''}catch(e){return''}}
function savePref(key,val){try{localStorage.setItem(key,val)}catch(e){}}
function resolveLang(search){let lang='';
 try{lang=new URLSearchParams(search!=null?search:(typeof location!=='undefined'?location.search:'')).get('lang')||''}catch(e){}
 lang=String(lang||storedPref('hamzat_lang')||'ar').toLowerCase();
 return lang.startsWith('en')?'en':'ar'}
function resolveThemePref(search){let pref='';
 try{pref=new URLSearchParams(search!=null?search:(typeof location!=='undefined'?location.search:'')).get('theme')||''}catch(e){}
 pref=String(pref||storedPref('hamzat_theme')||'auto').toLowerCase();
 return['auto','light','dark'].includes(pref)?pref:'auto'}
function effectiveTheme(pref){if(pref==='light'||pref==='dark')return pref;
 if(typeof matchMedia!=='undefined'&&matchMedia('(prefers-color-scheme: dark)').matches)return'dark';return'light'}
function applyChrome(lang,themePref){
 if(typeof document==='undefined')return effectiveTheme(themePref);
 const theme=effectiveTheme(themePref);
 document.documentElement.lang=lang;document.documentElement.dir=lang==='en'?'ltr':'rtl';
 document.documentElement.dataset.theme=theme;document.documentElement.dataset.themePref=themePref;
 document.documentElement.style.colorScheme=theme;
 savePref('hamzat_lang',lang);savePref('hamzat_theme',themePref);
 return theme}
function chromeHtml(lang,themePref){
 const seg=(group,items,active)=>'<div class="seg" role="group" aria-label="'+group+'">'+items.map(([v,label])=>
  '<button type="button" data-chrome="'+group+'" data-value="'+v+'" aria-pressed="'+(v===active)+'" class="'+(v===active?'on':'')+'">'+esc(label)+'</button>').join('')+'</div>';
 return '<div class="chrome-bar no-print">'+seg('lang',[['ar','عربي'],['en','EN']],lang)
  +seg('theme',[['auto',t(lang,'themeAuto')],['light',t(lang,'themeLight')],['dark',t(lang,'themeDark')]],themePref)+'</div>'}
function ensurePublicStyles(){
 if(typeof document==='undefined'||document.getElementById('hamzat-public-css'))return;
 const s=document.createElement('style');s.id='hamzat-public-css';s.textContent=PUBLIC_CSS;document.head.appendChild(s)}
const PUBLIC_CSS=[
'.chrome-bar{display:flex;gap:10px;flex-wrap:wrap;justify-content:space-between;margin:4px 0 2px}',
'.seg{display:inline-flex;border:2px solid #c9a227;border-radius:999px;overflow:hidden;background:#fff}',
'.seg button{min-width:52px;min-height:48px;padding:8px 14px;border:2px solid #c9a227;border-radius:999px;margin:2px;background:transparent;color:#17251b;font-weight:800;font-size:15px;cursor:pointer}',
'.seg button.on{background:#0e7c3e;color:#fff}',
'button:focus-visible,a:focus-visible,input:focus-visible,select:focus-visible,textarea:focus-visible,summary:focus-visible{outline:3px solid #c9a227;outline-offset:2px}',
'.trial-wrap{position:relative;overflow:hidden}',
'.trial-watermark{position:absolute;inset:-30% -10%;display:flex;align-items:center;justify-content:center;text-align:center;transform:rotate(-24deg);font-size:clamp(26px,8vw,40px);font-weight:900;line-height:2.4;color:rgba(14,124,62,.16);pointer-events:none;z-index:2;white-space:pre-line}',
'.trial-wrap>*{position:relative;z-index:1}.trial-wrap>.trial-watermark{z-index:2}',
'.linkbtn.review-btn{background:linear-gradient(145deg,#c9a227,#a8841a);color:#fff}',
'.linkbtn .sub{display:block;font-size:13px;font-weight:700;opacity:.92}',
'.section-title{margin:22px 0 6px;font-size:21px}',
'.offer-card{border:2px dashed #c9a227;border-radius:16px;padding:14px;margin:10px 0;text-align:start;background:#fffdf4;color:#123126}',
'.offer-card img,.product-card img{width:100%;height:150px;object-fit:cover;border-radius:12px}',
'.catalog-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(150px,100%),1fr));gap:12px;margin-top:10px}',
'.product-card{border:1.5px solid #d8e6da;border-radius:16px;padding:12px;text-align:start;background:#fff;color:#123126;display:flex;flex-direction:column;gap:6px;min-width:0}',
'.product-card h3{margin:2px 0;font-size:17px;overflow-wrap:anywhere}.product-card p{margin:0}',
'.old-price{text-decoration:line-through;opacity:.65;margin-inline-start:6px}',
'.qty{display:flex;align-items:center;gap:8px;margin-top:auto}',
'.qty button{width:48px;height:48px;flex:0 0 48px;border-radius:12px;border:2px solid #c9a227;background:#fff;color:#17251b;font-size:22px;font-weight:900;cursor:pointer}',
'.qty output{min-width:34px;text-align:center;font-weight:900;font-size:18px}',
'.product-card .btn,.offer-card .btn{width:100%}',
'.branch-card{border:1.5px solid #d8e6da;border-radius:16px;padding:12px;margin:10px 0;text-align:start;background:#fff}',
'.branch-card .row .btn{flex:1 1 120px}',
'details.branch-all summary{min-height:48px;display:flex;align-items:center;cursor:pointer;font-weight:800;padding:6px 2px}',
'.form-grid{text-align:start}.form-grid .btn{width:100%;margin-top:14px}',
'.table-wrap{overflow-x:auto;-webkit-overflow-scrolling:touch;margin:10px 0}',
'table.report{width:100%;border-collapse:collapse;min-width:300px}',
'table.report th,table.report td{padding:10px;border-bottom:1px solid #d8e6da;text-align:start;overflow-wrap:anywhere}',
'table.report th{background:#eafff2;color:#123126}',
'.bar-row{display:grid;grid-template-columns:minmax(64px,auto) 1fr auto;gap:8px;align-items:center;margin:6px 0}',
'.bar-track{height:16px;border-radius:999px;background:#e3efe4;overflow:hidden}',
'.bar-fill{height:100%;background:linear-gradient(90deg,#0e7c3e,#c9a227);border-radius:999px}',
'.steps{display:grid;gap:0;margin:16px 0;text-align:start}',
'.step{display:flex;gap:12px;align-items:flex-start;padding:10px 0;position:relative}',
'.step .dot{width:34px;height:34px;flex:0 0 34px;border-radius:50%;border:2px solid #c9a227;background:#fff;color:#123126;display:flex;align-items:center;justify-content:center;font-weight:900;color:#5d6d61}',
'.step.done .dot{background:#0e7c3e;color:#fff}.step.now .dot{background:#c9a227;color:#fff}',
'.step.bad .dot{background:#b01e28;color:#fff;border-color:#b01e28}',
'.step .when{font-size:13px}',
'html[data-theme="dark"] body{background:#0b1510;color:#eef7ee}',
'html[data-theme="dark"] .profile{background:#0b1510}',
'html[data-theme="dark"] .card{background:#122019;color:#eef7ee;border-color:#c9a227}',
'html[data-theme="dark"] .muted,html[data-theme="dark"] footer{color:#b7c9bb}',
'html[data-theme="dark"] a{color:#7fd6a4}',
'html[data-theme="dark"] input,html[data-theme="dark"] select,html[data-theme="dark"] textarea{background:#0e1a13;color:#eef7ee;border-color:#3c5a45}',
'html[data-theme="dark"] .linkbtn.light{background:#1a2c20;color:#eef7ee}',
'html[data-theme="dark"] .btn.secondary{background:#1a2c20;color:#a9e8c0}',
'html[data-theme="dark"] .notice{background:#fff3c4;color:#4a3500}',
'html[data-theme="dark"] .notice.ok{background:#d9f5e3;color:#063d2a}',
'html[data-theme="dark"] .notice.err{background:#ffe1e4;color:#7a0c16}',
'html[data-theme="dark"] .seg{background:#122019}html[data-theme="dark"] .seg button{color:#eef7ee}',
'html[data-theme="dark"] .seg button.on{background:#0e7c3e;color:#fff}',
'html[data-theme="dark"] .offer-card{background:#0d3526;color:#f4fff7}',
'html[data-theme="dark"] .product-card,html[data-theme="dark"] .branch-card{background:#0d3526;color:#f4fff7;border-color:#33503c}',
'html[data-theme="dark"] .qty button{background:#1a2c20;color:#eef7ee}',
'html[data-theme="dark"] .stat{background:#16261b}',
'html[data-theme="dark"] table.report th{background:#123f2e;color:#ffffff}',
'html[data-theme="dark"] table.report th,html[data-theme="dark"] table.report td{border-color:#33503c}',
'html[data-theme="dark"] .bar-track{background:#24382a}',
'html[data-theme="dark"] .step .dot{background:#16261b;color:#b7c9bb}',
'html[data-theme="dark"] .stable{background:#16261b}',
'@media(max-width:390px){.seg button{min-width:48px;padding:8px 10px}.chrome-bar{gap:8px}}',
'@media print{.no-print,.chrome-bar{display:none!important}body{background:#fff!important;color:#000!important}',
'.card{box-shadow:none!important;border-color:#999!important;background:#fff!important;color:#000!important}',
'.muted,footer{color:#333!important}a{color:#000!important;text-decoration:none}}'
].join('\n');

/* ---------- profile data shapes (tolerant: top-level or data.*) ---------- */
function profileData(p){return Object.assign({},p||{},(p&&p.data)||{})}
function field(p,names){const d=profileData(p);for(const n of names){if(d[n]!=null&&d[n]!=='')return d[n]}return''}
function asArray(v){if(Array.isArray(v))return v;if(v&&typeof v==='object')return Object.values(v);return[]}
function isTrialProfile(p){const d=profileData(p);
 if(['trial','trialing'].includes(String(p&&p.status||'').toLowerCase()))return true;
 if(String(p&&p.plan||'').toLowerCase()==='trial')return true;
 if(d.trial===true||d.is_trial===true||d.trial_mode===true)return true;
 const until=d.trial_until||d.trial_ends_at||d.trial_end||'';
 return !!(until&&new Date(until).getTime()>Date.now())}
function isPausedProfile(p){const d=profileData(p);
 if(['paused','disabled','suspended','pending'].includes(String(p&&p.status||'').toLowerCase()))return true;
 return d.paused===true||d.is_paused===true||d.page_paused===true}
function normalizeBranches(v){
 if(Array.isArray(v))return v.map((b,i)=>normalizeBranch(b,i)).filter(Boolean);
 if(v&&typeof v==='object')return[normalizeBranch(v,0)].filter(Boolean);
 return String(v||'').split(/\n+/).map((line,i)=>{const parts=line.split('|').map(x=>x.trim());
  if(!parts.some(Boolean))return null;
  const link=parts.find(x=>/^https?:\/\//i.test(x)||/maps/i.test(x))||'';
  const phone=parts.find(x=>/^[+0-9][0-9\s-]{6,}$/.test(x))||'';
  const rest=parts.filter(x=>x&&x!==link&&x!==phone);
  return normalizeBranch({name:rest[0]||('فرع '+(i+1)),address:rest.slice(1).join(' - '),whatsapp:phone,phone,location:link,maps_url:link},i)}).filter(Boolean)}
function normalizeBranch(b,i){if(!b||typeof b!=='object')return null;
 const name=String(b.name||b.title||'').trim(),address=String(b.address||'').trim();
 const whatsapp=String(b.whatsapp||b.whatsapp_number||b.phone||b.call||'').trim();
 const location=String(b.location||b.maps_url||b.map_url||b.location_url||b.url||b.link||'').trim();
 if(!name&&!address&&!whatsapp&&!location)return null;
 return{...b,id:String(b.id||b.slug||('branch-'+(i+1))),name:name||('فرع '+(i+1)),address,whatsapp,phone:whatsapp,call:String(b.call||whatsapp),location,maps_url:location}}
function branchesOf(p){return normalizeBranches(field(p,['branches']))}
function initBranchEditor(root,initial,onChange){if(!root||typeof document==='undefined')return{get:()=>normalizeBranches(initial),set:()=>{}};
 root.classList.add('branch-editor');root.innerHTML='<div class="branch-list"></div><button class="btn secondary branch-add" type="button">+ إضافة فرع</button>';
 const list=root.querySelector('.branch-list'),addBtn=root.querySelector('.branch-add');
 const escAttr=v=>esc(v||'');
 function card(b){const el=document.createElement('div');el.className='branch-card-edit';el.dataset.branchId=b.id||'';
  el.innerHTML='<div class="branch-card-head"><b>فرع</b><button class="btn danger branch-remove" type="button">حذف الفرع</button></div>'
  +'<label>اسم الفرع<input data-branch-field="name" maxlength="120" value="'+escAttr(b.name)+'"></label>'
  +'<label>العنوان<input data-branch-field="address" maxlength="240" value="'+escAttr(b.address)+'"></label>'
  +'<label>واتساب / هاتف الفرع<input data-branch-field="whatsapp" class="ltr" dir="ltr" inputmode="tel" maxlength="24" value="'+escAttr(b.whatsapp||b.phone)+'"></label>'
  +'<label>رابط Google Maps<input data-branch-field="location" class="ltr" dir="ltr" type="url" maxlength="500" placeholder="https://maps..." value="'+escAttr(b.location||b.maps_url)+'"></label>';
  el.querySelector('.branch-remove').onclick=()=>{el.remove();renumber();if(onChange)onChange(get())};
  el.addEventListener('input',()=>{if(onChange)onChange(get())});return el}
 function renumber(){[...list.children].forEach((el,i)=>{el.querySelector('.branch-card-head b').textContent='فرع '+(i+1)})}
 function get(){return[...list.children].map((el,i)=>{const o={id:el.dataset.branchId||('branch-'+(i+1))};
  el.querySelectorAll('[data-branch-field]').forEach(inp=>o[inp.dataset.branchField]=inp.value.trim());return normalizeBranch(o,i)}).filter(Boolean)}
 function set(v){list.innerHTML='';normalizeBranches(v).forEach(b=>list.appendChild(card(b)));renumber()}
 addBtn.onclick=()=>{const el=card({id:'branch-'+Date.now(),name:'',address:'',whatsapp:'',location:''});list.appendChild(el);renumber();el.querySelector('input').focus();if(onChange)onChange(get())};
 set(initial);return{get,set}}
function catalogOf(p){return asArray(field(p,['catalog','products','catalog_items','items']))
 .filter(x=>x&&typeof x==='object'&&(x.name||x.title))}
function servicesOf(p){return asArray(field(p,['appointment_services','services','booking_services']))
 .map(s=>typeof s==='string'?{name:s}:s).filter(s=>s&&(s.name||s.title))}
function offerWindow(o){const start=o.starts_at||o.start||o.start_date||o.from||'';const end=o.ends_at||o.end||o.end_date||o.until||o.to||'';
 const parse=(v,endOfDay)=>{if(!v)return null;const s=String(v);
  const d=/^\d{4}-\d{2}-\d{2}$/.test(s)?new Date(s+'T'+(endOfDay?'23:59:59':'00:00:00')):new Date(s);
  return isNaN(d)?null:d};
 return{start:parse(start,false),end:parse(end,true),startRaw:start,endRaw:end}}
function activeOffers(p,now){const at=now?new Date(now):new Date();
 return asArray(field(p,['offers','temporary_offers','promotions']))
  .filter(o=>o&&typeof o==='object'&&(o.title||o.name)&&o.active!==false&&o.visible!==false)
  .map(o=>({offer:o,...offerWindow(o)}))
  .filter(x=>(!x.start||x.start<=at)&&(!x.end||x.end>=at))
  .sort((a,b)=>(a.end?a.end.getTime():Infinity)-(b.end?b.end.getTime():Infinity))
  .map(x=>x.offer)}
function localized(obj,base,lang){if(!obj)return'';
 if(lang==='en'&&obj[base+'_en'])return obj[base+'_en'];
 return obj[base]||obj[base+'_ar']||''}
function formatPrice(v,lang,currency){const n=Number(v);
 if(v===''||v==null||isNaN(n))return'';
 const num=n.toLocaleString(lang==='en'?'en-US':'ar-EG',{maximumFractionDigits:2});
 return num+' '+(currency&&currency!=='EGP'?currency:t(lang,'currency'))}
const MONTHS_EN=['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
function parseDateDMY(v){const raw=String(v||'').trim();if(!raw)return'';
 let m=/^(\d{4})-(\d{2})-(\d{2})$/.exec(raw);
 if(m)return validISODate(+m[1],+m[2],+m[3]);
 m=/^(\d{1,2})\s+([A-Za-z]{3,9})\s+(\d{4})$/.exec(raw);
 if(m){const mon=MONTHS_EN.findIndex(x=>x.toLowerCase()===m[2].slice(0,3).toLowerCase());
  return mon<0?'':validISODate(+m[3],mon+1,+m[1])}
 const d=new Date(raw);return isNaN(d)?'':isoLocal(d)}
function validISODate(y,m,d){const dt=new Date(Date.UTC(y,m-1,d));
 return dt.getUTCFullYear()===y&&dt.getUTCMonth()===m-1&&dt.getUTCDate()===d
  ?y+'-'+String(m).padStart(2,'0')+'-'+String(d).padStart(2,'0'):''}
function isoLocal(d){return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')}
function formatDateDMY(v){const iso=parseDateDMY(String(v||'').slice(0,10))||parseDateDMY(v);if(!iso)return'';
 const[y,m,d]=iso.split('-').map(Number);return d+' '+MONTHS_EN[m-1]+' '+y}
function formatDate(v){return formatDateDMY(v)}
function formatDateTime(v){if(!v)return'';const d=new Date(v);if(isNaN(d))return formatDateDMY(v)||String(v);
 let h=d.getHours(),ap=h>=12?'PM':'AM';h=h%12||12;
 return formatDateDMY(isoLocal(d))+' '+h+':'+String(d.getMinutes()).padStart(2,'0')+' '+ap}
function formatMonth(v){const m=/^(\d{4})-(\d{2})$/.exec(String(v||''));return m?MONTHS_EN[+m[2]-1]+' '+m[1]:''}
function parseMonth(v){const raw=String(v||'').trim();let m=/^(\d{4})-(\d{2})$/.exec(raw);if(m)return raw;
 m=/^([A-Za-z]{3,9})\s+(\d{4})$/.exec(raw);if(m){const mon=MONTHS_EN.findIndex(x=>x.toLowerCase()===m[1].slice(0,3).toLowerCase());
  return mon<0?'':m[2]+'-'+String(mon+1).padStart(2,'0')}
 const iso=parseDateDMY(raw);return iso?iso.slice(0,7):''}
function enhanceDateInputs(root){if(typeof document==='undefined')return;
 (root||document).querySelectorAll('input[data-date-dmy]').forEach(inp=>{
  if(inp.dataset.dateEnhanced)return;inp.dataset.dateEnhanced='1';
  inp.type='text';inp.dir='ltr';inp.lang='en';inp.placeholder='24 Dec 2026';inp.autocomplete='off';
  inp.classList.add('ltr','date-dmy');
  const wrap=document.createElement('span');wrap.className='date-picker-wrap';
  inp.parentNode.insertBefore(wrap,inp);wrap.appendChild(inp);
  const btn=document.createElement('button');btn.type='button';btn.className='date-picker-btn';
  btn.textContent='📅';btn.setAttribute('aria-label','اختيار التاريخ');
  const picker=document.createElement('input');picker.type='date';picker.className='date-picker-native';
  picker.lang='en';picker.dir='ltr';picker.tabIndex=-1;picker.setAttribute('aria-hidden','true');
  if(inp.dataset.min)picker.min=inp.dataset.min;
  wrap.append(btn,picker);
  const sync=()=>{const iso=parseDateDMY(inp.value);if(iso)picker.value=iso};
  inp.addEventListener('blur',()=>{const iso=parseDateDMY(inp.value);
   if(inp.value.trim()&&!iso){inp.setCustomValidity('اكتب التاريخ بصيغة 24 Dec 2026')}
   else{inp.setCustomValidity('');if(iso)inp.value=formatDateDMY(iso)}});
  inp.addEventListener('input',()=>inp.setCustomValidity(''));
  picker.addEventListener('change',()=>{if(picker.value){inp.value=formatDateDMY(picker.value);
   inp.setCustomValidity('');inp.dispatchEvent(new Event('input',{bubbles:true}));
   inp.dispatchEvent(new Event('change',{bubbles:true}))}});
  btn.onclick=()=>{sync();try{picker.showPicker()}catch(e){picker.focus();picker.click()}}})}

/* ---------- order status / report helpers ---------- */
const ORDER_STATUS={
 pending:{step:0,ar:'بانتظار المراجعة',en:'Pending review'},
 received:{step:0,ar:'تم استلام الطلب',en:'Order received'},
 new:{step:0,ar:'طلب جديد',en:'New order'},
 paid:{step:1,ar:'تم تأكيد الدفع / العربون',en:'Payment / deposit confirmed'},
 confirmed:{step:1,ar:'تم تأكيد الطلب',en:'Order confirmed'},
 preparing:{step:1,ar:'جاري التجهيز',en:'Being prepared'},
 on_way:{step:2,ar:'في الطريق إليك',en:'On its way'},
 shipped:{step:2,ar:'تم الشحن',en:'Shipped'},
 activated:{step:2,ar:'تم التفعيل',en:'Activated'},
 delivered:{step:2,ar:'تم التسليم',en:'Delivered'},
 completed:{step:2,ar:'مكتمل',en:'Completed'},
 rejected:{step:-1,ar:'لم يتم قبول الطلب',en:'Order not accepted'},
 cancelled:{step:-1,ar:'تم إلغاء الطلب',en:'Order cancelled'},
 canceled:{step:-1,ar:'تم إلغاء الطلب',en:'Order cancelled'}};
function orderStatusMeta(status,lang){const key=String(status||'').trim().toLowerCase().replace(/[\s-]+/g,'_');
 const m=ORDER_STATUS[key];
 if(!m)return{key,step:0,label:status?String(status):(lang==='en'?'Unknown status':'حالة غير معروفة')};
 return{key,step:m.step,label:lang==='en'?m.en:m.ar}}
function monthKey(d){const x=d?new Date(d):new Date();
 return x.getFullYear()+'-'+String(x.getMonth()+1).padStart(2,'0')}
function monthRange(month){const m=/^(\d{4})-(\d{2})$/.exec(String(month||''));
 const now=new Date();const y=m?+m[1]:now.getFullYear(),mo=m?+m[2]-1:now.getMonth();
 const start=new Date(y,mo,1),end=new Date(y,mo+1,1);
 const iso=d=>d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
 return{month:iso(start).slice(0,7),start:iso(start),end:iso(end)}}
function csvCell(v){let s=String(v??'');
 if(/^[=+\-@\t\r]/.test(s))s="'"+s; /* spreadsheet formula-injection guard */
 return '"'+s.replace(/"/g,'""')+'"'}
function buildCsv(rows){return '\ufeff'+rows.map(r=>r.map(csvCell).join(',')).join('\r\n')+'\r\n'}
function downloadText(filename,text,mime){
 const blob=new Blob([text],{type:(mime||'text/plain')+';charset=utf-8'});
 const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=filename;a.click();
 setTimeout(()=>URL.revokeObjectURL(a.href),1000)}

/* ---------- RPC ---------- */
async function rpc(name,args){const c=global.LINK_PLATFORM_CONFIG||{};if(!c.supabaseUrl||!c.supabaseAnonKey)throw new Error('Supabase غير مضبوط');
 const r=await fetch(c.supabaseUrl+'/rest/v1/rpc/'+name,{method:'POST',headers:{apikey:c.supabaseAnonKey,Authorization:'Bearer '+c.supabaseAnonKey,'Content-Type':'application/json'},body:JSON.stringify(args||{})});
 const t=await r.text();let data=null;try{data=t?JSON.parse(t):null}catch(e){data=t}
 if(!r.ok){const err=new Error((data&&data.message)||('HTTP '+r.status));
  err.status=r.status;err.code=(data&&data.code)||'';err.rpcName=name;throw err}
 return data}
function rpcMissing(err){return !!err&&(err.status===404||err.code==='PGRST202'||
 /could not find the function|function .* does not exist|schema cache/i.test(String(err.message||'')))}
/* Try documented RPC signature variants; fall through ONLY when the function
   itself is not deployed, never on a validation/auth error (no retry storms,
   no password guessing across signatures). */
async function rpcFirst(calls){let lastErr=null;
 for(const [name,args] of calls){try{return await rpc(name,args)}
  catch(e){lastErr=e;if(!rpcMissing(e))throw e}}
 throw lastErr||new Error('RPC unavailable')}
const LS='linkplatform_v1_';
function localProfiles(){try{return JSON.parse(localStorage.getItem(LS+'profiles')||'{}')}catch(e){return{}}}
function saveLocalProfile(p,password){const all=localProfiles();const old=all[p.slug];
 if(old&&password&&old._demoPassword&&old._demoPassword!==password)throw new Error('كلمة سر التعديل غير صحيحة');
 all[p.slug]={...p,_demoPassword:password||old?._demoPassword||''};localStorage.setItem(LS+'profiles',JSON.stringify(all));return p}
function localProfile(slug){const p=localProfiles()[slug];if(!p)return null;const{_demoPassword,...pub}=p;return pub}
function verifyLocalProfile(slug,password){const p=localProfiles()[slug];
 if(!p)return false;if(!p._demoPassword)return true;return p._demoPassword===password}
function localEvent(slug,type,key,meta){try{const k=LS+'events';
 const a=JSON.parse(localStorage.getItem(k)||'[]');
 a.push({slug,type,key,src:cleanSource(meta&&meta.src),detail:(meta&&meta.detail)||'',at:Date.now()});
 localStorage.setItem(k,JSON.stringify(a.slice(-5000)))}catch(e){}}
function localEvents(slug){try{return JSON.parse(localStorage.getItem(LS+'events')||'[]').filter(e=>e.slug===slug)}catch(e){return[]}}
function localStats(slug){const a=localEvents(slug);
 const by={};a.filter(e=>e.type==='click'&&e.key).forEach(e=>by[e.key]=(by[e.key]||0)+1);
 return{views:a.filter(e=>e.type==='view').length,clicks:a.filter(e=>e.type==='click').length,by_button:by}}
function localMonthlyReport(slug,month){const range=monthRange(month);
 const start=new Date(range.start+'T00:00:00').getTime(),end=new Date(range.end+'T00:00:00').getTime();
 const a=localEvents(slug).filter(e=>e.at>=start&&e.at<end);
 const byButton={},bySource={},byDay={};
 a.forEach(e=>{const day=new Date(e.at).toISOString().slice(0,10);
  byDay[day]=byDay[day]||{date:day,views:0,clicks:0};
  if(e.type==='view')byDay[day].views++;else byDay[day].clicks++;
  if(e.type==='click'&&e.key)byButton[e.key]=(byButton[e.key]||0)+1;
  const src=e.src||'direct';bySource[src]=bySource[src]||{views:0,clicks:0};
  if(e.type==='view')bySource[src].views++;else bySource[src].clicks++});
 return{slug,month:range.month,source:'local',
  views:a.filter(e=>e.type==='view').length,clicks:a.filter(e=>e.type==='click').length,
  by_button:byButton,by_source:bySource,by_day:Object.values(byDay).sort((x,y)=>x.date<y.date?-1:1)}}
/* Campaign-aware tracking: prefers link_track_event(...,p_source) when the
   backend provides it, falls back to the deployed 3-arg signature. */
async function trackEvent(slug,type,key,src,detail){
 localEvent(slug,type,key,{src,detail});
 const base={p_slug:slug,p_event_type:type,p_button_key:key?String(key).slice(0,40):null};
 try{if(src){try{await rpc('link_track_event',{...base,p_source:cleanSource(src)});return}
   catch(e){if(!rpcMissing(e))throw e}}
  await rpc('link_track_event',base)}catch(e){}}
function renderQr(el,url){if(!el)return;const qr=global.qrcode(0,'M');qr.addData(url);qr.make();el.innerHTML=qr.createSvgTag({cellSize:8,margin:24,scalable:true});el.dataset.qrUrl=url}
function downloadQrPng(url,filename){const qr=global.qrcode(0,'M');qr.addData(url);qr.make();const n=qr.getModuleCount(),cell=16,margin=64,size=n*cell+margin*2;
 const c=document.createElement('canvas');c.width=c.height=size;const x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,size,size);x.fillStyle='#000';
 for(let r=0;r<n;r++)for(let col=0;col<n;col++)if(qr.isDark(r,col))x.fillRect(margin+col*cell,margin+r*cell,cell,cell);
 const a=document.createElement('a');a.href=c.toDataURL('image/png');a.download=filename||'qr.png';a.click()}
function downloadQrSvg(url,filename){const qr=global.qrcode(0,'M');qr.addData(url);qr.make();
 const blob=new Blob([qr.createSvgTag({cellSize:16,margin:64,scalable:true})],{type:'image/svg+xml'});
 const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=filename||'qr.svg';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)}

/* ---------- ease-of-filling helpers ---------- */
const ACTIVITY_CARDS=[
 {key:'restaurant',icon:'🍕',label:'مطعم',hint:'منيو وطلب واتساب',menuLabel:'رابط المنيو الإلكتروني',example:'بيتزا فريش'},
 {key:'cafe',icon:'☕',label:'كافيه',hint:'منيو وحجز طاولة',menuLabel:'رابط منيو الكافيه',example:'كافيه النيل'},
 {key:'shop',icon:'🛍️',label:'محل',hint:'منتجات وعروض',menuLabel:'رابط المتجر أو المنتجات',example:'محل النور'},
 {key:'library',icon:'📚',label:'مكتبة',hint:'كتب وأدوات وطلبات',menuLabel:'رابط مكتبة المنتجات',example:'مكتبة الغندور'},
 {key:'clinic',icon:'🩺',label:'عيادة',hint:'حجز موعد وموقع',menuLabel:'رابط خدمات العيادة',example:'عيادة الشفاء'},
 {key:'salon',icon:'✂️',label:'صالون',hint:'خدمات وحجز موعد',menuLabel:'رابط الخدمات والأسعار',example:'صالون لمسة'},
 {key:'company',icon:'🏢',label:'شركة',hint:'خدمات وتواصل',menuLabel:'رابط موقع الشركة أو خدماتها',example:'شركة الأفق'},
 {key:'personal',icon:'👤',label:'صفحة شخصية',hint:'روابطي وأعمالي',menuLabel:'رابط أعمالي أو موقعي',example:'أحمد محمد'}];
const COLOR_PALETTES=[
 {key:'emerald-gold',label:'زمردي وذهبي',primary:'#007a4d',accent:'#c9a227',bg:'#f4faf2'},
 {key:'navy-gold',label:'كحلي وذهبي',primary:'#17365d',accent:'#c9a227',bg:'#f3f6fb'},
 {key:'black-red',label:'أسود وأحمر',primary:'#b01e28',accent:'#f3d27a',bg:'#fff7f2'},
 {key:'purple-rose',label:'بنفسجي ووردي',primary:'#6d28d9',accent:'#f0abfc',bg:'#faf5ff'},
 {key:'teal-sand',label:'تركوازي ورملي',primary:'#0f766e',accent:'#d6a94a',bg:'#f0fdfa'},
 {key:'brown-cream',label:'بني وكريمي',primary:'#7c4a21',accent:'#d4af37',bg:'#fffaf0'}];
function detectLink(raw){
 const v=String(raw||'').trim();if(!v)return null;
 if(validWhatsAppPhone(v)||/^01[0125]\d{8}$/.test(phoneDigits(v)))return{field:'phone',label:'واتساب',value:v};
 let url=v;if(!/^https?:\/\//i.test(url))url='https://'+url;
 let u;try{u=new URL(url)}catch(e){return null}
 const host=u.hostname.replace(/^www\./,'').toLowerCase(),path=u.pathname.toLowerCase();
 if(host==='wa.me'||host==='api.whatsapp.com'||host.endsWith('whatsapp.com')){
  const num=phoneDigits(u.pathname+u.search);return{field:'phone',label:'واتساب',value:num?('+'+num):v,url}}
 if(host==='facebook.com'||host==='m.facebook.com'||host==='fb.com'||host.endsWith('.facebook.com'))return{field:'facebook',label:'فيسبوك',value:url,url};
 if(host==='instagram.com'||host.endsWith('.instagram.com'))return{field:'instagram',label:'إنستجرام',value:url,url};
 if(host==='maps.app.goo.gl'||host==='goo.gl'||host==='maps.google.com'||((host==='google.com'||host.endsWith('.google.com'))&&(path.includes('/maps')||u.searchParams.has('q')))||host==='maps.google.co.uk')return{field:'location',label:'اللوكيشن / Maps',value:url,url};
 if(host==='ipn.eg'||host.includes('instapay')||/@instapay$/i.test(v))return{field:'instapay',label:'InstaPay',value:v,url};
 if(/menu|menيو|order|shop|store|متجر|منيو/i.test(host+path))return{field:'menu',label:'المنيو الإلكتروني',value:url,url};
 return{field:'menu',label:'رابط موقع/منيو',value:url,url,uncertain:true}}
function importHints(raw){
 const det=detectLink(raw);if(!det)return null;
 let name='',slug='';
 try{const u=new URL(det.url||('https://'+String(raw).trim()));
  const parts=u.pathname.split('/').filter(Boolean).map(x=>decodeURIComponent(x).replace(/[-_]+/g,' ').trim()).filter(x=>x&&!/^(p|reel|share|profile\.php|maps|place)$/i.test(x));
  const last=parts[parts.length-1]||'';
  if(det.field==='facebook'||det.field==='instagram'||det.field==='menu'){slug=slugify(last);if(last&&!/^\d+$/.test(last))name=last.replace(/\b\w/g,c=>c.toUpperCase())}
  if(det.field==='location'){const q=u.searchParams.get('q')||u.searchParams.get('query')||'';if(q&&!/^-?\d+\.\d+/.test(q))name=q}
 }catch(e){}
 return{...det,suggestedName:name,suggestedSlug:slug,needsReview:true,
  message:'حطينا الرابط في مكانه. راجع الاسم والبيانات بنفسك؛ المتصفح ممكن يمنع قراءة صفحة فيسبوك/المنيو، فمش هنخترع بيانات مش متأكدين منها.'}}
function descriptionTemplate(input){
 const name=String(input?.name||'نشاطنا').trim()||'نشاطنا';
 const area=String(input?.area||'').trim();
 const card=ACTIVITY_CARDS.find(x=>x.key===input?.template)||ACTIVITY_CARDS[2];
 const endings={restaurant:'اطلب بسهولة من المنيو وكلمنا واتساب',cafe:'مشروبات وحلويات وحجز سهل من مكان واحد',shop:'منتجات وعروض وتواصل سريع من مكان واحد',library:'كتب وأدوات وطلبات جملة وقطاعي من مكان واحد',clinic:'حجز موعد وتواصل وموقع العيادة من مكان واحد',salon:'خدمات وحجز موعد وتواصل سريع من مكان واحد',company:'خدماتنا وروابط التواصل الرسمية في مكان واحد',personal:'كل روابطي وأعمالي ووسائل التواصل في مكان واحد'};
 return name+(area?' — '+area:'')+'، '+endings[card.key]+'.'}
function rgbHex(r,g,b){return '#'+[r,g,b].map(v=>Math.max(0,Math.min(255,Math.round(v))).toString(16).padStart(2,'0')).join('')}
function dominantColorsFromPixels(data,limit){
 const buckets=new Map();
 const step=Math.max(4,Math.floor(data.length/16000)*4);for(let i=0;i+3<data.length;i+=step){const r=data[i],g=data[i+1],b=data[i+2],a=data[i+3];
  if(a<180)continue;const max=Math.max(r,g,b),min=Math.min(r,g,b);
  if(max>245&&min>235)continue;if(max<18)continue;
  const key=[r>>5,g>>5,b>>5].join(',');const old=buckets.get(key)||{r:0,g:0,b:0,n:0};
  old.r+=r;old.g+=g;old.b+=b;old.n++;buckets.set(key,old)}
 return[...buckets.values()].sort((a,b)=>b.n-a.n).slice(0,limit||4).map(x=>rgbHex(x.r/x.n,x.g/x.n,x.b/x.n))}
function paletteFromLogoColors(colors){
 const c=(colors||[]).filter(x=>/^#[0-9a-f]{6}$/i.test(x));
 if(!c.length)return null;
 return{primary:c[0],accent:c[1]||'#c9a227',bg:'#fffdf7',colors:c}}
function validateFieldValue(name,value){
 const v=String(value||'').trim();if(!v)return'';
 if(name==='phone')return validWhatsAppPhone(v)?'':'رقم واتساب العميل ناقص أو غير صحيح. مثال: 01012345678';
 if(name==='call'||name==='wallet')return validWhatsAppPhone(v)||validEgyptianMobile(v)?'':'الرقم ناقص أو غير صحيح. مثال: 01012345678';
 if(name==='requested_slug'||name==='short_slug')return validSlug(slugify(v))?'':'الرابط بالإنجليزي حروف صغيرة وأرقام وشرطات، 3 حروف على الأقل. مثال: my-shop';
 if(['menu','facebook','instagram','location','review','order_status'].includes(name))return safeUrl(v)?'':'الرابط مش مظبوط. انسخه كامل زي https://example.com';
 if(name==='instapay')return v.length>=3?'':'اكتب عنوان أو رابط InstaPay كامل.';
 if(name==='offer_start'||name==='offer_end')return parseDateDMY(v)?'':'اكتب التاريخ بصيغة 24 Dec 2026';
 return''}
const AR_SLUG={'ا':'a','أ':'a','إ':'e','آ':'a','ب':'b','ت':'t','ث':'th','ج':'g','ح':'h','خ':'kh','د':'d','ذ':'z','ر':'r','ز':'z','س':'s','ش':'sh','ص':'s','ض':'d','ط':'t','ظ':'z','ع':'a','غ':'gh','ف':'f','ق':'q','ك':'k','ل':'l','م':'m','ن':'n','ه':'h','ة':'a','و':'o','ؤ':'o','ي':'y','ى':'a','ئ':'y','ء':'','َ':'a','ُ':'o','ِ':'e','ّ':'','ْ':'','ً':'an','ٌ':'on','ٍ':'en','٠':'0','١':'1','٢':'2','٣':'3','٤':'4','٥':'5','٦':'6','٧':'7','٨':'8','٩':'9'};
const AR_WORD_SLUG={'بيتزا':'pizza','فريش':'fresh','مطعم':'restaurant','كافيه':'cafe','محل':'shop','مكتبة':'library','عيادة':'clinic','صالون':'salon','شركة':'company','زين':'zain','ماركت':'market','الغندور':'elghandour','عسل':'honey','مناحل':'apiaries','همزة':'hamzat','وصل':'wasl'};
function slugFromName(name){const raw=String(name||'').trim();if(!raw)return'';
 const words=raw.split(/\s+/).map(w=>AR_WORD_SLUG[w.replace(/[^\u0600-\u06FF]/g,'')]||[...w].map(ch=>AR_SLUG[ch]??ch).join(''));
 let slug=slugify(words.join('-'));
 if(slug.length<3){let h=0;for(const ch of raw)h=((h<<5)-h+ch.codePointAt(0))>>>0;slug=('page-'+h.toString(36)).slice(0,50)}
 return slug}
function expectedSlug(order){const d=(order&&order.client_data)||{};
 return slugify(order?.requested_slug||d.short_slug||'')||slugFromName(order?.customer_name||'')||'hamzat-page'}
function profileFromOrder(order){
 const d=(order&&order.client_data)||{};const slug=expectedSlug(order);
 return{slug,business_name:String(order?.customer_name||'').trim(),template:d.template||'shop',plan:order?.plan||'basic',
  status:d.trial_requested?'trial':'active',
  colors:d.colors||{primary:'#007a4d',accent:'#c9a227',bg:'#f4faf2'},
  logo_url:d.logo_url||'',custom_domain:d.custom_domain||'',
  data:{tagline:d.tagline||'',whatsapp:order?.phone||'',call:d.call||'',menu:d.menu||'',facebook:d.facebook||'',
   instagram:d.instagram||'',location:d.location||'',review:d.review||'',instapay:d.instapay||'',wallet:d.wallet||'',
   address:d.address||'',hours:d.hours||'',branches:normalizeBranches(d.branches||[]),
   offer:d.offer||{text:'',start:'',end:''},offers:d.offer&&d.offer.text?[{title:d.offer.text,starts_at:d.offer.start||'',ends_at:d.offer.end||''}]:[],
   appointments_enabled:!!d.appointments_enabled,appointment_enabled:!!d.appointments_enabled,
   order_status:d.order_status||'',short_slug:d.short_slug||'',trial_requested:!!d.trial_requested,
   coupon_code:d.coupon_code||'',notes:order?.notes||''},
  buttons:Array.isArray(d.buttons)&&d.buttons.length?d.buttons:defaultButtons()}}

global.LinkPlatform={BUTTON_DEFS,TEMPLATES,PUBLIC_I18N,BUTTON_LABELS_EN,slugify,validSlug,stableProfileUrl,defaultButtons,moveButton,
 demoProfile,esc,safeUrl,safeImageUrl,digits,phoneDigits,validEgyptianMobile,validWhatsAppPhone,waLink,waLinkText,telLink,cleanSource,campaignSource,withSource,
 t,resolveLang,resolveThemePref,effectiveTheme,applyChrome,chromeHtml,ensurePublicStyles,
 profileData,field,asArray,isTrialProfile,isPausedProfile,branchesOf,normalizeBranches,normalizeBranch,initBranchEditor,catalogOf,servicesOf,activeOffers,offerWindow,
 localized,formatPrice,formatDate,formatDateTime,formatDateDMY,parseDateDMY,formatMonth,parseMonth,enhanceDateInputs,ORDER_STATUS,orderStatusMeta,monthKey,monthRange,csvCell,buildCsv,downloadText,
 rpc,rpcMissing,rpcFirst,saveLocalProfile,localProfile,verifyLocalProfile,localEvent,localEvents,localStats,localMonthlyReport,
 trackEvent,renderQr,downloadQrPng,downloadQrSvg,ACTIVITY_CARDS,COLOR_PALETTES,detectLink,importHints,descriptionTemplate,dominantColorsFromPixels,paletteFromLogoColors,validateFieldValue,expectedSlug,slugFromName,profileFromOrder};
if(typeof module!=='undefined'&&module.exports)module.exports=global.LinkPlatform;
})(typeof window!=='undefined'?window:globalThis);
