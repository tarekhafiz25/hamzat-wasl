const fs=require('fs'),path=require('path'),assert=require('assert');
const L=require('./assets/app.js');
assert.strictEqual(L.slugify(' My Shop!! '),'my-shop');
assert.ok(L.validSlug('pizza-fresh'));assert.ok(!L.validSlug('بيتزا'));
const before=L.stableProfileUrl('my-shop','https://example.com/links/');
const edited={slug:'my-shop',data:{whatsapp:'01000000000',facebook:'https://facebook.com/new'}};
const after=L.stableProfileUrl(edited.slug,'https://example.com/links/');
assert.strictEqual(before,after,'QR URL must not change after data edit');
assert.ok(!before.includes('01000000000')&&!before.includes('facebook'),'QR URL carries no profile data');
let b=L.defaultButtons();b=L.moveButton(b,1,-1);assert.strictEqual(b[0].key,'whatsapp');
b[0].visible=false;assert.strictEqual(b.filter(x=>x.visible)[0].key,'menu');
const files=['index.html','admin.html','profile.html','terms.html','privacy.html','assets/style.css','assets/app.js','assets/pricing.js','assets/logo.png','supabase-link-platform.sql','supabase-storage.sql','supabase-deposit-orders.sql','supabase-all-proposals.sql','status.html','report.html','docs/owner-password-setup.md','docs/nfc-stand-guide.md','docs/domain-research.md','docs/pizza-fresh-intake.md','docs/phone-qa-checklist.md'];
for(const f of files)assert.ok(fs.existsSync(path.join(__dirname,f)),f+' exists');
const admin=fs.readFileSync(path.join(__dirname,'admin.html'),'utf8');
const profile=fs.readFileSync(path.join(__dirname,'profile.html'),'utf8');
const css=fs.readFileSync(path.join(__dirname,'assets/style.css'),'utf8');
for(const html of [admin,profile]){assert.ok(html.includes('lang="ar" dir="rtl"'));assert.ok(html.includes('width=device-width'))}
assert.ok((admin.match(/dir="ltr"/g)||[]).length>=10,'phone/URL inputs are LTR');
assert.ok(css.includes('minmax(min(240px,100%),1fr)')&&css.includes('font-size:16px'),'mobile grid/input checks');
for(const phrase of ['اطلب هنا','قرّب موبايلك','كل روابطنا في مكان واحد','standBgFile','standSvg','standPdf'])
 assert.ok(admin.includes(phrase),'stand designer: '+phrase);
for(const t of Object.keys(L.TEMPLATES))assert.ok(admin.includes(t+':')||admin.includes(t+'{')||admin.includes(t),'template '+t);
const sql=fs.readFileSync(path.join(__dirname,'supabase-link-platform.sql'),'utf8');
assert.ok(sql.includes('slug is immutable')&&sql.includes('enable row level security'));
assert.ok(!/service_role/i.test(admin+profile),'no service role in frontend');
const index=fs.readFileSync(path.join(__dirname,'index.html'),'utf8');
const terms=fs.readFileSync(path.join(__dirname,'terms.html'),'utf8');
const privacy=fs.readFileSync(path.join(__dirname,'privacy.html'),'utf8');
const pricing=fs.readFileSync(path.join(__dirname,'assets/pricing.js'),'utf8');
const storage=fs.readFileSync(path.join(__dirname,'supabase-storage.sql'),'utf8');
for(const html of [index,terms,privacy])assert.ok(html.includes('lang="ar" dir="rtl"')&&html.includes('assets/logo.png'));
for(const html of [index,admin,profile])assert.ok(html.includes('terms.html')&&html.includes('privacy.html'),'legal footer links');
assert.ok(index.includes('brandlogo')&&admin.includes('brandlogo'),'approved logo preserved');
assert.ok(pricing.includes('499 جنيه/سنة')&&pricing.includes('999 جنيه/سنة')&&pricing.includes('1,999 جنيه/سنة')&&admin.includes('pricingEditor')&&admin.includes('savePricing'),'approved editable pricing');
assert.ok(storage.includes("'link-assets','link-assets',false,2097152")&&storage.includes('link_assets_active_select'));
assert.ok(!/create policy[^;]+for (insert|update|delete) to anon/i.test(storage),'no anon storage writes');
for(const guide of ['docs/owner-password-setup.md','docs/nfc-stand-guide.md','docs/domain-research.md','docs/pizza-fresh-intake.md','docs/phone-qa-checklist.md']){
 const text=fs.readFileSync(path.join(__dirname,guide),'utf8');assert.ok(text.length>500,guide+' substantive');}
