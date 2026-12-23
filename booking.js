(()=> {
 const c=window.APP_CONFIG,db=window.supabase?.createClient(c.supabaseUrl,c.supabaseAnonKey),$=s=>document.querySelector(s);
 const say=(m,e=false)=>{const x=$('#bookingMessage');x.textContent=m;x.classList.toggle('error',e)};
 const token=()=>{const b=new Uint8Array(32);crypto.getRandomValues(b);return [...b].map(x=>x.toString(16).padStart(2,'0')).join('')};
 const esc=s=>String(s??'').replace(/[&<>"']/g,x=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[x]));
 const date=$('[name="preferred_date"]');if(date)date.min=new Date().toISOString().slice(0,10);
 const catalog=$('#serviceProduct'),price=$('#servicePrice'),proof=$('#paymentProof'),preview=$('#paymentPreview');
 let products=[];
 async function loadCatalog(){
  if(!db){say('الاتصال بقاعدة البيانات غير جاهز.',true);return}
  const {data,error}=await db.from('service_catalog').select('id,title,device_type,description,price').eq('is_active',true).order('title');
  if(error){price.textContent='تعذر تحميل قائمة الخدمات. يمكنك إرسال طلب صيانة عامة.';return}
  products=data||[];
  catalog.innerHTML='<option value="">حجز صيانة عامة / بدون اختيار خدمة</option>'+products.map(p=>'<option value="'+p.id+'">'+esc(p.title)+' — '+Number(p.price).toLocaleString('ar-EG')+' جنيه</option>').join('');
 }
 catalog?.addEventListener('change',()=>{
  const p=products.find(x=>x.id===catalog.value);
  price.textContent=p?'السعر: '+Number(p.price).toLocaleString('ar-EG')+' جنيه':'اختار خدمة لمعرفة السعر.';
  const device=$('[name="device_type"]');if(p&&device)device.value=p.device_type;
  const issue=$('[name="issue"]');if(p&&issue&&!issue.value)issue.value=p.title;
 });
 proof?.addEventListener('change',()=>{
  const f=proof.files?.[0];preview.hidden=!f;
  preview.textContent=f?'الصورة المختارة: '+f.name+' ('+(f.size/1024/1024).toFixed(2)+' MB)':'';
 });
 $('#bookingForm').addEventListener('submit',async e=>{
  e.preventDefault();if(!db)return say('الاتصال بقاعدة البيانات غير جاهز.',true);
  const form=e.currentTarget,b=form.querySelector('button[type="submit"]'),d=Object.fromEntries(new FormData(form)),cancel=token(),file=proof.files?.[0];
  if(file&&(!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size>5*1024*1024))return say('الصورة لازم تكون JPG أو PNG أو WEBP وبحد أقصى 5 ميجابايت.',true);
  d.preferred_date=d.preferred_date||null;
  b.disabled=true;b.textContent='جاري إرسال الطلب...';
  let proofPath=null;
  if(file){
   const ext=file.type==='image/jpeg'?'jpg':file.type==='image/png'?'png':'webp';
   proofPath='proofs/'+crypto.randomUUID()+'.'+ext;
   const up=await db.storage.from('payment-proofs').upload(proofPath,file,{contentType:file.type,upsert:false});
   if(up.error){b.disabled=false;b.textContent='إرسال طلب الصيانة';return say('تعذر رفع صورة التحويل. حاول مرة أخرى.',true)}
  }
  const {data,error}=await db.rpc('create_public_booking_with_product',{
   p_customer_name:d.customer_name,p_phone:d.phone,p_device_type:d.device_type,p_issue:d.issue,
   p_preferred_date:d.preferred_date,p_cancel_token:cancel,
   p_service_product_id:d.service_product_id||null,p_payment_proof_path:proofPath
  });
  b.disabled=false;b.textContent='إرسال طلب الصيانة';
  if(error)return say('تعذر إرسال الطلب: '+(error.message||'راجع البيانات وحاول مرة أخرى.'),true);
  const selected=products.find(x=>x.id===d.service_product_id);
  form.reset();preview.hidden=true;price.textContent='اختار خدمة لمعرفة السعر.';
  say('تم استلام طلبك بنجاح!'+(selected?' الخدمة: '+selected.title+' — '+Number(selected.price).toLocaleString('ar-EG')+' جنيه.':'')+' رقم الحجز: '+data+' | رمز المتابعة والإلغاء: '+cancel+' — احتفظ بالبيانات دي.');
 });
 loadCatalog();
})();