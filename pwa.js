(()=> {
 let installPrompt=null;
 const isIOS=()=>/iphone|ipad|ipod/i.test(navigator.userAgent)&&!window.MSStream;
 const isStandalone=()=>window.matchMedia('(display-mode: standalone)').matches||navigator.standalone===true;
 const button=document.createElement('button');
 button.type='button';button.className='pwa-install-button';button.textContent='تثبيت التطبيق';
 button.setAttribute('aria-label','تثبيت تطبيق ELGANDE T FIX');
 const header=document.querySelector('.topbar');
 if(header){const menu=header.querySelector('.menu-toggle');header.insertBefore(button,menu||null);}
 window.addEventListener('beforeinstallprompt',event=>{event.preventDefault();installPrompt=event;button.hidden=false;});
 window.addEventListener('appinstalled',()=>{installPrompt=null;button.textContent='تم تثبيت التطبيق';button.disabled=true;});
 button.addEventListener('click',async()=>{
  if(isStandalone()){alert('تطبيق ELGANDE T FIX مثبت بالفعل على جهازك.');return;}
  if(installPrompt){
   installPrompt.prompt();
   const choice=await installPrompt.userChoice;
   if(choice?.outcome==='accepted')button.textContent='جاري التثبيت…';
   installPrompt=null;
   return;
  }
  if(isIOS()){
   alert('لتثبيت ELGANDE T FIX على الآيفون:\n1- افتح الموقع من متصفح Safari.\n2- اضغط زر المشاركة (المربع والسهم).\n3- اختر «إضافة إلى الشاشة الرئيسية».\n4- اضغط «إضافة».');
   return;
  }
  alert('لو خيار التثبيت مش ظاهر تلقائيًا، افتح قائمة المتصفح ⋮ ثم اختر «تثبيت التطبيق» أو «إضافة إلى الشاشة الرئيسية».');
 });
 if('serviceWorker' in navigator){window.addEventListener('load',()=>navigator.serviceWorker.register('./sw.js').catch(()=>{}));}
})();