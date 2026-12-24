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
assert.ok(index.includes('معاينة — همزة وصل')&&index.includes('preview-watermark')&&index.includes('pvLogoCanvas')&&index.includes('visibilitychange')&&index.includes('الصفحة النهائية بعد التفعيل نظيفة'),'watermarked protected preview');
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
const hero=index.slice(index.indexOf('simple-hero'),index.indexOf('id="orderCard"'));assert.ok(hero.includes('كل روابطنا في مكان واحد')&&hero.includes('ابدأ صفحتك')&&!hero.includes('إزاي بيشتغل')&&!hero.includes('الباقات'),'first screen minimal');assert.ok(index.indexOf('id="orderCard"')<index.indexOf('عايز تعرف أكتر؟'),'details collapsed below order');

// Contrast pairs must stay readable in light and dark (WCAG ratio >= 4.5)
function lum(hex){const c=hex.replace('#','');const rgb=[0,2,4].map(i=>parseInt(c.slice(i,i+2),16)/255).map(v=>v<=.03928?v/12.92:Math.pow((v+.055)/1.055,2.4));return .2126*rgb[0]+.7152*rgb[1]+.0722*rgb[2]}
function ratio(a,b){const x=lum(a),y=lum(b);return (Math.max(x,y)+.05)/(Math.min(x,y)+.05)}
for(const [bg,fg,label] of [['#ffe1e4','#7a0c16','error'],['#d9f5e3','#063d2a','ok'],['#fff3c4','#4a3500','notice'],['#ffffff','#123126','light surface'],['#0d3526','#f4fff7','dark surface'],['#123f2e','#ffffff','dark field'],['#007a4d','#ffffff','primary button'],['#b01e28','#ffffff','danger button']])assert.ok(ratio(bg,fg)>=4.5,label+' contrast '+ratio(bg,fg).toFixed(2));
assert.ok(css.includes('--err-bg:#ffe1e4')&&css.includes('--err-ink:#7a0c16')&&css.includes('body.dark .notice.err')&&css.includes('input::placeholder'),'explicit contrast overrides');
assert.ok(index.includes('validPhone')&&index.includes('arabicOrderError')&&index.includes('رقم واتساب العميل ناقص'),'phone validation and Arabic order errors');

console.log('ALL TESTS PASS: slug, stable QR URL after edit, reorder/hide, RTL/LTR, mobile CSS, stand designer, legal pages, editable pricing, storage guards, launch guides');
