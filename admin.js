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
  await Promise.all([loadBookings(),loadCatalog(),loadWork(),loadReviews(),loadInquiries()]);
 }
 $('#googleAdminLogin').addEventListener('click',async()=>{
  if(!db){msg($('#loginMessage'),'إعدادات الاتصال بقاعدة البيانات غير مكتملة.',true);return}
  msg($('#loginMessage'),'جاري تحويلك إلى Google...');
  const {error}=await db.auth.signInWithOAuth({provider:'google',options:{redirectTo:location.origin+location.pathname}});
  if(error)msg($('#loginMessage'),'تعذر بدء تسجيل الدخول: '+error.message,true);
 });
 $('#logout').onclick=async()=>{if(db){await db.auth.signOut();await session()}};
 document.querySelectorAll('[data-tab]').forEach(b=>b.onclick=()=>{document.querySelectorAll('[data-tab]').forEach(x=>x.classList.toggle('active',x===b));['bookings','catalog','work','reviews','inquiries'].forEach(k=>$('#'+k+'Tab').hidden=k!==b.dataset.tab)});
 const statuses={
  pending:'قيد المراجعة',
  confirmed:'تمت مراجعة الطلب',
  awaiting_customer_shipment:'في انتظار بوليصة الشحن',
  customer_shipped:'الجهاز في طريقه إلينا',
  received:'تم استلام الجهاز',
  diagnosing:'جاري فحص الجهاز',
  in_progress:'جاري الصيانة',
  ready:'الصيانة اكتملت',
  return_shipped:'تم شحن الجهاز للعميل',
  completed:'تم التسليم',
  cancelled:'ملغي'
 };
 async function loadBookings(){
  const {data,error}=await db.from('bookings').select('*').neq('status','cancelled').order('created_at',{ascending:false});
  const root=$('#bookingsList');if(error){root.textContent='تعذر تحميل الطلبات.';return}
  const ids=[...new Set((data||[]).map(x=>x.user_id).filter(Boolean))];
  const {data:profiles}=ids.length?await db.from('profiles').select('id,email,full_name').in('id',ids):{data:[]};
  const profileMap=Object.fromEntries((profiles||[]).map(p=>[p.id,p]));
  const {data:eventRows}=await db.from('booking_tracking_events').select('booking_id,title,created_at').order('created_at',{ascending:true});
  const grouped={};
  (eventRows||[]).forEach(ev=>(grouped[ev.booking_id]??=[]).push(ev));
  const rows=await Promise.all((data||[]).map(async x=>{
   let proof='',completionProof='',waybill='',returnWaybill='';
   if(x.payment_proof_path){const {data:signed}=await db.storage.from('payment-proofs').createSignedUrl(x.payment_proof_path,300);if(signed?.signedUrl)proof='<p><a class="mini-action" target="_blank" rel="noreferrer" href="'+esc(signed.signedUrl)+'">عرض صورة التحويل الأولية</a></p>'}if(x.completion_payment_proof_path){const {data:signed}=await db.storage.from('payment-proofs').createSignedUrl(x.completion_payment_proof_path,300);if(signed?.signedUrl)completionProof='<p><a class="mini-action" target="_blank" rel="noreferrer" href="'+esc(signed.signedUrl)+'">عرض صورة تحويل InstaPay بعد اكتمال الصيانة</a></p>'}
   if(x.inbound_waybill_path){const {data:signed}=await db.storage.from('shipment-waybills').createSignedUrl(x.inbound_waybill_path,300);if(signed?.signedUrl)waybill='<p><a class="mini-action" target="_blank" rel="noreferrer" href="'+esc(signed.signedUrl)+'">عرض بوليصة شحن العميل</a></p>'}
   if(x.return_waybill_path){const {data:signed}=await db.storage.from('shipment-waybills').createSignedUrl(x.return_waybill_path,300);if(signed?.signedUrl)returnWaybill='<p><a class="mini-action" target="_blank" rel="noreferrer" href="'+esc(signed.signedUrl)+'">عرض بوليصة الإرجاع</a></p>'}
   const service=x.service_product_title?'<p><strong>'+esc(x.service_product_title)+'</strong> · '+Number(x.service_price||0).toLocaleString('ar-EG')+' جنيه</p>':'';
   const inbound=(x.inbound_carrier||x.inbound_tracking_number)?'<p>شحن العميل: <strong>'+esc(x.inbound_carrier||'شركة غير محددة')+'</strong> · رقم التتبع: '+esc(x.inbound_tracking_number||'—')+'</p>':'';
   const outbound=(x.return_carrier||x.return_tracking_number)?'<p>شحنة الإرجاع: <strong>'+esc(x.return_carrier||'شركة غير محددة')+'</strong> · رقم التتبع: '+esc(x.return_tracking_number||'—')+'</p>':'';
   const history=(grouped[x.id]||[]).map(ev=>'<small class="admin-tracking-event">'+esc(ev.title)+' · '+new Date(ev.created_at).toLocaleString('ar-EG')+'</small>').join('');
   const profile=profileMap[x.user_id];const account=profile?.email||profile?.full_name||(x.user_id?'حساب عميل مسجل':'طلب قديم غير مربوط بحساب');return '<article class="admin-item booking-admin-item"><div><b>'+esc(x.customer_name)+'</b><p class="admin-account-ref"><strong>الحساب:</strong> '+esc(account)+'</p><p>'+esc(x.phone)+' · '+esc(x.device_type)+' · '+esc(x.preferred_date||'بدون موعد')+'</p>'+service+'<p>'+esc(x.issue)+'</p>'+proof+completionProof+inbound+waybill+outbound+returnWaybill+'<small>'+new Date(x.created_at).toLocaleString('ar-EG')+'</small><div class="admin-tracking-history">'+history+'</div></div><div>'+(x.status==='completed'?'<span class="admin-lock-status">تم التسليم · مقفول</span>':'<select data-status="'+x.id+'">'+Object.entries(statuses).map(([k,v])=>'<option value="'+k+'" '+(x.status===k?'selected':'')+'>'+v+'</option>').join('')+'</select>')+'</div></article>';
  }));
  root.innerHTML=rows.length?rows.join(''):'<p>لا توجد طلبات حتى الآن.</p>';
  root.querySelectorAll('[data-status]').forEach(s=>s.onchange=async()=>{
   const patch={status:s.value};
   if(s.value==='return_shipped'){
    const carrier=prompt('اكتب اسم شركة الشحن اللي هترجع الجهاز للعميل:');
    if(!carrier?.trim()){await loadBookings();return}
    const tracking=prompt('اكتب رقم بوليصة / تتبع شحنة الإرجاع:');
    if(!tracking?.trim()){await loadBookings();return}
    patch.return_carrier=carrier.trim();patch.return_tracking_number=tracking.trim();
   }
   const {error}=await db.from('bookings').update(patch).eq('id',s.dataset.status);
   if(error){alert('فشل تحديث حالة الطلب: '+error.message);await loadBookings()}
   else await loadBookings();
  });
 }
 async function loadCatalog(){
  const {data,error}=await db.from('service_catalog').select('*').order('created_at',{ascending:false});
  const root=$('#catalogList');if(error){root.textContent='تعذر تحميل الخدمات والأسعار.';return}
  root.innerHTML=data?.length?data.map(x=>'<article class="admin-item"><div><b>'+esc(x.title)+'</b><p>'+esc(x.device_type)+' · '+Number(x.price).toLocaleString('ar-EG')+' جنيه</p><small>'+(x.is_active?'متاحة للعملاء':'مخفية')+'</small></div><div><button class="mini-action" data-catalog-toggle="'+x.id+'" data-active="'+(!x.is_active)+'">'+(x.is_active?'إخفاء':'تفعيل')+'</button> <button class="mini-action" data-catalog-edit="'+x.id+'" data-price="'+x.price+'">تعديل السعر</button> <button class="mini-danger" data-catalog-delete="'+x.id+'">حذف</button></div></article>').join(''):'<p>لم تتم إضافة خدمات بعد.</p>';
  root.querySelectorAll('[data-catalog-toggle]').forEach(b=>b.onclick=async()=>{const {error}=await db.from('service_catalog').update({is_active:b.dataset.active==='true'}).eq('id',b.dataset.catalogToggle);if(error)alert('تعذر تحديث الخدمة');else loadCatalog()});
  root.querySelectorAll('[data-catalog-edit]').forEach(b=>b.onclick=async()=>{const value=prompt('اكتب السعر الجديد بالجنيه:',b.dataset.price);if(value===null)return;const price=Number(value);if(!Number.isFinite(price)||price<0)return alert('اكتب سعر صحيح');const {error}=await db.from('service_catalog').update({price,updated_at:new Date().toISOString()}).eq('id',b.dataset.catalogEdit);if(error)alert('تعذر تعديل السعر');else loadCatalog()});
  root.querySelectorAll('[data-catalog-delete]').forEach(b=>b.onclick=async()=>{if(!confirm('حذف الخدمة من القائمة؟'))return;const {error}=await db.from('service_catalog').delete().eq('id',b.dataset.catalogDelete);if(error)alert('تعذر حذف الخدمة');else loadCatalog()});
 }
 $('#catalogForm').addEventListener('submit',async e=>{
  e.preventDefault();const form=e.currentTarget,out=$('#catalogMessage'),d=Object.fromEntries(new FormData(form));d.price=Number(d.price);
  const {error}=await db.from('service_catalog').insert(d);
  if(error){msg(out,'تعذر إضافة الخدمة: '+error.message,true);return}
  form.reset();msg(out,'تمت إضافة الخدمة والسعر بنجاح.');await loadCatalog();
 });
 async function loadWork(){const {data,error}=await db.from('service_records').select('*').order('created_at',{ascending:false});const root=$('#adminWorkList');if(error){root.textContent='تعذر تحميل الأعمال.';return}root.innerHTML=data.length?data.map(x=>'<article class="admin-item"><div><b>'+esc(x.title)+'</b><p>'+esc(x.device_type)+' — '+esc(x.description)+'</p><small>'+(x.is_published?'منشور':'مخفي')+'</small></div><div><button class="mini-action" data-pub="'+x.id+'" data-v="'+(!x.is_published)+'">'+(x.is_published?'إخفاء':'نشر')+'</button> <button class="mini-danger" data-del="'+x.id+'">حذف</button></div></article>').join(''):'<p>لا توجد أعمال.</p>';root.querySelectorAll('[data-pub]').forEach(b=>b.onclick=async()=>{const {error}=await db.from('service_records').update({is_published:b.dataset.v==='true'}).eq('id',b.dataset.pub);if(error)alert('تعذر تحديث النشر');else loadWork()});root.querySelectorAll('[data-del]').forEach(b=>b.onclick=async()=>{if(confirm('حذف العمل؟')){const {error}=await db.from('service_records').delete().eq('id',b.dataset.del);if(error)alert('تعذر الحذف');else loadWork()}})}
 $('#workForm').addEventListener('submit',async e=>{e.preventDefault();const form=e.currentTarget,d=Object.fromEntries(new FormData(form)),file=d.image;delete d.image;const out=$('#workMessage');let image_url=null;if(file&&file.size){if(file.size>5*1024*1024){msg(out,'حجم الصورة أكبر من 5 ميجابايت.',true);return}const ext=file.name.split('.').pop().toLowerCase(),path=Date.now()+'-'+crypto.randomUUID()+'.'+ext,{error}=await db.storage.from('portfolio').upload(path,file,{contentType:file.type,upsert:false});if(error){msg(out,'فشل رفع الصورة. تأكد من صلاحية المدير.',true);return}image_url=db.storage.from('portfolio').getPublicUrl(path).data.publicUrl}const {error}=await db.from('service_records').insert({...d,image_url,is_published:true});if(error){msg(out,'تعذر حفظ العمل.',true);return}form.reset();msg(out,'تم نشر العمل بنجاح.');await loadWork()});
 async function loadReviews(){const {data,error}=await db.from('reviews').select('*').order('created_at',{ascending:false});const root=$('#adminReviewsList');if(error){root.textContent='تعذر تحميل التقييمات.';return}root.innerHTML=data.length?data.map(x=>'<article class="admin-item"><div><b>'+esc(x.customer_name)+' · '+('★'.repeat(x.rating))+'</b><p>'+esc(x.comment)+'</p><small>'+(x.is_published?'منشور':'بانتظار الموافقة')+'</small></div><div><button data-review="'+x.id+'" data-publish="'+(!x.is_published)+'" class="mini-action">'+(x.is_published?'إخفاء':'نشر')+'</button><button data-delete-review="'+x.id+'" class="mini-danger">حذف</button></div></article>').join(''):'<p>لا توجد تقييمات.</p>';root.querySelectorAll('[data-review]').forEach(b=>b.onclick=async()=>{const {error}=await db.from('reviews').update({is_published:b.dataset.publish==='true'}).eq('id',b.dataset.review);if(error)alert('تعذر تحديث التقييم');else loadReviews()});root.querySelectorAll('[data-delete-review]').forEach(b=>b.onclick=async()=>{if(confirm('حذف التقييم؟')){const {error}=await db.from('reviews').delete().eq('id',b.dataset.deleteReview);if(error)alert('تعذر الحذف');else loadReviews()}})}

 async function loadInquiries(){const {data,error}=await db.from('inquiries').select('*').order('created_at',{ascending:false});const root=$('#adminInquiriesList');if(error){root.textContent='تعذر تحميل الاستفسارات.';return}const states={new:'جديد',in_progress:'جاري المتابعة',answered:'تم الرد',closed:'مغلق'};root.innerHTML=data.length?data.map(x=>'<article class="admin-item"><div><b>'+esc(x.customer_name)+' · '+esc(x.phone)+'</b><p><strong>'+esc(x.subject)+'</strong></p><p>'+esc(x.message)+'</p><small>'+new Date(x.created_at).toLocaleString('ar-EG')+'</small></div><div><select data-inquiry-status="'+x.id+'">'+Object.entries(states).map(([k,v])=>'<option value="'+k+'" '+(x.status===k?'selected':'')+'>'+v+'</option>').join('')+'</select></div></article>').join(''):'<p>لا توجد استفسارات حتى الآن.</p>';root.querySelectorAll('[data-inquiry-status]').forEach(s=>s.onchange=async()=>{const {error}=await db.from('inquiries').update({status:s.value}).eq('id',s.dataset.inquiryStatus);if(error)alert('فشل تحديث حالة الاستفسار');else await loadInquiries()})}
 db?.auth.onAuthStateChange((event)=>{if(event==='SIGNED_IN'||event==='TOKEN_REFRESHED')Promise.resolve().then(()=>session());else if(event==='SIGNED_OUT'){login.hidden=false;dash.hidden=true}});session();
})();