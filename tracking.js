(()=>{
 const c=window.APP_CONFIG,db=window.supabase?.createClient(c.supabaseUrl,c.supabaseAnonKey),$=s=>document.querySelector(s);
 const lookup=$('#trackingLookup'),form=$('#trackingForm'),result=$('#trackingResult'),message=$('#trackingMessage');
 const waybillForm=$('#waybillForm'),waybillFile=$('#waybillFile'),waybillPreview=$('#waybillPreview');
 const esc=s=>String(s??'').replace(/[&<>"']/g,x=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[x]));
 const money=n=>Number(n||0).toLocaleString('ar-EG',{maximumFractionDigits:2});
 const dateTime=v=>new Date(v).toLocaleString('ar-EG',{dateStyle:'medium',timeStyle:'short'});
 const stages=[
  ['pending','قيد المراجعة','بنراجع طلب الصيانة وبيانات الجهاز.'],
  ['confirmed','تمت مراجعة الطلب','طلبك اتراجع واتأكدت بياناته.'],
  ['awaiting_customer_shipment','في انتظار شحن الجهاز','سلّم جهازك لشركة الشحن وارفع صورة البوليصة.'],
  ['customer_shipped','الجهاز في طريقه إلينا','تم استلام بيانات الشحن وصورة البوليصة.'],
  ['received','تم استلام الجهاز','وصل الجهاز إلى ELGENDE FIX.'],
  ['diagnosing','فحص الجهاز','الفني بيحدد سبب المشكلة.'],
  ['in_progress','جاري الصيانة','فريقنا بيشتغل على إصلاح الجهاز.'],
  ['ready','الصيانة اكتملت','الجهاز جاهز لمرحلة الإرجاع.'],
  ['return_shipped','في طريقه إليك','تم شحن الجهاز مرة تانية لعنوانك.'],
  ['completed','تم التسليم','تم تسليم الجهاز بنجاح.']
 ];
 const labels=Object.fromEntries(stages.map(x=>[x[0],x[1]]));labels.cancelled='تم إلغاء الطلب';
 let active={id:null,token:null,code:null};let tokenVisible=false;let refreshing=false;
 function say(text,error=false){message.textContent=text;message.classList.toggle('error',error)}
 function render(data){
  const b=data.booking,events=Array.isArray(data.events)?data.events:[];
  const index=stages.findIndex(s=>s[0]===b.status);
  const cancelled=b.status==='cancelled';
  $('#trackingStatusBadge').textContent=labels[b.status]||'تم تحديث الطلب';
  $('#trackingStatusBadge').className='tracking-status-badge'+(cancelled?' is-cancelled':'');
  const meta=[
   ['رقم الطلب',b.tracking_code||active.code||b.booking_id],
   ['نوع الجهاز',b.device_type],
   ['تاريخ الطلب',dateTime(b.created_at)],
   ['موعد مفضل',b.preferred_date||'غير محدد']
  ];
  if(b.service_title)meta.push(['الخدمة',b.service_title]);
  if(b.service_price!==null&&b.service_price!==undefined)meta.push(['السعر',money(b.service_price)+' جنيه']);
  $('#trackingOrderMeta').innerHTML=meta.map(([k,v])=>'<div><small>'+esc(k)+'</small><strong>'+esc(v)+'</strong></div>').join('');
  $('#trackingAccessId').textContent=b.tracking_code||active.code||b.booking_id;
  $('#trackingAccessToken').textContent=tokenVisible?active.token:'••••••••••••';
  $('#trackingLastUpdated').textContent='آخر تحديث: '+dateTime(new Date().toISOString());
  const percent=cancelled?0:Math.round((Math.max(0,index)+1)/stages.length*100);
  $('#trackingProgressText').textContent=cancelled?'متوقف':percent+'%';
  $('#trackingProgressBar').style.width=percent+'%';
  $('#trackingStages').innerHTML=stages.map((s,i)=>{
   const state=cancelled?'upcoming':i<index?'done':i===index?'current':'upcoming';
   return '<div class="tracking-stage '+state+'"><span class="tracking-stage-dot">'+(state==='done'?'✓':i+1)+'</span><div class="tracking-stage-copy"><strong>'+esc(s[1])+'</strong><small>'+esc(s[2])+'</small></div></div>';
  }).join('');
  const ret=$('#returnShipmentInfo');
  ret.hidden=!(b.status==='return_shipped'||b.return_carrier||b.return_tracking_number);
  if(!ret.hidden)ret.innerHTML='<div class="shipment-info-title">تفاصيل شحنة الإرجاع <span>OUTBOUND</span></div><div class="shipment-info-grid"><div><small>شركة الشحن</small><strong>'+esc(b.return_carrier||'سيتم تحديثها')+'</strong></div><div><small>رقم التتبع</small><strong>'+esc(b.return_tracking_number||'سيتم تحديثه')+'</strong></div></div>';
  const panel=$('#waybillPanel');
  const canUpload=['confirmed','awaiting_customer_shipment'].includes(b.status)&&!b.waybill_received;
  panel.hidden=!canUpload;
  if(b.waybill_received){
   const shipment=$('#returnShipmentInfo');
   shipment.hidden=false;
   shipment.innerHTML='<div class="shipment-info-title">تم استلام بوليصة الشحن <span class="waybill-received">تم الاستلام ✓</span></div><div class="shipment-info-grid"><div><small>شركة الشحن</small><strong>'+esc(b.inbound_carrier||'—')+'</strong></div><div><small>رقم البوليصة</small><strong>'+esc(b.inbound_tracking_number||'—')+'</strong></div></div>';
  }
  $('#trackingEvents').innerHTML=events.length?events.slice().reverse().map(ev=>'<article class="tracking-event"><span class="tracking-event-pin"></span><div class="tracking-event-body"><div class="tracking-event-head"><strong>'+esc(ev.title||labels[ev.status]||'تحديث الطلب')+'</strong><small>'+dateTime(ev.created_at)+'</small></div><p>'+esc(ev.description||'')+'</p><span class="tracking-event-actor">'+esc(ev.actor||'ELGENDE FIX')+'</span></div></article>').join(''):'<p class="catalog-state">لا توجد تحديثات إضافية بعد.</p>';
  lookup.hidden=true;result.hidden=false;
 }
 async function loadTracking(identifier,token){
  if(!db){say('الاتصال بقاعدة البيانات غير جاهز.',true);return false}
  const button=form.querySelector('button[type="submit"]');if(button)button.disabled=true;
  say('جاري تحميل مراحل طلبك...');
  const shortCode=/^(?:[0-9]{5}|EF-[A-F0-9]{12})$/i.test(identifier.trim());
  const rpc=shortCode?'get_public_booking_tracking_by_code':'get_public_booking_tracking';
  const args=shortCode
   ?{p_tracking_code:identifier.trim().toUpperCase(),p_access_code:token}
   :{p_booking_id:identifier.trim(),p_cancel_token:token};
  const {data,error}=await db.rpc(rpc,args);
  if(button)button.disabled=false;
  if(error||!data||!data.booking){result.hidden=true;lookup.hidden=false;say('لم نعثر على طلب بهذه البيانات. راجع رقم الطلب ورمز المتابعة.',true);return false}
  active={id:data.booking.booking_id,token,code:data.booking.tracking_code||(shortCode?identifier.trim().toUpperCase():null)};
  const idInput=form.querySelector('[name="booking_id"]'),tokenInput=form.querySelector('[name="cancel_token"]');
  if(idInput)idInput.value=active.code||identifier;if(tokenInput)tokenInput.value=token;
  render(data);say('بيانات الطلب محدثة.');
  return true;
 }
 form.addEventListener('submit',async e=>{
  e.preventDefault();
  const d=Object.fromEntries(new FormData(form));
  result.hidden=true;
  await loadTracking(d.booking_id.trim().toUpperCase(),d.cancel_token.trim().toUpperCase());
 });
 waybillFile?.addEventListener('change',()=>{
  const f=waybillFile.files?.[0];waybillPreview.hidden=!f;
  waybillPreview.textContent=f?'تم اختيار: '+f.name+' ('+(f.size/1024/1024).toFixed(2)+' MB)':'';
 });
 waybillForm?.addEventListener('submit',async e=>{
  e.preventDefault();
  if(!active.id||!active.token)return;
  const d=Object.fromEntries(new FormData(waybillForm)),file=waybillFile.files?.[0],button=waybillForm.querySelector('button[type="submit"]'),out=$('#waybillMessage');
  if(!file){out.textContent='اختار صورة البوليصة الأول.';return}
  if(!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size>5*1024*1024){out.textContent='الصورة لازم تكون JPG أو PNG أو WEBP وبحد أقصى 5 ميجابايت.';return}
  button.disabled=true;button.textContent='جاري رفع البوليصة...';out.textContent='';
  const ext=file.type==='image/jpeg'?'jpg':file.type==='image/png'?'png':'webp';
  const path='waybills/'+active.id+'/'+crypto.randomUUID()+'.'+ext;
  const upload=await db.storage.from('shipment-waybills').upload(path,file,{contentType:file.type,upsert:false});
  if(upload.error){button.disabled=false;button.textContent='إرسال البوليصة وتحديث التتبع';out.textContent='فشل رفع الصورة. حاول مرة أخرى.';return}
  const shortCode=!!active.code;
  const {data,error}=await db.rpc(shortCode?'submit_public_shipment_waybill_by_code':'submit_public_shipment_waybill',shortCode?{
   p_tracking_code:active.code,p_access_code:active.token,p_carrier:d.carrier,
   p_tracking_number:d.tracking_number,p_waybill_path:path
  }:{
   p_booking_id:active.id,p_cancel_token:active.token,p_carrier:d.carrier,
   p_tracking_number:d.tracking_number,p_waybill_path:path
  });
  button.disabled=false;button.textContent='إرسال البوليصة وتحديث التتبع';
  if(error||data!==true){out.textContent='تعذر اعتماد البوليصة: '+(error?.message||'حاول مرة أخرى.');return}
  waybillForm.reset();waybillPreview.hidden=true;out.textContent='تم استلام البوليصة وتحديث حالة الشحنة.';
  await loadTracking(active.id,active.token);
 });
 $('#trackAnother').addEventListener('click',()=>{
  result.hidden=true;lookup.hidden=false;form.reset();active={id:null,token:null,code:null};tokenVisible=false;$('#trackingAccessToken').textContent='••••••••••••';$('#toggleTrackingToken').textContent='إظهار الرمز';say('أدخل بيانات الطلب اللي عايز تتابعه.');
  try{sessionStorage.removeItem('elgendefix_tracking_after_booking')}catch(e){}
 });
 $('#toggleTrackingToken').addEventListener('click',()=>{
  tokenVisible=!tokenVisible;
  $('#trackingAccessToken').textContent=tokenVisible?active.token:'••••••••••••';
  $('#toggleTrackingToken').textContent=tokenVisible?'إخفاء الرمز':'إظهار الرمز';
 });
 $('#copyTrackingCredentials').addEventListener('click',async()=>{
  if(!active.id||!active.token)return;
  const value='رقم الحجز: '+active.id+'\nرمز المتابعة: '+active.token;
  try{
   if(navigator.clipboard?.writeText)await navigator.clipboard.writeText(value);
   else{
    const input=document.createElement('textarea');input.value=value;document.body.appendChild(input);input.select();document.execCommand('copy');input.remove();
   }
   $('#copyTrackingCredentials').textContent='تم النسخ ✓';
  }catch(e){$('#copyTrackingCredentials').textContent='تعذر النسخ';}
 });
 $('#refreshTracking').addEventListener('click',async()=>{
  if(active.id)await loadTracking(active.code||active.id,active.token);
 });
 window.setInterval(()=>{
  if(active.id&&!document.hidden&&!refreshing){
   refreshing=true;
   loadTracking(active.code||active.id,active.token).finally(()=>{refreshing=false});
  }
 },45000);
 try{
  const stored=sessionStorage.getItem('elgendefix_tracking_after_booking');
  if(stored){
   const d=JSON.parse(stored);
   if(d?.token&&(d?.trackingCode||d?.bookingId)){loadTracking(d.trackingCode||d.bookingId,d.token);say('تم استلام طلبك. دي صفحة متابعة رحلته من البداية.')}
  }
 }catch(e){/* storage can be unavailable; manual tracking remains available */}
})();