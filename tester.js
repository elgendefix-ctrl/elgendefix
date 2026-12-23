(()=>{
 const $=s=>document.querySelector(s),$$=s=>[...document.querySelectorAll(s)];
 const panels={keyboard:$('#keyboardPanel'),mouse:$('#mousePanel'),headset:$('#headsetPanel')};
 $$('.device-choice').forEach(btn=>btn.addEventListener('click',()=>{
  $$('.device-choice').forEach(x=>x.classList.toggle('active',x===btn));
  Object.entries(panels).forEach(([name,panel])=>panel.hidden=name!==btn.dataset.device);
 }));
 const tested=new Set(),history=[];
 const nice=e=>({' ':'Space','Escape':'Esc','ArrowUp':'↑','ArrowDown':'↓','ArrowLeft':'←','ArrowRight':'→','Control':'Ctrl','Alt':'Alt','Meta':'Win','Backspace':'Backspace','CapsLock':'Caps Lock'}[e.key]||e.key);
 window.addEventListener('keydown',e=>{
  if(e.target?.matches('input,textarea,select'))return;
  if(e.ctrlKey||e.metaKey||e.altKey)return;
  const label=nice(e);tested.add(e.code);
  const key=$('#keyboardVisual [data-code="'+CSS.escape(e.code)+'"]');
  if(key)key.classList.add('tested','pressed');
  $('#lastKey').textContent=label+' · '+e.code;
  $('#keyCount').textContent=tested.size;
  $('#keyFeedback').textContent=key?'تم رصد الزر وتلوينه على الرسم ✓':'تم رصد الزر، لكنه غير موجود في تخطيط الرسم.';
 });
 window.addEventListener('keyup',e=>{const key=$('#keyboardVisual [data-code="'+CSS.escape(e.code)+'"]');if(key)key.classList.remove('pressed');});
 $$('#keyboardVisual [data-code]').forEach(key=>key.addEventListener('click',()=>{key.classList.add('tested');tested.add(key.dataset.code);$('#keyCount').textContent=tested.size;$('#lastKey').textContent=key.textContent+' · اختبار بصري';}));
 $('#resetKeys').addEventListener('click',()=>{tested.clear();$$('#keyboardVisual .tested').forEach(k=>k.classList.remove('tested','pressed'));$('#keyCount').textContent='0';$('#lastKey').textContent='في انتظار ضغط زر...';$('#keyFeedback').textContent='تم تصفير نتيجة الاختبار.';});
 const mouseMap={left:'mLeft',right:'mRight',wheel:'mWheel',sideBack:'mSideBack',sideForward:'mSideForward'};
 function markMouse(type){const target=$('#'+mouseMap[type]);if(!target)return;target.textContent='تم الرصد ✓';target.classList.add('ok');const zone=$('[data-mouse-zone="'+type+'"]');if(zone)zone.classList.add('lit');}
 window.addEventListener('pointerdown',e=>{
  if(e.pointerType==='mouse'){
   if(e.button===0)markMouse('left');
   if(e.button===2)markMouse('right');
   if(e.button===1)markMouse('wheel');
   if(e.button===3)markMouse('sideBack');
   if(e.button===4)markMouse('sideForward');
  }
 });
 window.addEventListener('contextmenu',e=>{if($('#mousePanel').hidden===false)e.preventDefault();});
 let wheelEvents=0,up=0,down=0,previous=0,alternations=0,previousDir=0,absTotal=0;
 window.addEventListener('wheel',e=>{
  if($('#mousePanel').hidden)return;
  const dir=Math.sign(e.deltaY);if(!dir)return;
  wheelEvents++;absTotal+=Math.abs(e.deltaY);if(dir<0)up++;else down++;
  if(previousDir&&dir!==previousDir)alternations++;previousDir=dir;previous=dir;
  const meter=Math.min(100,absTotal/5);$('#encoderMeter').style.width=meter+'%';
  $('#wheelDot').style.transform='translateY('+((wheelEvents%2)?'-5px':'5px')+')';
  $('#encoderStatus').textContent='تم رصد حركة العجلة ✓';
  $('#encoderDetail').textContent='إشارات: '+wheelEvents+' · لأعلى: '+up+' · لأسفل: '+down+' · تغيّر الاتجاه: '+alternations;
  if(wheelEvents>=6&&(!up||!down))$('#encoderStatus').textContent='تم رصد اتجاه واحد فقط — جرّب الاتجاه العكسي';
  else if(wheelEvents>=8&&up>0&&down>0&&alternations>=2)$('#encoderStatus').textContent='الحركة في الاتجاهين مرصودة ✓';
 },{passive:true});
 $$('#mouseVisual [data-mouse-zone]').forEach(zone=>zone.addEventListener('click',()=>markMouse(zone.dataset.mouseZone)));
 let audioContext=null,oscillators=[];
 function stopTone(){oscillators.forEach(o=>{try{o.stop()}catch(_){}});oscillators=[];if(audioContext){audioContext.close().catch(()=>{});audioContext=null;}}
 $$('#headsetPanel [data-tone]').forEach(btn=>btn.addEventListener('click',()=>{
  stopTone();const Ctx=window.AudioContext||window.webkitAudioContext;
  if(!Ctx){$('#audioStatus').textContent='المتصفح لا يدعم اختبار الصوت.';return;}
  audioContext=new Ctx();const mode=btn.dataset.tone;
  const play=(pan)=>{const osc=audioContext.createOscillator(),gain=audioContext.createGain(),panner=audioContext.createStereoPanner();osc.type='sine';osc.frequency.value=440;panner.pan.value=pan;gain.gain.setValueAtTime(.0001,audioContext.currentTime);gain.gain.exponentialRampToValueAtTime(.12,audioContext.currentTime+.05);gain.gain.setValueAtTime(.12,audioContext.currentTime+.65);gain.gain.exponentialRampToValueAtTime(.0001,audioContext.currentTime+.8);osc.connect(gain).connect(panner).connect(audioContext.destination);osc.start();osc.stop(audioContext.currentTime+.82);oscillators.push(osc);};
  if(mode==='left'||mode==='both')play(-1);if(mode==='right'||mode==='both')play(1);
  $('#audioStatus').textContent=mode==='left'?'تم إرسال نغمة لقناة اليسار.':mode==='right'?'تم إرسال نغمة لقناة اليمين.':'تم إرسال نغمة للقناتين.';
 }));
 $('#stopTone').addEventListener('click',()=>{stopTone();$('#audioStatus').textContent='تم إيقاف الصوت.';});
})();