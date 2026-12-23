(()=>{
 const c=window.APP_CONFIG,db=window.supabase?.createClient(c.supabaseUrl,c.supabaseAnonKey),$=s=>document.querySelector(s);
 const lookup=$('#trackingLookup'),signedOut=$('#trackingSignedOut'),signedIn=$('#trackingSignedIn'),ordersRoot=$('#trackingOrdersList'),result=$('#trackingResult'),message=$('#trackingMessage');
 const waybillForm=$('#waybillForm'),waybillFile=$('#waybillFile'),waybillPreview=$('#waybillPreview');
 const esc=s=>String(s??'').replace(/[&<>"']/g,x=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[x]));
 const money=n=>Number(n||0).toLocaleString('ar-EG',{maximumFractionDigits:2});
 const dateTime=v=>new Date(v).toLocaleString('ar-EG',{dateStyle:'medium',timeStyle:'short'});
 const dateOnly=v=>v?new Date(v+'T00:00:00').toLocaleDateString('ar-EG'):'غير محدد';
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
 let currentUser=null,activeId=null,activeBooking=null,refreshing=false,orders=[];
 function say(text,error=false){message.textContent=text;message.classList.toggle('error',error)}
 function renderOrders(){
  ordersRoot.innerHTML=orders.length?orders.map(b=>'<button type="button" class="tracking-order-option'+(b.id===activeId?' active':'')+'" data-order-id="'+esc(b.id)+'"><span><strong>'+esc(b.device_type)+' · '+esc(labels[b.status]||'تحت التحديث')+'</strong><small>'+dateTime(b.created_at)+'</small></span><b>عرض التفاصيل ←</b></button>').join(''):'<div class="catalog-state">لسه مفيش طلبات على حسابك. <a href="booking.html">احجز أول طلب صيانة</a>.</div>';
  ordersRoot.querySelectorAll('[data-order-id]').forEach(btn=>btn.addEventListener('click',()=>loadTracking(btn.dataset.orderId)));
 }
 async function loadOrders(autoSelect=true){
  if(!currentUser)return;
  const {data,error}=await db.from('bookings').select('id,device_type,status,created_at').eq('user_id',currentUser.id).order('created_at',{ascending:false});
  if(error){say('تعذر تحميل طلبات الحساب: '+error.message,true);return}
  orders=data||[];renderOrders();
  if(!orders.length){result.hidden=true;say('مفيش طلبات مرتبطة بالحساب ده لسه.');return}
  if(autoSelect){
   const requested=new URLSearchParams(location.search).get('id');
   const wanted=orders.find(x=>x.id===requested)||orders.find(x=>x.id===activeId)||orders[0];
   await loadTracking(wanted.id,false);
  }
 }
 async function loadTracking(id,rerender=true){
  if(!currentUser||!id)return false;
  say('جاري تحميل تفاصيل الطلب...');
  const columns='id,customer_name,phone,device_type,issue,preferred_date,status,created_at,service_product_title,service_price,inbound_carrier,inbound_tracking_number,inbound_waybill_path,return_carrier,return_tracking_number,return_waybill_path,completion_payment_proof_path';
  const {data:booking,error}=await db.from('bookings').select(columns).eq('id',id).eq('user_id',currentUser.id).maybeSingle();
  if(error||!booking){result.hidden=true;say('الطلب ده مش موجود ضمن طلبات حسابك.',true);return false}
  const {data:events,error:eventError}=await db.from('booking_tracking_events').select('id,status,title,description,actor,created_at').eq('booking_id',id).order('created_at',{ascending:true});
  if(eventError)say('تم تحميل الطلب لكن تعذر تحميل سجل التحديثات.',true);
  activeId=id;activeBooking=booking;if(rerender)renderOrders();
  render({booking,events:events||[]});say('بيانات طلبك محدثة.');return true;
 }
 function render(data){
  const b=data.booking,events=data.events||[],index=stages.findIndex(s=>s[0]===b.status),cancelled=b.status==='cancelled';
  $('#trackingStatusBadge').textContent=labels[b.status]||'تم تحديث الطلب';
  $('#trackingStatusBadge').className='tracking-status-badge'+(cancelled?' is-cancelled':'');
  const meta=[['نوع الجهاز',b.device_type],['تاريخ الطلب',dateTime(b.created_at)],['موعد مفضل',dateOnly(b.preferred_date)],['اسم العميل',b.customer_name]];
  if(b.service_product_title)meta.push(['الخدمة',b.service_product_title]);
  if(b.service_price!==null&&b.service_price!==undefined)meta.push(['السعر',money(b.service_price)+' جنيه']);
  $('#trackingOrderMeta').innerHTML=meta.map(([k,v])=>'<div><small>'+esc(k)+'</small><strong>'+esc(v??'—')+'</strong></div>').join('');
  $('#trackingLastUpdated').textContent='آخر تحديث: '+dateTime(new Date().toISOString());
  const percent=cancelled?0:Math.round((Math.max(0,index)+1)/stages.length*100);
  $('#trackingProgressText').textContent=cancelled?'متوقف':percent+'%';$('#trackingProgressBar').style.width=percent+'%';
  $('#trackingStages').innerHTML=stages.map((s,i)=>{
   const state=cancelled?'upcoming':i<index?'done':i===index?'current':'upcoming';
   return '<div class="tracking-stage '+state+'"><span class="tracking-stage-dot">'+(state==='done'?'✓':i+1)+'</span><div class="tracking-stage-copy"><strong>'+esc(s[1])+'</strong><small>'+esc(s[2])+'</small></div></div>';
  }).join('');
  const shipment=$('#returnShipmentInfo'),shipmentParts=[];
  if(b.inbound_waybill_path)shipmentParts.push('<div class="shipment-info-title">بيانات شحنة الجهاز إلينا <span class="waybill-received">تم إرسال البوليصة ✓</span></div><div class="shipment-info-grid"><div><small>شركة الشحن</small><strong>'+esc(b.inbound_carrier||'—')+'</strong></div><div><small>رقم البوليصة</small><strong>'+esc(b.inbound_tracking_number||'—')+'</strong></div></div>');
  if(b.return_carrier||b.return_tracking_number||b.status==='return_shipped')shipmentParts.push('<div class="shipment-info-title">تفاصيل شحنة الإرجاع <span>OUTBOUND</span></div><div class="shipment-info-grid"><div><small>شركة الشحن</small><strong>'+esc(b.return_carrier||'سيتم تحديثها')+'</strong></div><div><small>رقم التتبع</small><strong>'+esc(b.return_tracking_number||'سيتم تحديثه')+'</strong></div></div>');
  shipment.hidden=!shipmentParts.length;shipment.innerHTML=shipmentParts.join('');
  $('#waybillPanel').hidden=!(['confirmed','awaiting_customer_shipment'].includes(b.status)&&!b.inbound_waybill_path);
  const paymentPanel=$('#completionPaymentPanel');if(paymentPanel){paymentPanel.hidden=!(b.status==='ready'&&!b.completion_payment_proof_path);const paymentDone=$('#completionPaymentDone');if(paymentDone){paymentDone.hidden=!b.completion_payment_proof_path;paymentDone.textContent=b.completion_payment_proof_path?'تم استلام صورة تحويل InstaPay من حسابك.':''}}
  $('#trackingEvents').innerHTML=events.length?events.map(ev=>'<article class="tracking-event"><span class="tracking-event-pin"></span><div class="tracking-event-body"><div class="tracking-event-head"><strong>'+esc(ev.title||labels[ev.status]||'تحديث الطلب')+'</strong><small>'+dateTime(ev.created_at)+'</small></div><p>'+esc(ev.description||'')+'</p><span class="tracking-event-actor">'+esc(ev.actor||'ELGENDE FIX')+'</span></div></article>').join(''):'<p class="catalog-state">لا توجد تحديثات إضافية بعد.</p>';
  lookup.hidden=false;result.hidden=false;
 }
 waybillFile?.addEventListener('change',()=>{
  const f=waybillFile.files?.[0];waybillPreview.hidden=!f;
  waybillPreview.textContent=f?'تم اختيار: '+f.name+' ('+(f.size/1024/1024).toFixed(2)+' MB)':'';
 });
 waybillForm?.addEventListener('submit',async e=>{
  e.preventDefault();if(!activeId||!activeBooking)return;
  const d=Object.fromEntries(new FormData(waybillForm)),file=waybillFile.files?.[0],button=waybillForm.querySelector('button[type="submit"]'),out=$('#waybillMessage');
  if(!file){out.textContent='اختار صورة البوليصة الأول.';return}
  if(!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size>5*1024*1024){out.textContent='الصورة لازم تكون JPG أو PNG أو WEBP وبحد أقصى 5 ميجابايت.';return}
  button.disabled=true;button.textContent='جاري رفع البوليصة...';out.textContent='';
  const ext=file.type==='image/jpeg'?'jpg':file.type==='image/png'?'png':'webp',path='waybills/'+activeId+'/'+crypto.randomUUID()+'.'+ext;
  const upload=await db.storage.from('shipment-waybills').upload(path,file,{contentType:file.type,upsert:false});
  if(upload.error){button.disabled=false;button.textContent='إرسال البوليصة وتحديث التتبع';out.textContent='فشل رفع الصورة. حاول مرة أخرى.';return}
  const {data,error}=await db.rpc('submit_my_shipment_waybill',{p_booking_id:activeId,p_carrier:d.carrier,p_tracking_number:d.tracking_number,p_waybill_path:path});
  button.disabled=false;button.textContent='إرسال البوليصة وتحديث التتبع';
  if(error||data!==true){out.textContent='تعذر اعتماد البوليصة: '+(error?.message||'حاول مرة أخرى.');return}
  waybillForm.reset();waybillPreview.hidden=true;out.textContent='تم استلام البوليصة وتحديث حالة الشحنة.';
  await loadOrders(false);await loadTracking(activeId);
 });
 const completionForm=$('#completionPaymentForm'),completionFile=$('#completionPaymentFile'),completionPreview=$('#completionPaymentPreview');
 completionFile?.addEventListener('change',()=>{const f=completionFile.files?.[0];completionPreview.hidden=!f;completionPreview.textContent=f?'الصورة المختارة: '+f.name+' ('+(f.size/1024/1024).toFixed(2)+' MB)':''});
 completionForm?.addEventListener('submit',async e=>{e.preventDefault();if(!activeId||!activeBooking||activeBooking.status!=='ready')return;const file=completionFile.files?.[0],button=completionForm.querySelector('button[type="submit"]'),out=$('#completionPaymentMessage');if(!file){out.textContent='اختار صورة التحويل الأول.';return}if(!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size>5*1024*1024){out.textContent='الصورة لازم تكون JPG أو PNG أو WEBP وبحد أقصى 5 ميجابايت.';return}button.disabled=true;button.textContent='جاري رفع صورة التحويل...';const ext=file.type==='image/jpeg'?'jpg':file.type==='image/png'?'png':'webp',path='proofs/'+crypto.randomUUID()+'.'+ext;const upload=await db.storage.from('payment-proofs').upload(path,file,{contentType:file.type,upsert:false});if(upload.error){button.disabled=false;button.textContent='إرسال صورة التحويل';out.textContent='تعذر رفع الصورة. حاول مرة أخرى.';return}const {error}=await db.from('bookings').update({completion_payment_proof_path:path}).eq('id',activeId).eq('user_id',currentUser.id).eq('status','ready');button.disabled=false;button.textContent='إرسال صورة التحويل';if(error){out.textContent='تم رفع الصورة لكن تعذر ربطها بالطلب: '+error.message;return}completionForm.reset();completionPreview.hidden=true;out.textContent='تم إرسال صورة التحويل بنجاح.';await loadOrders(false);await loadTracking(activeId);});
 $('#refreshTracking').addEventListener('click',()=>activeId&&loadTracking(activeId));
 $('#trackAnother').addEventListener('click',()=>{result.hidden=true;ordersRoot.scrollIntoView({behavior:'smooth',block:'start'})});
 async function init(){
  if(!db){signedOut.hidden=false;signedIn.hidden=true;say('تعذر الاتصال بقاعدة البيانات.',true);return}
  const {data,error}=await db.auth.getSession();
  if(error){signedOut.hidden=false;signedIn.hidden=true;say('تعذر قراءة جلسة الحساب.',true);return}
  currentUser=data.session?.user||null;
  if(!currentUser){signedOut.hidden=false;signedIn.hidden=true;result.hidden=true;return}
  signedOut.hidden=true;signedIn.hidden=false;await loadOrders(true);
 }
 db?.auth.onAuthStateChange(event=>{if(event==='SIGNED_IN'||event==='SIGNED_OUT')Promise.resolve().then(init)});
 init();
 window.setInterval(()=>{if(currentUser&&activeId&&!document.hidden&&!refreshing){refreshing=true;loadTracking(activeId).finally(()=>refreshing=false)}},45000);
})();