assert.ok(fs.readFileSync(path.join(__dirname,'docs/nfc-stand-guide.md'),'utf8').includes('NTAG215'));
assert.ok(index.includes('عربون إلزامي 200 جنيه')&&index.includes('01000783581')&&index.includes('tarekneb@instapay')&&index.includes('deposit_confirmed')&&index.includes('wa.me/201000783581'),'mandatory deposit WhatsApp flow');
assert.ok(admin.includes('link_owner_get_order')&&admin.includes('orderReview'),'owner-gated order prefill');
const depositSql=fs.readFileSync(path.join(__dirname,'supabase-deposit-orders.sql'),'utf8');
assert.ok(depositSql.includes('exactly 200 EGP')&&depositSql.includes('link_owner_get_order')&&depositSql.includes('revoke all on public.link_orders from anon'),'deposit SQL guards');
assert.ok(pricing.includes('عربون إلزامي 200 جنيه')&&terms.includes('عربون ثابت 200 جنيه'),'deposit pricing/terms');
assert.ok(index.includes('previewSection')&&index.includes('confirmPreviewBtn')&&index.includes('editPreviewBtn')&&index.includes('phoneframe')&&index.includes('invalidatePreview'),'mandatory preview before deposit');
assert.ok(index.includes('data-step="4" hidden')&&index.includes('id="orderSubmit" disabled')&&index.includes('if(n>=4&&!previewConfirmed)'),'deposit step gated until preview confirmed');
assert.ok(depositSql.includes('preview confirmation is required'),'server preview guard');
assert.ok(!index.includes('preview-watermark')&&!index.includes('معاينة محمية بعلامة مائية')&&index.includes('دي صفحتك زي ما العميل هيشوفها بالظبط')&&index.includes('pvLogoCanvas')&&index.includes('visibilitychange'),'clean preview without watermark');
assert.ok(css.includes('button,.btn,a.btn,.linkbtn,.pvbtn')&&css.includes('border:2px solid var(--gold-border)!important')&&css.includes('button:focus-visible'),'gold borders on all buttons');
assert.ok(css.includes('-webkit-touch-callout:none')&&css.includes('@media print')&&css.includes('#previewSection'),'preview print/touch deterrents');
const allSql=fs.readFileSync(path.join(__dirname,'supabase-all-proposals.sql'),'utf8');
const statusPage=fs.readFileSync(path.join(__dirname,'status.html'),'utf8');
const reportPage=fs.readFileSync(path.join(__dirname,'report.html'),'utf8');
for(const rpc of ['link_owner_dashboard','link_owner_upsert_coupon','link_order_status','link_request_appointment','link_monthly_report','link_owner_export','link_owner_import','link_owner_expiry_alerts'])assert.ok(allSql.includes(rpc),'RPC '+rpc);
assert.ok(allSql.includes('campaign_source')&&allSql.includes('trial_expires_at')&&allSql.includes('link_branches')&&allSql.includes('link_catalog_items'),'all proposals schema');
assert.ok(index.includes('ابدأ صفحتك')&&index.includes('عايز تعرف أكتر؟')&&index.includes('data-step="5"')&&index.includes('إضافات اختيارية')&&index.includes('trial_requested')&&index.includes('coupon_code')&&index.includes('total_amount:planTotal'),'child-simple trial coupon flow');
assert.ok(admin.includes('ownerDashboard')&&admin.includes('WA_TEMPLATES')&&admin.includes('backupBtn')&&admin.includes('revealOrder'),'owner dashboard templates backup order reveal');
assert.ok(statusPage.includes('link_order_status')&&reportPage.includes('link_monthly_report'),'status/report pages');
assert.ok(profile.includes('link_request_appointment')&&profile.includes('p_request:payload'),'appointment RPC contract');
assert.ok(css.includes('--emerald')&&css.includes('--gold')&&css.includes('.simple-hero')&&css.includes('.progress'),'emerald gold simple first screen wizard');
assert.ok((index.match(/<details class="live-preview" open>/g)||[]).length===2&&index.includes('اضغط للإخفاء أو الإظهار'),'live previews are collapsible details below form fields');
assert.ok(css.includes('.live-preview{position:static;inset:auto;z-index:auto;clear:both')&&!css.includes('.live-preview{position:sticky')&&!css.includes('.live-preview{bottom:'),'live preview cannot overlay paste-link buttons');
assert.ok(css.includes('.smart-box{position:relative;z-index:1}')&&css.includes('.smart-box button{position:relative;z-index:2;pointer-events:auto;min-width:0}'),'paste-link buttons stay clickable above normal flow');
assert.ok(css.includes('@media(max-width:390px)')&&css.includes('.smart-box .row>*{flex:1 1 132px}')&&css.includes('@media(max-width:360px)')&&css.includes('.smart-box .row>*{flex-basis:100%}'),'paste-link buttons fit 360/390 widths');
assert.ok(index.indexOf('id="smartLinkBtn"')<index.indexOf('id="importSuggestion"')&&index.indexOf('id="importSuggestion"')<index.indexOf('id="livePreview2"'),'import suggestion is in flow before live preview');
const hero=index.slice(index.indexOf('simple-hero'),index.indexOf('id="orderCard"'));assert.ok(hero.includes('كل روابطنا في مكان واحد')&&hero.includes('ابدأ صفحتك')&&!hero.includes('إزاي بيشتغل')&&!hero.includes('الباقات'),'first screen minimal');assert.ok(index.indexOf('id="orderCard"')<index.indexOf('عايز تعرف أكتر؟'),'details collapsed below order');

