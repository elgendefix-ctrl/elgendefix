(() => {
 const cfg=window.APP_CONFIG||{},ready=cfg.supabaseUrl&&cfg.supabaseAnonKey&&window.supabase;
 const db=ready?window.supabase.createClient(cfg.supabaseUrl,cfg.supabaseAnonKey):null,$=s=>document.querySelector(s);
 const say=(el,msg,error=false)=>{el.textContent=msg;el.classList.toggle('error',error)};
 const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 $('#year').textContent=new Date().getFullYear();
 const date=$('#bookingForm [name="preferred_date"]');if(date)date.min=new Date().toISOString().slice(0,10);
 async function loadPublic(){if(!db)return;const [w,r]=await Promise.all([db.from('service_records').select('id,title,device_type,description,image_url').eq('is_published',true).order('created_at',{ascending:false}).limit(9),db.from('reviews').select('id,customer_name,rating,comment').eq('is_published',true).order('created_at',{ascending:false}).limit(12)]);
 if(!w.error&&w.data.length)$('#workGrid').innerHTML=w.data.map(x=>'<article class="work-card">'+(x.image_url?'<img loading="lazy" src="'+esc(x.image_url)+'" alt="'+esc(x.title)+'">':'<div class="work-placeholder">ELGANDE T FIX</div>')+'<div><h3>'+esc(x.title)+'</h3><p>'+esc(x.device_type)+' — '+esc(x.description)+'</p></div></article>').join('');
 if(!r.error&&r.data.length)$('#reviewsGrid').innerHTML=r.data.map(x=>'<article class="review-card"><strong>'+esc(x.customer_name)+'</strong><div class="rating">'+('★'.repeat(x.rating))+('☆'.repeat(5-x.rating))+'</div><p>'+esc(x.comment)+'</p></article>').join('');}
 $('#reviewForm').addEventListener('submit',async e=>{e.preventDefault();const form=e.currentTarget,msg=$('#reviewMessage'),b=form.querySelector('button');if(!db)return say(msg,'الاتصال بقاعدة البيانات غير جاهز.',true);const d=Object.fromEntries(new FormData(form));d.rating=Number(d.rating);b.disabled=true;const {error}=await db.from('reviews').insert({...d,is_published:false});b.disabled=false;if(error)return say(msg,'تعذر إرسال التقييم. حاول مرة أخرى.',true);form.reset();say(msg,'شكرًا ليك! تقييمك وصل وهيظهر بعد المراجعة.');});

 const cyberDialog=$('#cyberServiceDialog'),cyberForm=$('#cyberServiceForm');
 const openCyber=$('#openCyberService'),closeCyber=$('#closeCyberService');
 if(cyberDialog&&cyberForm&&openCyber&&closeCyber){
  openCyber.addEventListener('click',()=>{if(typeof cyberDialog.showModal==='function')cyberDialog.showModal();else cyberDialog.setAttribute('open','');});
  closeCyber.addEventListener('click',()=>cyberDialog.close());
  cyberDialog.addEventListener('click',e=>{if(e.target===cyberDialog)cyberDialog.close();});
  cyberForm.addEventListener('submit',e=>{e.preventDefault();if(!cyberForm.reportValidity())return;window.location.href='https://khaled-elgande.github.io/elgandetfix/#booking';});
 }
 loadPublic();
})();