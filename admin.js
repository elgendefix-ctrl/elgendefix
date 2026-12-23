(() => {
 const c=window.APP_CONFIG,db=window.supabase?.createClient(c.supabaseUrl,c.supabaseAnonKey),$=s=>document.querySelector(s),login=$('#loginPanel'),dash=$('#dashboard');
 const msg=(el,t,err=false)=>{el.textContent=t;el.classList.toggle('error',err)},esc=s=>String(s??'').replace(/[&<>"']/g,x=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[x]));
 async function verifyAdmin(){
  const {data:userData,error:userError}=await db.auth.getUser();
  if(userError)return {isAdmin:false,error:userError};
  const user=userData?.user;
  if(!user)return {isAdmin:false,user:null};
  const {data,error}=await db.from('admin_users').select('user_id').eq('user_id',user.id).maybeSingle();
  if(error)return {isAdmin:false,user,error};
  const {data:profile}=await db.from('profiles').select('full_name,avatar_url').eq('id',user.id).maybeSingle();
  return {isAdmin:!!data,user,profile};
 }
 async function runSession(){
  if(!db){login.hidden=false;dash.hidden=true;msg($('#loginMessage'),'إعدادات الاتصال بقاعدة البيانات غير مكتملة.',true);return}
  const {data,error}=await db.auth.getSession();
  if(error){login.hidden=false;dash.hidden=true;msg($('#loginMessage'),'تعذر قراءة جلسة الدخول: '+error.message,true);return}
  if(data.session){
   const check=await verifyAdmin();
   if(check.error){login.hidden=false;dash.hidden=true;msg($('#loginMessage'),'فشل التحقق من صلاحيات الأدمن بسبب قاعدة البيانات: '+check.error.message,true);return}
   if(check.isAdmin){await showDash(check.user,check.profile);return}
   await db.auth.signOut();
   login.hidden=false;dash.hidden=true;
   msg($('#loginMessage'),'الحساب غير موجود في قائمة المسؤولين. تأكد أنك تستخدم elgendefix@gmail.com.',true);
  }else{login.hidden=false;dash.hidden=true}
 }
 let sessionPromise=null;
 function session(){if(sessionPromise)return sessionPromise;sessionPromise=runSession().finally(()=>{sessionPromise=null});return sessionPromise}
 async function showDash(user,profile){
  login.hidden=true;dash.hidden=false;
  $('#adminEmail').textContent=(profile?.full_name||user.user_metadata?.full_name||'المسؤول')+' · '+(user.email||'');
  await Promise.all([loadBookings(),loadWork(),loadReviews(),loadInquiries()]);
 }
 $('#googleAdminLogin').addEventListener('click',async()=>{
  if(!db){msg($('#loginMessage'),'إعدادات الاتصال بقاعدة البيانات غير مكتملة.',true);return}
  msg($('#loginMessage'),'جاري تحويلك إلى Google...');
  const {error}=await db.auth.signInWithOAuth({provider:'google',options:{redirectTo:location.origin+location.pathname}});
  if(error)msg($('#loginMessage'),'تعذر بدء تسجيل الدخول: '+error.message,true);
 });
 $('#logout').onclick=async()=>{if(db){await db.auth.signOut();await session()}};
 document.querySelectorAll('[data-tab]').forEach(b=>b.onclick=()=>{document.querySelectorAll('[data-tab]').forEach(x=>x.classList.toggle('active',x===b));['bookings','work','reviews','inquiries'].forEach(k=>$('#'+k+'Tab').hidden=k!==b.dataset.tab)});
 const statuses={pending:'قيد المراجعة',confirmed:'تم التأكيد',in_progress:'جاري الصيانة',completed:'مكتمل',cancelled:'ملغي'};
 async function loadBookings(){const {data,error}=await db.from('bookings').select('*').order('created_at',{ascending:false});const root=$('#bookingsList');if(error){root.textContent='تعذر تحميل الطلبات.';return}root.innerHTML=data.length?data.map(x=>'<article class="admin-item"><div><b>'+esc(x.customer_name)+'</b><p>'+esc(x.phone)+' · '+esc(x.device_type)+' · '+esc(x.preferred_date||'بدون موعد')+'</p><p>'+esc(x.issue)+'</p><small>'+new Date(x.created_at).toLocaleString('ar-EG')+'</small></div><div><select data-status="'+x.id+'">'+Object.entries(statuses).map(([k,v])=>'<option value="'+k+'" '+(x.status===k?'selected':'')+'>'+v+'</option>').join('')+'</select></div></article>').join(''):'<p>لا توجد طلبات حتى الآن.</p>';root.querySelectorAll('[data-status]').forEach(s=>s.onchange=async()=>{const {error}=await db.from('bookings').update({status:s.value}).eq('id',s.dataset.status);if(error)alert('فشل تحديث الحالة');else await loadBookings()})}
 async function loadWork(){const {data,error}=await db.from('service_records').select('*').order('created_at',{ascending:false});const root=$('#adminWorkList');if(error){root.textContent='تعذر تحميل الأعمال.';return}root.innerHTML=data.length?data.map(x=>'<article class="admin-item"><div><b>'+esc(x.title)+'</b><p>'+esc(x.device_type)+' — '+esc(x.description)+'</p><small>'+(x.is_published?'منشور':'مخفي')+'</small></div><div><button class="mini-action" data-pub="'+x.id+'" data-v="'+(!x.is_published)+'">'+(x.is_published?'إخفاء':'نشر')+'</button> <button class="mini-danger" data-del="'+x.id+'">حذف</button></div></article>').join(''):'<p>لا توجد أعمال.</p>';root.querySelectorAll('[data-pub]').forEach(b=>b.onclick=async()=>{const {error}=await db.from('service_records').update({is_published:b.dataset.v==='true'}).eq('id',b.dataset.pub);if(error)alert('تعذر تحديث النشر');else loadWork()});root.querySelectorAll('[data-del]').forEach(b=>b.onclick=async()=>{if(confirm('حذف العمل؟')){const {error}=await db.from('service_records').delete().eq('id',b.dataset.del);if(error)alert('تعذر الحذف');else loadWork()}})}
 $('#workForm').addEventListener('submit',async e=>{e.preventDefault();const form=e.currentTarget,d=Object.fromEntries(new FormData(form)),file=d.image;delete d.image;const out=$('#workMessage');let image_url=null;if(file&&file.size){if(file.size>5*1024*1024){msg(out,'حجم الصورة أكبر من 5 ميجابايت.',true);return}const ext=file.name.split('.').pop().toLowerCase(),path=Date.now()+'-'+crypto.randomUUID()+'.'+ext,{error}=await db.storage.from('portfolio').upload(path,file,{contentType:file.type,upsert:false});if(error){msg(out,'فشل رفع الصورة. تأكد من صلاحية المدير.',true);return}image_url=db.storage.from('portfolio').getPublicUrl(path).data.publicUrl}const {error}=await db.from('service_records').insert({...d,image_url,is_published:true});if(error){msg(out,'تعذر حفظ العمل.',true);return}form.reset();msg(out,'تم نشر العمل بنجاح.');await loadWork()});
 async function loadReviews(){const {data,error}=await db.from('reviews').select('*').order('created_at',{ascending:false});const root=$('#adminReviewsList');if(error){root.textContent='تعذر تحميل التقييمات.';return}root.innerHTML=data.length?data.map(x=>'<article class="admin-item"><div><b>'+esc(x.customer_name)+' · '+('★'.repeat(x.rating))+'</b><p>'+esc(x.comment)+'</p><small>'+(x.is_published?'منشور':'بانتظار الموافقة')+'</small></div><div><button data-review="'+x.id+'" data-publish="'+(!x.is_published)+'" class="mini-action">'+(x.is_published?'إخفاء':'نشر')+'</button><button data-delete-review="'+x.id+'" class="mini-danger">حذف</button></div></article>').join(''):'<p>لا توجد تقييمات.</p>';root.querySelectorAll('[data-review]').forEach(b=>b.onclick=async()=>{const {error}=await db.from('reviews').update({is_published:b.dataset.publish==='true'}).eq('id',b.dataset.review);if(error)alert('تعذر تحديث التقييم');else loadReviews()});root.querySelectorAll('[data-delete-review]').forEach(b=>b.onclick=async()=>{if(confirm('حذف التقييم؟')){const {error}=await db.from('reviews').delete().eq('id',b.dataset.deleteReview);if(error)alert('تعذر الحذف');else loadReviews()}})}

 async function loadInquiries(){const {data,error}=await db.from('inquiries').select('*').order('created_at',{ascending:false});const root=$('#adminInquiriesList');if(error){root.textContent='تعذر تحميل الاستفسارات.';return}const states={new:'جديد',in_progress:'جاري المتابعة',answered:'تم الرد',closed:'مغلق'};root.innerHTML=data.length?data.map(x=>'<article class="admin-item"><div><b>'+esc(x.customer_name)+' · '+esc(x.phone)+'</b><p><strong>'+esc(x.subject)+'</strong></p><p>'+esc(x.message)+'</p><small>'+new Date(x.created_at).toLocaleString('ar-EG')+'</small></div><div><select data-inquiry-status="'+x.id+'">'+Object.entries(states).map(([k,v])=>'<option value="'+k+'" '+(x.status===k?'selected':'')+'>'+v+'</option>').join('')+'</select></div></article>').join(''):'<p>لا توجد استفسارات حتى الآن.</p>';root.querySelectorAll('[data-inquiry-status]').forEach(s=>s.onchange=async()=>{const {error}=await db.from('inquiries').update({status:s.value}).eq('id',s.dataset.inquiryStatus);if(error)alert('فشل تحديث حالة الاستفسار');else await loadInquiries()})}
 db?.auth.onAuthStateChange((event)=>{if(event==='SIGNED_IN'||event==='TOKEN_REFRESHED')Promise.resolve().then(()=>session());else if(event==='SIGNED_OUT'){login.hidden=false;dash.hidden=true}});session();
})();