// Contrast pairs must stay readable in light and dark (WCAG ratio >= 4.5)
function lum(hex){const c=hex.replace('#','');const rgb=[0,2,4].map(i=>parseInt(c.slice(i,i+2),16)/255).map(v=>v<=.03928?v/12.92:Math.pow((v+.055)/1.055,2.4));return .2126*rgb[0]+.7152*rgb[1]+.0722*rgb[2]}
function ratio(a,b){const x=lum(a),y=lum(b);return (Math.max(x,y)+.05)/(Math.min(x,y)+.05)}
for(const [bg,fg,label] of [['#ffe1e4','#7a0c16','error'],['#d9f5e3','#063d2a','ok'],['#fff3c4','#4a3500','notice'],['#ffffff','#123126','light surface'],['#0d3526','#f4fff7','dark surface'],['#123f2e','#ffffff','dark field'],['#007a4d','#ffffff','primary button'],['#b01e28','#ffffff','danger button']])assert.ok(ratio(bg,fg)>=4.5,label+' contrast '+ratio(bg,fg).toFixed(2));
assert.ok(css.includes('--err-bg:#ffe1e4')&&css.includes('--err-ink:#7a0c16')&&css.includes('body.dark .notice.err')&&css.includes('input::placeholder'),'explicit contrast overrides');
assert.ok(index.includes('validateCustomerPhone')&&index.includes('validateDepositSender')&&index.includes('arabicOrderError')&&index.includes('رقم واتساب العميل ناقص'),'phone validation and Arabic order errors');

/* ---- phone validation: unit + DOM gate simulation (incomplete 0100) ---- */
assert.ok(!L.validWhatsAppPhone('0100'),'incomplete 0100 rejected');
assert.ok(!L.validWhatsAppPhone('0101234567'),'10-digit Egyptian number rejected');
assert.ok(!L.validWhatsAppPhone('01312345678'),'invalid Egyptian prefix rejected');
assert.ok(!L.validWhatsAppPhone('1012345678'),'missing trunk/country prefix rejected');
assert.ok(L.validWhatsAppPhone('01012345678'),'complete Egyptian WhatsApp accepted');
assert.ok(L.validWhatsAppPhone('+20 101 234 5678'),'international Egyptian WhatsApp accepted');
assert.ok(L.validWhatsAppPhone('٠١٠١٢٣٤٥٦٧٨'),'Arabic-Indic digits accepted');
assert.ok(!L.validEgyptianMobile('0100')&&L.validEgyptianMobile('01012345678')&&!L.validEgyptianMobile('+14155552671'),'Vodafone sender must be complete Egyptian mobile');

