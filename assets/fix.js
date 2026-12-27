(function(){
'use strict';
function ready(fn){if(document.readyState!=='loading'){fn();}else{document.addEventListener('DOMContentLoaded',fn);}}
ready(function(){
var form=document.getElementById('orderForm');
var sel=document.getElementById('orderTemplate');
var box=document.getElementById('activityCards');
var tplMap={'مطعم':'restaurant','كافيه':'cafe','محل':'shop','مكتبة':'library','عيادة':'clinic','صالون':'salon','شركة':'company','صفحة شخصية':'personal'};
function mapTpl(v){if(!v)return 'restaurant';if(tplMap[v])return tplMap[v];return v;}
function mapPlan(v){var s=String(v||'');if(s.indexOf('VIP')>-1)return 'vip';if(s.indexOf('احترافية')>-1)return 'pro';if(s==='basic'||s==='pro'||s==='vip')return s;return 'basic';}
function syncCards(){if(!box||!sel)return;var v=sel.value;box.querySelectorAll('.activity-card').forEach(function(b){var on=b.dataset.value===v;b.classList.toggle('on',on);b.setAttribute('aria-pressed',on?'true':'false');});var h=document.getElementById('activityHint');if(h&&v)h.textContent='تم اختيار: '+v;}
if(sel){var lab=sel.closest('label');if(lab)lab.classList.remove('sr-only');sel.classList.remove('sr-only');if(!sel.value){for(var i=0;i<sel.options.length;i++){if(sel.options[i].value){sel.selectedIndex=i;break;}}}sel.addEventListener('change',syncCards);}
if(box&&sel&&!box.querySelector('.activity-card')){Array.prototype.forEach.call(sel.options,function(o){if(!o.value)return;var b=document.createElement('button');b.type='button';b.className='activity-card';b.dataset.value=o.value;b.textContent=o.text;b.setAttribute('aria-pressed','false');b.addEventListener('click',function(){sel.value=o.value;sel.dispatchEvent(new Event('change',{bubbles:true}));syncCards();});box.appendChild(b);});}
syncCards();
var current=1;
function showStep(n){current=n;document.querySelectorAll('[data-step]').forEach(function(s){var on=+s.dataset.step===n;s.hidden=!on;s.style.display=on?'':'none';});var card=document.getElementById('orderCard');if(card)card.scrollIntoView({behavior:'smooth',block:'start'});}
function validStep(n){var sec=document.querySelector('[data-step="'+n+'"]');if(!sec)return true;var ok=true;sec.querySelectorAll('[required]').forEach(function(el){if(el.type==='checkbox'){if(!el.checked){ok=false;el.focus();}}else if(!String(el.value||'').trim()){ok=false;el.focus();if(el.reportValidity)el.reportValidity();}});return ok;}
function phoneEl(){return form?form.querySelector('[name="phone"],[name="whatsapp"]'):null;}
function validPhone(){var p=phoneEl();if(!p)return true;var d=p.value.replace(/\D/g,'');var good=/^01[0125]\d{8}$/.test(d)||/^201[0125]\d{8}$/.test(d);if(!good){p.focus();if(p.reportValidity)p.reportValidity();alert('من فضلك اكتب رقم واتساب مصري صحيح، مثال: 01012345678');}return good;}
if(form){
document.querySelectorAll('[data-next]').forEach(function(b){b.addEventListener('click',function(e){e.preventDefault();e.stopImmediatePropagation();var t=+b.dataset.next||current+1;if(t>1&&!validPhone())return;if(!validStep(current))return;showStep(t);},true);});
document.querySelectorAll('[data-back],[data-prev],[data-previous]').forEach(function(b){b.addEventListener('click',function(e){e.preventDefault();e.stopImmediatePropagation();showStep(Math.max(1,current-1));},true);});
var cp=document.getElementById('confirmPreview');if(cp)cp.addEventListener('click',function(e){e.preventDefault();showStep(4);},true);
document.querySelectorAll('[data-confirm-preview]').forEach(function(b){b.addEventListener('click',function(e){e.preventDefault();showStep(4);},true);});
if(document.querySelector('[data-step="1"]'))showStep(1);
document.querySelectorAll('[data-copy]').forEach(function(b){b.addEventListener('click',function(){var t=b.dataset.copy||'';if(navigator.clipboard)navigator.clipboard.writeText(t);b.textContent='تم النسخ';},true);});
form.addEventListener('submit',function(e){e.preventDefault();e.stopPropagation();e.stopImmediatePropagation();for(var s=1;s<=4;s++){if(document.querySelector('[data-step="'+s+'"]')&&!validStep(s)){showStep(s);return;}}if(!validPhone()){showStep(1);return;}var fd=new FormData(form);function g(k){var v=fd.get(k);return v==null?'':String(v).trim();}var C=window.LINK_PLATFORM_CONFIG||{};var payload={business_name:g('name')||g('business_name'),whatsapp:g('phone')||g('whatsapp'),template:mapTpl(g('template')||(sel?sel.value:'')),plan:mapPlan(g('plan')),slug:g('requested_slug')||g('slug'),deposit_amount:g('deposit_amount')||'200',deposit_sender:g('deposit_sender'),deposit_reference:g('deposit_reference'),deposit_confirmed:!!form.querySelector('[name="deposit_confirmed"]:checked'),source:location.href};function showMsg(m){var el=document.getElementById('orderSuccess')||document.getElementById('orderMsg');if(el){el.hidden=false;el.style.display='block';el.textContent=m;el.scrollIntoView({behavior:'smooth'});}else{alert(m);}}function wa(){var txt='طلب صفحة جديدة: '+(payload.business_name||'')+' | النشاط: '+payload.template+' | الباقة: '+payload.plan+' | واتساب: '+payload.whatsapp+' | الرابط: '+payload.slug;var num=String(C.whatsapp||'201000000000').replace(/\D/g,'');window.open('https://wa.me/'+num+'?text='+encodeURIComponent(txt),'_blank');showMsg('تم تجهيز طلبك — أكمل الإرسال عبر واتساب لإتمام الحجز.');}if(C.SUPABASE_URL&&C.SUPABASE_ANON_KEY){fetch(String(C.SUPABASE_URL).replace(/\/$/,'')+'/rest/v1/rpc/create_order',{method:'POST',headers:{'Content-Type':'application/json',apikey:C.SUPABASE_ANON_KEY,Authorization:'Bearer '+C.SUPABASE_ANON_KEY},body:JSON.stringify(payload)}).then(function(r){if(r.ok){showMsg('تم استلام طلبك بنجاح. هنبعتلك الرابط على واتساب بعد تأكيد العربون.');showStep(5);}else{wa();}}).catch(function(){wa();});}else{wa();}},true);
}
});
})();
