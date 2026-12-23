(() => {
 const cfg=window.APP_CONFIG||{};
 const ready=cfg.supabaseUrl&&cfg.supabaseAnonKey&&window.supabase;
 const db=ready?window.supabase.createClient(cfg.supabaseUrl,cfg.supabaseAnonKey):null;
 const $=s=>document.querySelector(s);
 $('#year').textContent=new Date().getFullYear();
 const say=(el,msg,error=false)=>{el.textContent=msg;el.classList.toggle('error',error)};
 async function loadPublic(){
  if(!db)return;
  const [work,reviews]=await Promise.all([
   db.from('service_records').select('id,title,device_type,description,image_url').eq('is_published',true).order('created_at',{ascending:false}).limit(9),
   db.from('reviews').select('id,customer_name,rating,comment').eq('is_published',true).order('created_at',{ascending:false}).limit(12)
  ]);
  if(!work.error&&work.data.length)$('#workGrid').innerHTML=work.data.map(x=>'<article class="work-card">'+(x.image_url?'<img loading="lazy" src="'+escapeAttr(x.image_url)+'" alt="'+escapeAttr(x.title)+'">':'<div class="work-placeholder">ELGENDE FIX</div>')+'<div><h3>'+escapeHtml(x.title)+'</h3><p>'+escapeHtml(x.device_type)+' — '+escapeHtml(x.description)+'</p></div></article>').join('');
  if(!reviews.error&&reviews.data.length)$('#reviewsGrid').innerHTML=reviews.data.map(x=>'<article class="review-card"><strong>'+escapeHtml(x.customer_name)+'</strong><div class="rating">'+('★'.repeat(x.rating))+('☆'.repeat(5-x.rating))+'</div><p>'+escapeHtml(x.comment)+'</p></article>').join('');
 }
 function escapeHtml(s){return String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));}
 function escapeAttr(s){return escapeHtml(s);}
 $('#bookingForm').addEventListener('submit',async e=>{
  e.preventDefault();const form=e.currentTarget,msg=$('#bookingMessage'),b=form.querySelector('button');
  if(!db){say(msg,'الاتصال بقاعدة البيانات غير جاهز. راجع إعدادات config.js.',true);return;}
  const d=Object.fromEntries(new FormData(form));if(!d.preferred_date)d.preferred_date=null;
  b.disabled=true;b.textContent='جاري إرسال الطلب...';
  const {error}=await db.from('bookings').insert(d);
  b.disabled=false;b.innerHTML='إرسال طلب الصيانة <span>←</span>';
  if(error){say(msg,'حصلت مشكلة أثناء إرسال الطلب. جرّب تاني أو تواصل معانا مباشرة.',true);return;}
  form.reset();say(msg,'تم استلام طلبك بنجاح! هنراجع البيانات ونتواصل معاك لتأكيد الموعد.');
 });
 $('#reviewForm').addEventListener('submit',async e=>{
  e.preventDefault();const form=e.currentTarget,msg=$('#reviewMessage'),b=form.querySelector('button');
  if(!db){say(msg,'الاتصال بقاعدة البيانات غير جاهز.',true);return;}
  const d=Object.fromEntries(new FormData(form));d.rating=Number(d.rating);b.disabled=true;
  const {error}=await db.from('reviews').insert({...d,is_published:false});
  b.disabled=false;if(error){say(msg,'تعذر إرسال التقييم. حاول مرة تانية.',true);return;}
  form.reset();say(msg,'شكرًا ليك! تقييمك وصل وهيظهر بعد المراجعة.');
 });
 loadPublic();
})();