function makeDom(storageMap=new Map()){
 const vm=require('vm');
 class El{constructor(tag='div'){this.tagName=tag.toUpperCase();this.dataset={};this.style={};this.children=[];
   this._classes=new Set();this.hidden=false;this.value='';this.checked=false;this.type='text';this.name='';
   this.textContent='';this._innerHTML='';this.disabled=false;this.focused=false;this.reported=false;this.customValidity='';
   this.classList={add:(...c)=>c.forEach(x=>this._classes.add(x)),remove:(...c)=>c.forEach(x=>this._classes.delete(x)),
    contains:c=>this._classes.has(c),toggle:(c,on)=>{if(on===undefined)on=!this._classes.has(c);on?this._classes.add(c):this._classes.delete(c);return on}};
   this._listeners={};}
  set innerHTML(v){this._innerHTML=String(v)}get innerHTML(){return this._innerHTML}
  set className(v){this._classes=new Set(String(v).split(/\s+/).filter(Boolean))}get className(){return[...this._classes].join(' ')}
  setAttribute(k,v){this[k]=v}getAttribute(k){return this[k]}
  addEventListener(ev,fn){(this._listeners[ev]=this._listeners[ev]||[]).push(fn)}dispatchEvent(ev){(this._listeners[ev.type]||[]).forEach(fn=>fn({target:this}));return true}
  closest(){return null}focus(){this.focused=true}reportValidity(){this.reported=true;return !this.customValidity}
  setCustomValidity(v){this.customValidity=v}scrollIntoView(){}
  querySelectorAll(){return this._required||[]}querySelector(){return null}}
 const byId={};const mk=(id,tag)=>{const e=new El(tag);e.id=id;byId[id]=e;return e};
 ['templates','orderTemplate','orderButtons','previewBtn','previewFrame','pagePreview','previewShield','editPreviewBtn',
  'confirmPreviewBtn','orderSubmit','orderMsg','orderWa','orderCard','phoneError','depositSenderError','themeToggle','langToggle','depositDateTimeValue','depositDateTimeError','logoUploadBtn','logoRemoveBtn','logoFile','logoUploadPreview','logoPlaceholder','logoError','activityCards','activityHint','paletteGrid','logoColorsBtn','logoColorsMsg','describeBtn','smartLink','smartLinkBtn','importLinkBtn','smartLinkMsg','importSuggestion','importSuggestedName','importSuggestedSlug','importSuggestedLink','importSuggestedField','applyImportBtn','dismissImportBtn','draftBar','draftBarText','clearDraftBtn','geoBtn','geoMsg','livePreview1','livePreview2','expectedLink','expectedLinkPreview','expectedLinkFinal','draftMsg','menuLabel']
  .forEach(id=>mk(id));
 byId.orderSubmit.disabled=true;byId.phoneError.hidden=true;byId.depositSenderError.hidden=true;byId.draftBar.hidden=true;byId.importSuggestion.hidden=true;
 const form=mk('orderForm','form');form.elements={};
 const field=(name,value='',type='text')=>{const e=new El(type==='select'?'select':'input');e.name=name;e.value=value;e.type=type;form.elements[name]=e;return e};
 field('customer_name','محل اختبار');field('template','shop','select');field('plan','basic','select');
 const phone=field('phone','0100','tel');
 ['requested_slug','logo_url','tagline','area','address','hours','call','menu','facebook','instagram','location','review',
  'instapay','wallet','notes','coupon_code','branches','offer_text','offer_start','offer_end',
  'order_status','custom_domain','short_slug','deposit_reference','deposit_ref_code','logo_url'].forEach(n=>field(n));
 ['deposit_day','deposit_month','deposit_year','deposit_hour','deposit_minute','deposit_ampm'].forEach(n=>field(n,'','select'));
 field('primary','#0e7c3e','color');field('accent','#c9a227','color');field('bg','#f4faf2','color');
 field('trial_requested','yes','select');field('appointments_enabled','no','select');
 field('deposit_amount','200','hidden');field('deposit_method','','select');
 const sender=field('deposit_sender','','tel');const confirmed=field('deposit_confirmed','','checkbox');
 const steps=[],dots=[];
 for(let n=1;n<=5;n++){const sec=new El('section');sec.dataset.step=String(n);sec.hidden=n!==1;
  sec._required=n===1?[form.elements.customer_name,form.elements.template,form.elements.plan,phone]
   :n===4?[form.elements.deposit_method,sender,form.elements.deposit_reference,confirmed]:[];
  steps.push(sec);const d=new El('span');d.dataset.dot=String(n);dots.push(d)}
 const next2=new El('button');next2.dataset.next='2';
 const next5=new El('button');next5.dataset.next='5';
 const back1=new El('button');back1.dataset.back='1';
 const documentStub={getElementById:id=>byId[id]||null,documentElement:new El('html'),body:new El('body'),
  addEventListener(){},querySelector(sel){const m=/data-step="(\d)"/.exec(sel);return m?steps[+m[1]-1]:null},
  querySelectorAll(sel){if(sel==='.wstep')return steps;if(sel==='[data-dot]')return dots;
   if(sel==='[data-next]')return[next2,next5];if(sel==='[data-back]')return[back1];return[]}};
 let rpcCalls=0;const origRpc=L.rpc;L.rpc=async()=>{rpcCalls++;return{id:'00000000-0000-4000-8000-000000000001',order_code:'TEST0001'}};
 class FakeFormData{constructor(f){this.f=f}get(n){const e=this.f.elements[n];if(!e)return null;
  return e.type==='checkbox'?(e.checked?'on':null):e.value}}
 const windowListeners={};const sandbox={console,alert(){},Event:class{constructor(type){this.type=type}},setTimeout,clearTimeout,document:documentStub,localStorage:{getItem:k=>storageMap.has(k)?storageMap.get(k):null,setItem:(k,v)=>storageMap.set(k,String(v)),removeItem:k=>storageMap.delete(k)},navigator:{clipboard:{writeText:async()=>{}}},
  location:{href:'https://example.test/hamzat-wasl/index.html',reload(){this.reloaded=true}},URL,FormData:FakeFormData,Image:class{},
  LinkPlatform:L,HamzatPricing:undefined,addEventListener:(ev,fn)=>{(windowListeners[ev]=windowListeners[ev]||[]).push(fn)},open(){}};
 sandbox.window=sandbox;sandbox.globalThis=sandbox;
 const scripts=[...index.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m=>m[1]);
 assert.ok(scripts.length,'inline script found');
 vm.runInNewContext(scripts[scripts.length-1],sandbox,{filename:'index-inline.js'});
 const visibleStep=()=>steps.findIndex(x=>!x.hidden)+1;
 const submit=async()=>{for(const fn of form._listeners.submit||[])await fn({preventDefault(){},target:form})};
 return{byId,form,phone,sender,confirmed,steps,dots,next2,next5,back1,storageMap,windowListeners,visibleStep,submit,origRpc,getRpcCalls:()=>rpcCalls};
}
const phoneGateTests=(async()=>{
 const{byId,form,phone,sender,confirmed,next2,next5,storageMap,windowListeners,visibleStep,submit,origRpc,getRpcCalls}=makeDom();
  /* Gate 1: phone error wins whether activity is missing or preselected */
  form.elements.template.value='';next2.onclick();
  assert.strictEqual(visibleStep(),1,'missing activity does not hide phone gate');
  assert.ok(!byId.phoneError.hidden&&byId.phoneError.textContent.includes('ناقص'),'phone error shown when activity missing');
  form.elements.template.value='shop';next2.onclick();
  assert.strictEqual(visibleStep(),1,'step1 next blocked for 0100');
  assert.ok(!byId.phoneError.hidden&&byId.phoneError.textContent.includes('ناقص'),'Arabic phone error shown at step1');
  assert.ok(phone.focused&&phone.value==='0100','focus returns to phone, data preserved');
  /* Gate 2: preview generation */
  byId.previewBtn.onclick();
  assert.strictEqual(visibleStep(),1,'preview generation blocked for 0100');
  assert.strictEqual(byId.pagePreview.innerHTML,'','no preview rendered for incomplete phone');
  /* Complete number reaches preview */
  phone.value='01012345678';next2.onclick();assert.strictEqual(visibleStep(),2,'complete phone advances to links');
  byId.previewBtn.onclick();assert.strictEqual(visibleStep(),3,'complete phone generates preview');
  /* Gate 3: preview confirm after number becomes incomplete */
  phone.value='0100';byId.confirmPreviewBtn.onclick();
  assert.strictEqual(visibleStep(),1,'preview confirm blocked and returns to data step');
  assert.ok(byId.orderSubmit.disabled,'submit stays disabled after blocked confirm');
  /* Gate 4: deposit step via confirm, then Vodafone sender completeness */
  phone.value='01012345678';next2.onclick();byId.previewBtn.onclick();byId.confirmPreviewBtn.onclick();
  assert.strictEqual(visibleStep(),4,'confirmed preview reaches deposit');
  form.elements.deposit_method.value='vodafone_cash';sender.value='0100';
  form.elements.deposit_ref_code.value='123456';(form.elements.deposit_ref_code._listeners.change||[]).forEach(fn=>fn());confirmed.checked=true;assert.ok(/\d{1,2} (Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec) \d{4} \d{1,2}:\d{2} (AM|PM) \| Ref: 123456/.test(form.elements.deposit_reference.value),'deposit datetime dropdowns combine into reference: '+form.elements.deposit_reference.value);
  next5.onclick();
  assert.strictEqual(visibleStep(),4,'deposit next blocked for incomplete Vodafone sender');
  assert.ok(!byId.depositSenderError.hidden&&byId.depositSenderError.textContent.includes('فودافون'),'Arabic sender error shown');
  assert.strictEqual(sender.value,'0100','sender data preserved');
  sender.value='01012345678';next5.onclick();assert.strictEqual(visibleStep(),5,'complete sender reaches WhatsApp step');
  /* Gate 5a: submit with customer WhatsApp turned incomplete */
  phone.value='0100';await submit();
  assert.strictEqual(getRpcCalls(),0,'submit blocked before RPC for incomplete customer phone');
  assert.strictEqual(visibleStep(),1,'submit returns to data step');
  assert.strictEqual(form.elements.customer_name.value,'محل اختبار','order data preserved after blocked submit');
  /* Gate 5b: submit with Vodafone sender turned incomplete */
  phone.value='01012345678';next2.onclick();byId.previewBtn.onclick();byId.confirmPreviewBtn.onclick();
  next5.onclick();assert.strictEqual(visibleStep(),5,'back at WhatsApp step for sender submit gate');
  sender.value='0100';await submit();
  assert.strictEqual(getRpcCalls(),0,'submit blocked before RPC for incomplete Vodafone sender');
  assert.strictEqual(visibleStep(),4,'submit returns to deposit step for sender fix');
  /* Draft autosave: input + pagehide flush writes shared localStorage */
  form.elements.customer_name.value='مسودة محفوظة';form.elements.phone.value='01012345678';
  (form._listeners.input||[]).forEach(fn=>fn({target:form.elements.customer_name}));
  (windowListeners.pagehide||[]).forEach(fn=>fn());
  const savedDraft=JSON.parse(storageMap.get('hamzat_order_draft_v1')||'{}');
  assert.strictEqual(savedDraft.values.customer_name,'مسودة محفوظة','draft flushed on pagehide');
  assert.ok(savedDraft.step>=1,'draft saves current step (clamped to 2 on restore)');
  /* Import suggestion card explicit before apply */
  byId.smartLink.value='https://facebook.com/pizza-fresh';byId.importLinkBtn.onclick();
  assert.strictEqual(byId.importSuggestion.hidden,false,'import suggestion card visible');
  assert.ok(byId.importSuggestedName.textContent.includes('Pizza Fresh'),'suggested name shown: '+byId.importSuggestedName.textContent);
  assert.strictEqual(byId.importSuggestedSlug.textContent,'pizza-fresh','suggested slug shown');
  assert.ok(byId.importSuggestedLink.textContent.includes('facebook.com/pizza-fresh'),'suggested link shown');
  assert.strictEqual(form.elements.facebook.value,'','import not applied before review');
  byId.applyImportBtn.onclick();
  assert.ok(form.elements.facebook.value.includes('facebook.com/pizza-fresh'),'import applied after review');
  assert.strictEqual(byId.importSuggestion.hidden,true,'suggestion card hides after apply');
  /* Reload simulation: fresh DOM, same localStorage, draft restored */
  const again=makeDom(storageMap);
  assert.strictEqual(again.form.elements.customer_name.value,'مسودة محفوظة','draft restored after reload');
  assert.strictEqual(again.form.elements.phone.value,'01012345678','draft phone restored after reload');
  assert.strictEqual(again.visibleStep(),2,'draft step restored clamped to links step');
  assert.strictEqual(again.byId.draftBar.hidden,false,'draft restored notice visible');
  assert.ok(again.byId.draftBarText.textContent.includes('رجعنا مسودة'),'draft notice text shown');
  again.byId.clearDraftBtn.onclick();
  assert.ok(!storageMap.has('hamzat_order_draft_v1'),'clear draft button removes storage');
  L.rpc=origRpc;
 })().catch(e=>{console.error(e);process.exit(1)});

