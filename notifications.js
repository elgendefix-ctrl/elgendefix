(()=>{
 const cfg=window.APP_CONFIG||{},db=window.supabase?.createClient(cfg.supabaseUrl,cfg.supabaseAnonKey);
 const topbar=document.querySelector('.topbar');
 if(!db||!topbar)return;
 const VAPID_PUBLIC_KEY='BPlmzED7tpAGucLrLIdz3PzU3V6aFEEzwroAgF4pCJQBaKJYYbRudGeShlbZOCTHbjoNJCTIUD29Prq47xlzGIk';
 const wrap=document.createElement('div');wrap.className='site-notifications';
 wrap.innerHTML='<button type="button" class="notification-bell" aria-label="الإشعارات" aria-expanded="false"><span>🔔</span><i class="notification-count" hidden>0</i></button><section class="notification-menu" hidden><header><strong>الإشعارات</strong><button type="button" class="notification-permission">تفعيل إشعارات الجهاز</button></header><div class="notification-items"><p class="notification-empty">جاري تحميل الإشعارات...</p></div></section>';
 const menu=wrap.querySelector('.notification-menu'),bell=wrap.querySelector('.notification-bell'),items=wrap.querySelector('.notification-items'),count=wrap.querySelector('.notification-count'),permissionBtn=wrap.querySelector('.notification-permission');
 const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const date=s=>new Date(s).toLocaleString('ar-EG',{dateStyle:'short',timeStyle:'short'});
 let user=null,rows=[],channel=null;
 function draw(){const unread=rows.filter(x=>!x.read_at).length;count.textContent=unread>99?'99+':unread;count.hidden=!unread;items.innerHTML=rows.length?rows.map(n=>'<a href="'+esc(n.link||'index.html')+'" class="notification-item '+(!n.read_at?'unread':'')+'" data-notification-id="'+esc(n.id)+'"><span class="notification-dot"></span><span><strong>'+esc(n.title)+'</strong><small>'+esc(n.body)+'</small><time>'+date(n.created_at)+'</time></span></a>').join(''):'<p class="notification-empty">مفيش إشعارات جديدة.</p>';}
 async function load(){if(!user)return;const {data,error}=await db.from('notifications').select('id,title,body,notification_type,link,read_at,created_at').eq('user_id',user.id).order('created_at',{ascending:false}).limit(25);if(error){items.innerHTML='<p class="notification-empty">تعذر تحميل الإشعارات.</p>';return}rows=data||[];draw();}
 async function markRead(id){const n=rows.find(x=>x.id===id);if(!n||n.read_at)return;const now=new Date().toISOString();const {error}=await db.from('notifications').update({read_at:now}).eq('id',id).eq('user_id',user.id);if(!error){n.read_at=now;draw();}}
 function decodeKey(value){const pad='='.repeat((4-value.length%4)%4);const raw=atob((value+pad).replace(/-/g,'+').replace(/_/g,'/'));return Uint8Array.from(raw,c=>c.charCodeAt(0));}
 async function enablePush(){
  if(!('Notification'in window)||!('serviceWorker'in navigator)||!('PushManager'in window)){alert('المتصفح لا يدعم الإشعارات الفورية. على iPhone افتح الموقع كتطبيق مضاف للشاشة الرئيسية باستخدام Safari.');return;}
  if(!user){alert('سجّل الدخول الأول لتفعيل إشعارات حسابك.');return;}
  permissionBtn.disabled=true;permissionBtn.textContent='جاري التفعيل...';
  try{
   const result=await Notification.requestPermission();
   if(result!=='granted'){permissionBtn.disabled=false;permissionBtn.textContent=result==='denied'?'الإشعارات مرفوضة':'لم يتم السماح';return;}
   const reg=await navigator.serviceWorker.ready;
   let sub=await reg.pushManager.getSubscription();
   if(!sub)sub=await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:decodeKey(VAPID_PUBLIC_KEY)});
   const json=sub.toJSON();
   const {error}=await db.from('push_subscriptions').upsert({user_id:user.id,endpoint:json.endpoint,p256dh:json.keys.p256dh,auth:json.keys.auth,updated_at:new Date().toISOString()},{onConflict:'endpoint'});
   if(error)throw error;
   permissionBtn.textContent='إشعارات الجهاز مفعّلة ✓';
  }catch(err){console.error('Push subscription failed',err);permissionBtn.textContent='تعذر التفعيل — حاول مجددًا';alert('تعذر تفعيل الإشعارات. تأكد من فتح الموقع عبر HTTPS والسماح بإشعارات المتصفح.');}
  finally{permissionBtn.disabled=false;}
 }
 bell.addEventListener('click',()=>{menu.hidden=!menu.hidden;bell.setAttribute('aria-expanded',String(!menu.hidden));if(!menu.hidden)load();});
 items.addEventListener('click',async e=>{const a=e.target.closest('[data-notification-id]');if(a){e.preventDefault();await markRead(a.dataset.notificationId);location.href=a.href;}});
 document.addEventListener('click',e=>{if(!wrap.contains(e.target)){menu.hidden=true;bell.setAttribute('aria-expanded','false');}});
 permissionBtn.addEventListener('click',enablePush);
 async function init(){
  const {data}=await db.auth.getSession();user=data?.session?.user||null;
  if(!user){wrap.remove();return;}
  if(!document.body.contains(wrap))topbar.insertBefore(wrap,topbar.querySelector('.menu-toggle')||null);
  await load();
  if('Notification'in window&&Notification.permission==='granted'&&'serviceWorker'in navigator&&'PushManager'in window){
   try{const reg=await navigator.serviceWorker.ready;const sub=await reg.pushManager.getSubscription();if(sub){const j=sub.toJSON();await db.from('push_subscriptions').upsert({user_id:user.id,endpoint:j.endpoint,p256dh:j.keys.p256dh,auth:j.keys.auth},{onConflict:'endpoint'});permissionBtn.textContent='إشعارات الجهاز مفعّلة ✓';}}catch(e){console.warn('Could not sync push subscription',e);}
  }
  channel=db.channel('app-notifications-'+user.id).on('postgres_changes',{event:'INSERT',schema:'public',table:'notifications',filter:'user_id=eq.'+user.id},payload=>{if(!rows.some(x=>x.id===payload.new.id)){rows.unshift(payload.new);rows=rows.slice(0,25);draw();if('Notification'in window&&Notification.permission==='granted')new Notification(payload.new.title,{body:payload.new.body});}}).subscribe();
 }
 db.auth.onAuthStateChange(event=>{if(event!=='SIGNED_IN'&&event!=='SIGNED_OUT')return;if(channel)db.removeChannel(channel);channel=null;user=null;rows=[];init();});
 init();
})();