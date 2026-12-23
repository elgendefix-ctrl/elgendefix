(()=>{
 const cfg=window.APP_CONFIG,db=window.supabase?.createClient(cfg.supabaseUrl,cfg.supabaseAnonKey);
 const root=document.querySelector('#serviceDetail');
 const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const money=v=>Number(v||0).toLocaleString('ar-EG',{maximumFractionDigits:2});
 const icons={'ماوس':'🖱️','كيبورد':'⌨️','سماعة':'🎧','أخرى':'🛠️'};
 async function load(){
  const id=new URLSearchParams(location.search).get('id');
  if(!id||!db){root.innerHTML='<div class="catalog-state">رابط الخدمة غير صحيح. ارجع لقائمة الخدمات واختار خدمة تانية.</div>';return}
  const {data:p,error}=await db.from('service_catalog').select('id,title,device_type,description,price').eq('id',id).eq('is_active',true).maybeSingle();
  if(error||!p){root.innerHTML='<div class="catalog-state">الخدمة دي مش متاحة حاليًا. <a href="booking.html">ارجع لقائمة الخدمات</a></div>';return}
  document.title=p.title+' | ELGANDE T FIX';
  const description=p.description?.trim()||'فحص وصيانة للجهاز مع توضيح الحالة والتكلفة قبل بدء العمل.';
  root.innerHTML='<div class="service-detail-layout"><div class="service-detail-visual"><span class="service-detail-icon">'+(icons[p.device_type]||'🔧')+'</span><span class="service-detail-kicker">ELGANDE T FIX · خدمة جاهزة للحجز</span><span class="service-detail-device">'+esc(p.device_type||'خدمة عامة')+'</span></div><div class="service-detail-copy"><div class="eyebrow">SERVICE DETAILS</div><h1>'+esc(p.title)+'</h1><div class="service-detail-status"><i></i> متاحة للحجز الآن</div><h2>تفاصيل الخدمة</h2><p class="service-detail-description">'+esc(description)+'</p><div class="service-detail-facts"><div><small>نوع الجهاز</small><strong>'+esc(p.device_type||'أخرى')+'</strong></div><div><small>السعر</small><strong>'+money(p.price)+' جنيه</strong></div></div><div class="service-detail-note"><strong>قبل ما تحجز</strong><p>السعر المعروض خاص بالخدمة المحددة. لو ظهر أثناء الفحص عطل إضافي أو احتاج الجهاز شغل مختلف، هنتواصل معاك ونوضح التفاصيل قبل تنفيذ أي تغيير.</p></div><a class="button primary service-detail-cta" href="booking.html?service='+encodeURIComponent(p.id)+'">احجز الخدمة دي <span>←</span></a></div></div>';
 }
 load();
})();