phoneGateTests.then(()=>
assert.ok(index.includes('id="orderBranches"')&&admin.includes('id="adminBranches"'),'repeatable branch editor'));
assert.ok(!index.includes('كل فرع في سطر')&&!admin.includes('الفروع (الاسم | الرابط)'),'branch textarea removed');
const Ltest=require('./assets/app.js');
assert.deepStrictEqual(Ltest.normalizeBranches('الفرع الرئيسي | https://maps.example/main\nفرع سموحة | شارع فوزي معاذ | 01012345678 | https://maps.example/smouha').map(b=>[b.name,b.address,b.whatsapp,b.location]),[['الفرع الرئيسي','','','https://maps.example/main'],['فرع سموحة','شارع فوزي معاذ','01012345678','https://maps.example/smouha']]);
assert.strictEqual(Ltest.formatDateDMY('2026-12-24'),'24 Dec 2026');
assert.strictEqual(Ltest.formatDateDMY('2027-01-07'),'7 Jan 2027');
assert.strictEqual(Ltest.offerWindow({start:'2026-12-24',end:'2027-01-07'}).endRaw,'2027-01-07');
for(const html of[index,admin]){assert.ok(html.includes('<option value="restaurant" selected>مطعم</option>')&&html.includes('<option value="personal">صفحة شخصية</option>'),'static activity options with default');assert.ok(!/Cap Money|فلوسكاب|capmoney|cap_money/i.test(html),'no Cap Money in homepage/admin');assert.ok(!html.includes('كل فرع في سطر')&&!html.includes('الفروع (الاسم | الرابط)'),'no branch textarea')}
assert.ok(!/كتالوج|catalog/i.test(admin+pricing),'no manual catalog in admin/pricing');
assert.ok(profile.includes('L.formatDateDMY(w.endRaw)'),'offer expiry rendered d M Y');
assert.ok(profile.includes("if(hrefFor('menu',d)){list=list.map")&&Ltest.demoProfile().data.menu==='','menu button only with real menu link; demo not faked');
assert.strictEqual(Ltest.parseDateDMY('24 Dec 2026'),'2026-12-24');
assert.strictEqual(Ltest.parseDateDMY('31 Feb 2026'),'');
assert.strictEqual(Ltest.formatMonth('2026-12'),'Dec 2026');
assert.strictEqual(Ltest.parseMonth('Dec 2026'),'2026-12');
for(const html of[index,admin,profile])assert.ok(html.includes('placeholder="24 Dec 2026"')&&!html.includes('type="date"'),'d M Y date inputs');
assert.ok(!index.includes('منتجات الكتالوج')&&!admin.includes('كتالوج منتجات')&&index.includes('رابط المنيو الإلكتروني')&&index.includes('مش هتحتاج تدخل المنتجات واحدة واحدة'),'menu link only, no manual catalog entry');
assert.ok(profile.includes("if(L.safeUrl(d.menu||d.menu_url))return''"),'menu link hides duplicated catalog');
console.log('ALL TESTS PASS: slug, stable QR URL after edit, reorder/hide, RTL/LTR, mobile CSS, stand designer, legal pages, editable pricing, storage guards, launch guides');

