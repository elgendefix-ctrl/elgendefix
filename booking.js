(()=>{
 const c=window.APP_CONFIG,db=window.supabase?.createClient(c.supabaseUrl,c.supabaseAnonKey),$=s=>document.querySelector(s);
 const form=$('#bookingForm'),authRequired=$('#bookingAuthRequired'),accountNotice=$('#bookingAccountNotice');
 const say=(m,e=false)=>{const x=$('#bookingMessage');x.textContent=m;x.classList.toggle('error',e)};
 const esc=s=>String(s??'').replace(/[&<>"']/g,x=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[x]));
 const date=$('[name="preferred_date"]');if(date)date.min=new Date().toISOString().slice(0,10);
 const catalog=$('#serviceProduct'),price=$('#servicePrice'),proof=$('#paymentProof'),preview=$('#paymentPreview');
 const grid=$('#serviceGrid'),empty=$('#catalogEmpty'),count=$('#catalogCount'),search=$('#serviceSearch'),sort=$('#serviceSort'),filters=$('#serviceFilters'),selectedBox=$('#selectedServiceSummary');
 let products=[],activeDevice='all',currentUser=null;
 const iconFor=t=>({'ماوس':'🖱️','كيبورد':'⌨️','سماعة':'🎧','أخرى':'🛠️'}[t]||'🔧');
 const money=v=>Number(v||0).toLocaleString('ar-EG',{maximumFractionDigits:2});
 function renderCatalog(){
  if(!grid)return;
  const term=(search?.value||'').trim().toLocaleLowerCase('ar');
  let rows=products.filter(p=>(activeDevice==='all'||p.device_type===activeDevice)&&(!term||[p.title,p.description,p.device_type].join(' ').toLocaleLowerCase('ar').includes(term)));
  if(sort?.value==='price-low')rows.sort((a,b)=>Number(a.price)-Number(b.price));
  else if(sort?.value==='price-high')rows.sort((a,b)=>Number(b.price)-Number(a.price));
  else if(sort?.value==='name')rows.sort((a,b)=>a.title.localeCompare(b.title,'ar'));
  count.textContent=products.length?('متاح '+products.length+' خدمة'):'الخدمات والأسعار';
  empty.hidden=rows.length!==0;
  grid.innerHTML=rows.length?rows.map(p=>{
   const chosen=catalog.value===p.id;
   return '<article class="shop-card"><div class="shop-image"><span class="shop-badge">خدمة صيانة</span><span class="shop-visual" aria-hidden="true">'+iconFor(p.device_type)+'</span><span class="shop-image-caption">'+esc(p.device_type||'خدمة عامة')+'</span></div><div class="shop-card-body"><div class="shop-meta"><span>'+esc(p.device_type||'أخرى')+'</span><span class="shop-available">متاحة للحجز</span></div><h3>'+esc(p.title)+'</h3><p>'+(esc(p.description)||'فحص وصيانة للجهاز مع توضيح التفاصيل قبل بدء العمل.')+'</p><div class="shop-price">'+money(p.price)+' <small>جنيه</small></div><div class="shop-card-actions"><a class="shop-details-button" href="service.html?id='+encodeURIComponent(p.id)+'">عرض التفاصيل الكاملة ↗</a><button class="shop-select-button'+(chosen?' is-selected':'')+'" type="button" data-select-service="'+esc(p.id)+'">'+(chosen?'تم اختيار الخدمة ✓':'اختار الخدمة')+'</button></div></div></article>';
  }).join(''):'';
  const chosen=products.find(p=>p.id===catalog.value);
  selectedBox.hidden=!chosen;
  if(chosen)selectedBox.innerHTML='<div><strong>الخدمة المختارة:</strong> '+esc(chosen.title)+' <b>'+money(chosen.price)+' جنيه</b></div><button type="button" class="clear-service" id="clearService">إلغاء الاختيار</button>';
 }
 async function loadCatalog(){
  if(!db){grid.innerHTML='<div class="catalog-state">الاتصال بقاعدة البيانات غير جاهز.</div>';return}
  const {data,error}=await db.from('service_catalog').select('id,title,device_type,description,price').eq('is_active',true).order('title');
  if(error){price.textContent='تعذر تحميل قائمة الخدمات.';grid.innerHTML='<div class="catalog-state">تعذر تحميل الخدمات والأسعار حاليًا.</div>';return}
  products=data||[];
  catalog.innerHTML='<option value="">حجز صيانة عامة / بدون اختيار خدمة</option>'+products.map(p=>'<option value="'+p.id+'">'+esc(p.title)+' — '+money(p.price)+' جنيه</option>').join('');
  renderCatalog();
  const requestedService=new URLSearchParams(location.search).get('service');
  if(requestedService&&products.some(p=>p.id===requestedService)){catalog.value=requestedService;catalog.dispatchEvent(new Event('change'));}
  if(!products.length)grid.innerHTML='<div class="catalog-state">لسه مفيش خدمات مضافة. تقدر تكمل حجز صيانة عامة.</div>';
 }
 async function checkAccount(){
  if(!db){authRequired.hidden=false;form.hidden=true;return}
  const {data,error}=await db.auth.getSession();currentUser=data?.session?.user||null;
  if(!currentUser){authRequired.hidden=false;form.hidden=true;accountNotice.hidden=true;return}
  authRequired.hidden=true;form.hidden=false;accountNotice.hidden=false;
  const {data:profile}=await db.from('profiles').select('full_name').eq('id',currentUser.id).maybeSingle();
  const name=profile?.full_name||currentUser.user_metadata?.full_name||currentUser.user_metadata?.name||'';
  const nameInput=form.querySelector('[name="customer_name"]');
  if(nameInput&&!nameInput.value&&name)nameInput.value=name;
  $('#bookingAccountEmail').textContent='الحجز هيتسجل على حساب: '+(currentUser.email||'حسابك');
 }
 catalog?.addEventListener('change',()=>{
  const p=products.find(x=>x.id===catalog.value);
  price.textContent=p?'السعر: '+money(p.price)+' جنيه':'اختار خدمة لمعرفة السعر.';
  const device=$('[name="device_type"]');if(p&&device)device.value=p.device_type;
  const issue=$('[name="issue"]');if(p&&issue&&!issue.value)issue.value=p.title;
  renderCatalog();
 });
 grid?.addEventListener('click',e=>{const button=e.target.closest('[data-select-service]');if(!button)return;catalog.value=button.dataset.selectService;catalog.dispatchEvent(new Event('change'))});
 selectedBox?.addEventListener('click',e=>{if(e.target.id!=='clearService')return;catalog.value='';catalog.dispatchEvent(new Event('change'))});
 filters?.addEventListener('click',e=>{const button=e.target.closest('[data-device]');if(!button)return;activeDevice=button.dataset.device;filters.querySelectorAll('[data-device]').forEach(x=>x.classList.toggle('active',x===button));renderCatalog()});
 search?.addEventListener('input',renderCatalog);sort?.addEventListener('change',renderCatalog);
 proof?.addEventListener('change',()=>{const f=proof.files?.[0];preview.hidden=!f;preview.textContent=f?'الصورة المختارة: '+f.name+' ('+(f.size/1024/1024).toFixed(2)+' MB)':''});
 form?.addEventListener('submit',async e=>{
  e.preventDefault();if(!db)return say('الاتصال بقاعدة البيانات غير جاهز.',true);
  const {data:sessionData,error:sessionError}=await db.auth.getSession();currentUser=sessionData?.session?.user||null;
  if(sessionError||!currentUser){authRequired.hidden=false;form.hidden=true;return say('سجّل الدخول لحسابك الأول عشان نربط طلب الصيانة بيه.',true)}
  const b=form.querySelector('button[type="submit"]'),d=Object.fromEntries(new FormData(form)),file=proof.files?.[0];
  if(file&&(!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size>5*1024*1024))return say('الصورة لازم تكون JPG أو PNG أو WEBP وبحد أقصى 5 ميجابايت.',true);
  d.preferred_date=d.preferred_date||null;b.disabled=true;b.textContent='جاري إرسال الطلب...';
  let proofPath=null;
  if(file){
   const ext=file.type==='image/jpeg'?'jpg':file.type==='image/png'?'png':'webp';proofPath='proofs/'+crypto.randomUUID()+'.'+ext;
   const up=await db.storage.from('payment-proofs').upload(proofPath,file,{contentType:file.type,upsert:false});
   if(up.error){b.disabled=false;b.textContent='إرسال طلب الصيانة';return say('تعذر رفع صورة التحويل. حاول مرة أخرى.',true)}
  }
  const {data,error}=await db.rpc('create_my_booking',{p_customer_name:d.customer_name,p_phone:d.phone,p_device_type:d.device_type,p_issue:d.issue,p_preferred_date:d.preferred_date,p_service_product_id:d.service_product_id||null,p_payment_proof_path:proofPath});
  b.disabled=false;b.textContent='إرسال طلب الصيانة';
  if(error)return say('تعذر إرسال الطلب: '+(error.message||'راجع البيانات وحاول مرة أخرى.'),true);
  if(!data)return say('تم إرسال الطلب لكن لم يصل رقم داخلي للمتابعة. افتح صفحة طلباتك من حسابك.',true);
  form.reset();preview.hidden=true;catalog.dispatchEvent(new Event('change'));
  say('تم استلام طلبك بنجاح! هتتحول لطلباتك على الحساب.');
  window.location.assign('tracking.html?v=20261223-account&id='+encodeURIComponent(data));
 });
 loadCatalog();checkAccount();
})();