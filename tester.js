(()=>{
 const $=s=>document.querySelector(s),tested=new Set(),history=[];
 const stage=$('.keyboard-stage'),last=$('#lastKey'),hist=$('#keyHistory'),count=$('#keyCount');
 const nice=e=>({ ' ':'Space','Escape':'Esc','ArrowUp':'↑','ArrowDown':'↓','ArrowLeft':'←','ArrowRight':'→','Control':'Ctrl','Alt':'Alt','Meta':'Win','Backspace':'Backspace','CapsLock':'Caps Lock',' ':'Space'}[e.key]||e.key);
 function keydown(e){
  if(['INPUT','TEXTAREA'].includes(document.activeElement?.tagName))return;
  if(e.ctrlKey||e.metaKey||e.altKey)return;
  const label=nice(e);last.textContent=label+'  ·  '+e.code;
  tested.add(e.code);history.unshift(label);if(history.length>12)history.pop();
  count.textContent=tested.size;hist.innerHTML=history.map(x=>'<span>'+x.replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]))+'</span>').join('');
 }
 window.addEventListener('keydown',keydown);
 $('#resetKeys').addEventListener('click',()=>{tested.clear();history.length=0;count.textContent='0';last.textContent='في انتظار ضغط زر...';hist.innerHTML='';});
 document.querySelectorAll('[data-mouse]').forEach(btn=>{
  const type=btn.dataset.mouse;
  const record=()=>{$('#mouse'+type[0].toUpperCase()+type.slice(1)).textContent='تم تسجيل الضغط ✓';$('#mouseFeedback').textContent='تم رصد '+btn.firstChild.textContent.trim()+' بنجاح.';};
  btn.addEventListener('click',e=>{if(type!=='right')record();});
  btn.addEventListener('contextmenu',e=>{if(type==='right'){e.preventDefault();record();}});
  btn.addEventListener('auxclick',e=>{if(type==='middle'&&e.button===1){e.preventDefault();record();}});
  btn.addEventListener('pointerdown',e=>{if(type==='middle'&&e.button===1)record();});
 });
 let clicks=0,lastClick=0;
 const clickArea=$('#clickArea');
 function click(){const now=performance.now();clicks++;$('#clickCount').textContent='عدد الضغطات: '+clicks;$('#doubleClickStatus').textContent=(now-lastClick<450&&lastClick>0)?'اختبار الدبل كليك: ناجح ✓':'اختبار الدبل كليك: اضغط مرتين بسرعة';lastClick=now;}
 clickArea.addEventListener('click',click);
 clickArea.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();click();}});
 let scrollTotal=0;
 $('#scrollArea').addEventListener('wheel',e=>{scrollTotal+=e.deltaY;const pct=Math.max(0,Math.min(100,50+scrollTotal/12));$('#scrollMeter').style.width=pct+'%';$('#scrollStatus').textContent='حركة الاسكرول: '+Math.round(scrollTotal)+' · '+(e.deltaY<0?'لأعلى':'لأسفل');},{passive:true});
 const led=$('#ledPreview');let anim=null;
 document.querySelectorAll('[data-led]').forEach(btn=>btn.addEventListener('click',()=>{
  if(anim){clearInterval(anim);anim=null;}led.className='led-preview';
  const mode=btn.dataset.led;
  if(mode==='rainbow'){led.classList.add('led-rainbow');}
  else if(mode!=='off'){led.style.background=mode;}
  else led.style.background='#090909';
 }));
})();