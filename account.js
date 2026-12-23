(()=>{
 const cfg=window.APP_CONFIG||{},db=window.supabase?.createClient(cfg.supabaseUrl,cfg.supabaseAnonKey),$=s=>document.querySelector(s);
 const loginForm=$('#loginForm'),signupForm=$('#signupForm'),authPanel=$('#authPanel'),signedIn=$('#signedInPanel');
 const params=new URLSearchParams(location.search),rawNext=params.get('next'),next=['booking.html','tracking.html'].includes(rawNext)?rawNext:null;
 const say=(el,text,error=false)=>{el.textContent=text;el.classList.toggle('error',error)};
 function showView(view){loginForm.hidden=view!=='login';signupForm.hidden=view!=='signup';document.querySelectorAll('[data-auth-view]').forEach(b=>b.classList.toggle('active',b.dataset.authView===view))}
 async function renderSession(){
  if(!db){say($('#loginMessage'),'تعذر الاتصال بقاعدة البيانات.',true);return}
  const {data,error}=await db.auth.getSession();
  if(error){say($('#loginMessage'),'تعذر قراءة جلسة الحساب: '+error.message,true);return}
  const user=data.session?.user;
  if(user){if(next){location.replace(next);return}authPanel.hidden=true;signedIn.hidden=false;$('#accountEmail').textContent=user.email||'تم تسجيل الدخول بنجاح'}
  else{authPanel.hidden=false;signedIn.hidden=true;showView('login')}
 }
 document.querySelectorAll('[data-auth-view]').forEach(b=>b.addEventListener('click',()=>showView(b.dataset.authView)));
 loginForm.addEventListener('submit',async e=>{
  e.preventDefault();const button=loginForm.querySelector('button[type="submit"]'),d=Object.fromEntries(new FormData(loginForm));
  button.disabled=true;say($('#loginMessage'),'جاري تسجيل الدخول...');
  const {error}=await db.auth.signInWithPassword({email:d.email.trim(),password:d.password});
  button.disabled=false;if(error){say($('#loginMessage'),'تعذر تسجيل الدخول: '+error.message,true);return}await renderSession();
 });
 signupForm.addEventListener('submit',async e=>{
  e.preventDefault();const button=signupForm.querySelector('button[type="submit"]'),d=Object.fromEntries(new FormData(signupForm));
  button.disabled=true;say($('#signupMessage'),'جاري إنشاء الحساب...');
  const redirect=location.origin+location.pathname+(next?'?next='+encodeURIComponent(next):'');
  const {data,error}=await db.auth.signUp({email:d.email.trim(),password:d.password,options:{data:{full_name:d.full_name.trim()},emailRedirectTo:redirect}});
  button.disabled=false;if(error){say($('#signupMessage'),'تعذر إنشاء الحساب: '+error.message,true);return}
  if(data.session){await renderSession();return}
  say($('#signupMessage'),'الحساب اتعمل. افتح رسالة التأكيد اللي وصلتك على البريد الإلكتروني، وبعدها سجّل دخولك.');
 });
 $('#googleAccountLogin').addEventListener('click',async()=>{
  const redirect=location.origin+location.pathname+(next?'?next='+encodeURIComponent(next):'');
  const {error}=await db.auth.signInWithOAuth({provider:'google',options:{redirectTo:redirect}});
  if(error)say($('#loginMessage'),'تعذر تسجيل الدخول باستخدام Google: '+error.message,true);
 });
 $('#accountLogout').addEventListener('click',async()=>{const {error}=await db.auth.signOut();if(error){alert('تعذر تسجيل الخروج: '+error.message);return}location.replace('account.html')});
 db?.auth.onAuthStateChange(event=>{if(event==='SIGNED_IN'||event==='SIGNED_OUT')Promise.resolve().then(renderSession)});
 renderSession();
})();