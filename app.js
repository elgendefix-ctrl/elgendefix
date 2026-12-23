(() => {
 const cfg=window.APP_CONFIG||{},ready=cfg.supabaseUrl&&cfg.supabaseAnonKey&&window.supabase;
 const db=ready?window.supabase.createClient(cfg.supabaseUrl,cfg.supabaseAnonKey):null,$=s=>document.querySelector(s);
 const say=(el,msg,error=false)=>{el.textContent=msg;el.classList.toggle('error',error)};
 const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const token=()=>{const b=new Uint8Array(32);crypto.getRandomValues(b);return [...b].map(x=>x.toString(16).padStart(2,'0')).join('')};
 $('#year').textContent=new Date().getFullYear();
 const loginBtn=$('#googleCustomerLogin'),logoutBtn=$('#customerLogout');
 async function syncCustomer(){if(!db)return;const {data}=await db.auth.getSession();const u=data.session?.user; if(loginBtn)loginBtn.hidden=!!u;if(logoutBtn)logoutBtn.hidden=!u;if(u){const name=u.user_metadata?.full_name||u.email||'حسابك';const n=$('#bookingForm [name="customer_name"]');if(n&&!n.value)n.value=name;}}
 loginBtn?.addEventListener('click',async()=>{const {error}=await db.auth.signInWithOAuth({provider:'google',options:{redirectTo:location.origin+location.pathname+location.hash}});if(error)alert('تعذر بدء تسجيل الدخول باستخدام Google.');});
 logoutBtn?.addEventListener('click',async()=>{await db.auth.signOut();await syncCustomer();});
 db?.auth.onAuthStateChange(()=>syncCustomer());syncCustomer();
 const date=$('#bookingForm [name="preferred_date"]');if(date)date.min=new Date().toISOString().slice(0,10);
 const menu=$('.menu-toggle');menu?.addEventListener('click',()=>document.querySelector('.topbar nav')?.classList.toggle('open'));
 async function loadPublic(){if(!db)return;const [w,r]=await Promise.all([db.from('service_records').select('id,title,device_type,description,image_url').eq('is_published',true).order('created_at',{ascending:false}).limit(9),db.from('reviews').select('id,customer_name,rating,comment').eq('is_published',true).order('created_at',{ascending:false}).limit(12)]);
 if(!w.error&&w.data.length)$('#workGrid').innerHTML=w.data.map(x=>'<article class="work-card">'+(x.image_url?'<img loading="lazy" src="'+esc(x.image_url)+'" alt="'+esc(x.title)+'">':'<div class="work-placeholder">ELGENDE FIX</div>')+'<div><h3>'+esc(x.title)+'</h3><p>'+esc(x.device_type)+' — '+esc(x.description)+'</p></div></article>').join('');
 if(!r.error&&r.data.length)$('#reviewsGrid').innerHTML=r.data.map(x=>'<article class="review-card"><strong>'+esc(x.customer_name)+'</strong><div class="rating">'+('★'.repeat(x.rating))+('☆'.repeat(5-x.rating))+'</div><p>'+esc(x.comment)+'</p></article>').join('');}
 $('#bookingForm').addEventListener('submit',async e=>{e.preventDefault();const form=e.currentTarget,msg=$('#bookingMessage'),b=form.querySelector('button');if(!db)return say(msg,'الاتصال بقاعدة البيانات غير جاهز.',true);
 const d=Object.fromEntries(new FormData(form)),cancel=token();d.preferred_date=d.preferred_date||null;b.disabled=true;
 const {data,error}=await db.rpc('create_public_booking',{p_customer_name:d.customer_name,p_phone:d.phone,p_device_type:d.device_type,p_issue:d.issue,p_preferred_date:d.preferred_date,p_cancel_token:cancel});b.disabled=false;
 if(error){say(msg,'تعذر إرسال الطلب. راجع البيانات وحاول مرة أخرى.',true);return;}form.reset();say(msg,'تم استلام طلبك! رقم الحجز: '+data+' | رمز الإلغاء: '+cancel+' — احتفظ بالبيانات دي لإلغاء الحجز.');});
 $('#cancelForm')?.addEventListener('submit',async e=>{e.preventDefault();const f=Object.fromEntries(new FormData(e.currentTarget)),out=$('#cancelMessage');const {data,error}=await db.rpc('cancel_public_booking',{p_booking_id:f.booking_id.trim(),p_cancel_token:f.cancel_token.trim()});say(out,!error&&data?'تم إلغاء الحجز بنجاح.':'تعذر الإلغاء. تأكد من رقم الحجز والرمز، وأن الحجز لم يبدأ تنفيذه.',!!error||!data);if(!error&&data)e.currentTarget.reset();});
 $('#reviewForm').addEventListener('submit',async e=>{e.preventDefault();const form=e.currentTarget,msg=$('#reviewMessage'),b=form.querySelector('button');if(!db)return say(msg,'الاتصال بقاعدة البيانات غير جاهز.',true);const d=Object.fromEntries(new FormData(form));d.rating=Number(d.rating);b.disabled=true;const {error}=await db.from('reviews').insert({...d,is_published:false});b.disabled=false;if(error)return say(msg,'تعذر إرسال التقييم. حاول مرة أخرى.',true);form.reset();say(msg,'شكرًا ليك! تقييمك وصل وهيظهر بعد المراجعة.');});
 loadPublic();
})();