assert.ok(index.includes('name="deposit_day"')&&index.includes('name="deposit_month"')&&index.includes('name="deposit_ampm"')&&index.includes('تاريخ ووقت عملية الدفع'),'deposit datetime dropdowns');
assert.ok(index.includes('id="logoUploadBtn">ارفع الشعار')&&index.includes('accept="image/png,image/jpeg,image/webp"')&&index.includes('compressLogo')&&index.includes('logoRemoveBtn'),'logo upload button/preview/remove');
assert.ok(admin.includes("startsWith('data:image/')")&&admin.includes("$('logoPreview').src=logoData"),'admin uses uploaded logo');
assert.ok(css.includes('.field-error{display:block')&&css.includes('overflow-wrap:anywhere')&&css.includes('.datetime-grid')&&css.includes('.logo-slot'),'inline error/datetime/logo CSS');
for(const html of[index,admin,profile])assert.ok(html.includes('hamzat-version')&&html.includes('assets/app.js?v=20261224-1245')&&html.includes('assets/style.css?v=20261224-1245'),'cache-busting version');
assert.ok(index.includes('invalid order payload')&&index.includes('failed to fetch'),'exact Arabic save errors');


/* ---- all 14 ease-of-filling proposals + activation path ---- */
assert.strictEqual(L.ACTIVITY_CARDS.length,8,'activity visual cards');
assert.ok(index.includes('activityCards')&&index.includes('applyActivity'),'activity cards adapt fields');
assert.ok(index.includes('hamzat_order_draft_v1')&&index.includes('restoreDraft')&&index.includes('clearDraft();window.open'),'autosave restore/clear after submit');
assert.ok((index.match(/data-same-number=/g)||[]).length>=3,'same WhatsApp for call/wallet/sender');
assert.strictEqual(L.detectLink('https://facebook.com/pizzafresh').field,'facebook');
assert.strictEqual(L.detectLink('https://instagram.com/pizzafresh').field,'instagram');
assert.strictEqual(L.detectLink('https://maps.app.goo.gl/abc').field,'location');
assert.strictEqual(L.detectLink('https://example.com/menu').field,'menu');
assert.strictEqual(L.detectLink('https://ipn.eg/S/test/instapay/1').field,'instapay');
assert.strictEqual(L.detectLink('https://wa.me/201012345678').field,'phone');
assert.ok(index.includes('geoBtn')&&index.includes('navigator.geolocation')&&index.includes('google.com/maps?q='),'geolocation maps link with fallback');
assert.ok(L.COLOR_PALETTES.length>=6&&index.includes('paletteGrid'),'ready palettes');
assert.deepStrictEqual(L.dominantColorsFromPixels(new Uint8ClampedArray([0,122,77,255,0,122,77,255,201,162,39,255,255,255,255,255]),2),['#007a4d','#c9a227']);
assert.strictEqual(L.paletteFromLogoColors(['#007a4d','#c9a227']).accent,'#c9a227');
assert.ok(index.includes('logoColorsBtn')&&index.includes('dominantColorsFromPixels'),'logo colors extract/apply');
assert.ok(index.includes('livePreview1')&&index.includes('livePreview2')&&index.includes('updateLivePreview'),'live preview while typing');
assert.ok(index.includes('إضافات اختيارية'),'optional fields collapsed');
assert.ok((index.match(/class="example"/g)||[]).length>=8,'examples under fields');
assert.ok(L.validateFieldValue('menu','not a link')&&!L.validateFieldValue('menu','https://example.com/menu'),'instant validation helper');
assert.ok(index.includes('instantValidate')&&index.includes('data-error-for'),'instant validation under fields');
const hints=L.importHints('https://facebook.com/pizza-fresh');
assert.strictEqual(hints.field,'facebook');assert.ok(hints.needsReview&&hints.message.includes('مش هنخترع'),'import hints honest review');
assert.ok(index.includes('importLinkBtn')&&index.includes('importHints'),'import from menu/Facebook link');
assert.ok(L.descriptionTemplate({name:'بيتزا فريش',template:'restaurant',area:'سكينة'}).includes('بيتزا فريش — سكينة'));
assert.ok(index.includes('describeBtn')&&index.includes('مش ذكاء اصطناعي'),'local description generator editable');
assert.ok((index.match(/data-help=/g)||[]).length>=12&&index.includes('مش عارف')&&index.includes('هبعتها واتساب بعدين'),'help beside hard fields');
for(const label of['اسم النشاط *','نوع النشاط *','الباقة *','واتساب العميل *','شعار النشاط','رقم الاتصال','فيسبوك','إنستجرام'])assert.ok(index.includes(label+' <button class="help-btn"'),'visible مش عارف beside '+label);
assert.ok(index.includes('id="draftBar"')&&index.includes('id="clearDraftBtn"')&&index.includes("window.addEventListener('pagehide',flushDraft)")&&index.includes('Math.min(2,Math.max(1,parseInt(d.step'),'draft notice/clear/pagehide/step restore');
assert.ok(index.includes('id="importSuggestion"')&&index.includes('طبّق الاقتراح')&&index.includes('showImportSuggestion'),'explicit import suggestion card');
assert.ok(index.includes('مش هيشتغل إلا بعد مراجعة الإيصال والتفعيل')&&index.includes('profile.html?slug=hamzat-page')&&!index.includes('your-page'),'expected link inactive until activation');
const mockOrder={customer_name:'بيتزا فريش',phone:'01012345678',requested_slug:'pizza-fresh',plan:'pro',notes:'note',client_data:{template:'restaurant',tagline:'طعم',area:'سكينة',logo_url:'data:image/webp;base64,AAA',colors:{primary:'#b01e28',accent:'#c9a227',bg:'#fff7f2'},call:'01012345678',menu:'https://example.com/menu',facebook:'https://facebook.com/pf',instagram:'',location:'https://maps.example',review:'',instapay:'x@instapay',wallet:'01012345678',address:'سكينة',hours:'يوميًا',branches:[{name:'الرئيسي',address:'سكينة',whatsapp:'01012345678',location:'https://maps.example'}],offer:{text:'خصم',start:'2026-12-24',end:'2027-01-07'},appointments_enabled:true,order_status:'https://example.com/track',custom_domain:'',short_slug:'',trial_requested:false,buttons:L.defaultButtons()}};
const prof=L.profileFromOrder(mockOrder);
assert.strictEqual(prof.slug,'pizza-fresh');assert.strictEqual(prof.status,'active');
assert.strictEqual(prof.logo_url,mockOrder.client_data.logo_url);assert.strictEqual(prof.data.branches[0].name,'الرئيسي');
assert.strictEqual(prof.data.menu,'https://example.com/menu');assert.strictEqual(prof.colors.primary,'#b01e28');
assert.ok(prof.buttons.length===L.defaultButtons().length&&prof.data.offers[0].ends_at==='2027-01-07');
assert.ok(admin.includes('activateOrderBtn')&&admin.includes('profileFromOrder(loadedOrder)')&&admin.includes('link_create_profile')&&admin.includes('sendClientLinkBtn')&&admin.includes('showResult(profile.slug);drawStand()'),'admin one-click create/activate QR stand WhatsApp');
assert.ok(!/Cap Money|فلوسكاب|capmoney/i.test(index+admin),'still no Cap Money');
console.log('EASE-OF-FILLING TESTS PASS: 14 proposals + expected link + one-click activation profile mapping');

