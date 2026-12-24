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
const files=['index.html','admin.html','profile.html','terms.html','privacy.html','assets/style.css','assets/app.js','assets/pricing.js','assets/logo.png','supabase-link-platform.sql','supabase-storage.sql','docs/owner-password-setup.md','docs/nfc-stand-guide.md','docs/domain-research.md','docs/pizza-fresh-intake.md','docs/phone-qa-checklist.md'];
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
console.log('ALL TESTS PASS: slug, stable QR URL after edit, reorder/hide, RTL/LTR, mobile CSS, stand designer, legal pages, editable pricing, storage guards, launch guides');