assert.strictEqual(L.expectedSlug({customer_name:'بيتزا فريش',requested_slug:''}),'pizza-fresh','Arabic name auto slug');
assert.strictEqual(L.expectedSlug({customer_name:'زين ماركت'}),'zain-market','Arabic market slug');
assert.ok(index.includes('ensureSlugAvailable')&&index.includes('link_slug_available'),'slug availability before save');
assert.ok(allSql.includes('link_slug_available')&&allSql.includes('already_saved')&&allSql.includes('120000'),'server slug suffix/idempotent/payload');
console.log('ORDER SAVE FIX TESTS PASS: Arabic slug, availability, idempotent retry');

const fixSrc=fs.readFileSync(path.join(__dirname,'assets/fix.js'),'utf8');
const cfgSrc=fs.readFileSync(path.join(__dirname,'assets/config.js'),'utf8');
assert.ok(!fixSrc.includes('201000000000')&&!cfgSrc.includes('201000000000')&&!pricing.includes('201000000000')&&!index.includes('201000000000'),'no WhatsApp placeholder zeros anywhere');
assert.ok(fixSrc.includes('201000783581')&&cfgSrc.includes('201000783581')&&pricing.includes('https://wa.me/201000783581')&&index.includes('wa.me/201000783581'),'owner WhatsApp wa.me/201000783581 everywhere');
assert.ok(index.includes('اضغط على المربع لتأكيد التحويل')&&index.includes('deposit-confirm'),'big deposit checkbox with instruction');
assert.ok(fixSrc.includes('renderPreviewNow')&&fixSrc.includes('pagePreview')&&fixSrc.includes('pv-btn'),'preview renders entered data with clickable links');
assert.ok(css.includes('is-valid')&&css.includes('is-invalid')&&css.includes('#059669')&&css.includes('deposit-confirm'),'valid green / invalid red fields, emerald palette, deposit CSS');
console.log('WHATSAPP/PREVIEW/DEPOSIT/MODERN-COLOR TESTS PASS');
