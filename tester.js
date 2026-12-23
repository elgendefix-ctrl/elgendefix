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
  if(!$('#mousePanel').hidden&&e.pointerType==='mouse'){
   if(e.button===0)markMouse('left');
   if(e.button===2)markMouse('right');
   if(e.button===1)markMouse('wheel');
   if(e.button===3)markMouse('sideBack');
   if(e.button===4)markMouse('sideForward');
  }
 });
 window.addEventListener('contextmenu',e=>{if($('#mousePanel').hidden===false)e.preventDefault();});
 const scrollStage=$('#scrollStage'),scrollSamples=[];let scrollRunning=false,scrollPaused=false,scrollTimer=null,scrollStarted=0,scrollElapsed=0,scrollRemaining=15,scrollLastSecond=0,scrollSpeedCount=0,scrollPrevDir=0,scrollReversals=0,scrollReverse=0,scrollTotalY=0,scrollMaxY=0,scrollMinY=0,scrollLastX=0,scrollLastY=0,scrollMode='—',scrollUp=0,scrollDown=0;
 const scrollText=(id,value)=>{const el=$('#'+id);if(el)el.textContent=value;};
 function drawScrollChart(){const canvas=$('#scrollChart');if(!canvas)return;const ctx=canvas.getContext('2d'),w=canvas.width=canvas.clientWidth*devicePixelRatio,h=canvas.height=130*devicePixelRatio;ctx.clearRect(0,0,w,h);ctx.strokeStyle='#343434';ctx.lineWidth=devicePixelRatio;for(let y=1;y<4;y++){ctx.beginPath();ctx.moveTo(0,h*y/4);ctx.lineTo(w,h*y/4);ctx.stroke();}if(!scrollSamples.length)return;const max=Math.max(120,...scrollSamples.map(v=>Math.abs(v.value))),mid=h/2;ctx.lineWidth=2.5*devicePixelRatio;for(let i=1;i<scrollSamples.length;i++){const a=scrollSamples[i-1],b=scrollSamples[i],x1=(i-1)/(Math.max(1,scrollSamples.length-1))*w,x2=i/(Math.max(1,scrollSamples.length-1))*w,y1=mid-(a.value/max)*(h*.43),y2=mid-(b.value/max)*(h*.43);ctx.strokeStyle=b.reversed?'#ff4545':'#ffd400';ctx.beginPath();ctx.moveTo(x1,y1);ctx.lineTo(x2,y2);ctx.stroke();}}
 function scrollReset(){clearInterval(scrollTimer);scrollRunning=false;scrollPaused=false;scrollSamples.length=0;scrollStarted=0;scrollElapsed=0;scrollRemaining=Number($('#scrollDuration').value)||15;scrollLastSecond=0;scrollSpeedCount=0;scrollPrevDir=0;scrollReversals=0;scrollReverse=0;scrollTotalY=0;scrollMaxY=0;scrollMinY=0;scrollLastX=0;scrollLastY=0;scrollMode='—';scrollUp=0;scrollDown=0;['scrollSpeed','scrollVertical','scrollMax','scrollMin','scrollDeltaX','scrollMode'].forEach(id=>scrollText(id,'—'));scrollText('scrollSampleCount','0 عينة');scrollText('scrollCountdown',scrollRemaining+' ثانية');scrollText('scrollStageTitle','جاهز لاختبار الاسكرول');scrollText('scrollStageHint','اضغط «ابدأ الاختبار» ثم حرّك عجلة الماوس هنا باستمرار.');scrollText('scrollStageLive','WAITING FOR INPUT');scrollText('scrollStart','ابدأ الاختبار');$('#scrollStart').disabled=false;$('#scrollProgress').style.width='0%';$('#scrollReport').hidden=true;$('#scrollStage').classList.remove('is-running','is-paused','is-reversed');drawScrollChart();}
 function finishScroll(){clearInterval(scrollTimer);scrollRunning=false;scrollPaused=false;scrollText('scrollStart','ابدأ من جديد');$('#scrollStart').disabled=false;$('#scrollStage').classList.remove('is-running','is-paused','is-reversed');scrollText('scrollStageTitle','انتهى الاختبار');scrollText('scrollStageHint','تم جمع البيانات. راجع التقرير بالأسفل.');scrollText('scrollStageLive','TEST COMPLETE');$('#scrollProgress').style.width='100%';const n=scrollSamples.length,quality=n<8?'بيانات غير كافية':scrollReversals===0?'إشارات مستقرة':'تم رصد انعكاسات';scrollText('scrollVerdict',n<8?'أعد الاختبار':scrollReversals>Math.max(2,n*.12)?'يحتاج فحص':'مستقر');scrollText('reportSamples',n);scrollText('reportReversals',scrollReversals);scrollText('reportReverse',scrollReverse);scrollText('reportDuration',Number($('#scrollDuration').value)+' ثانية');scrollText('scrollReportText',n<8?'عدد الإشارات قليل؛ جرّب مدة أطول وحرّك العجلة بانتظام.':scrollReversals>Math.max(2,n*.12)?'تم رصد انعكاسات متكررة في اتجاه الإشارات. أعد الاختبار في اتجاه واحد، وإذا تكرر الأمر فقد تحتاج العجلة إلى فحص فني.':'لم تظهر انعكاسات متكررة في الإشارات المسجلة. ده مؤشر مبدئي جيد، وليس تأكيدًا نهائيًا لسلامة الماوس.');$('#scrollReport').hidden=false;}
 function startScroll(){if(scrollRunning){if(scrollPaused){scrollPaused=false;scrollStarted=Date.now();scrollStage.classList.remove('is-paused');scrollText('scrollStart','إيقاف مؤقت');scrollText('scrollStageLive','TEST RUNNING');scrollTimer=setInterval(tickScroll,200);}else{scrollElapsed+=(Date.now()-scrollStarted)/1000;scrollPaused=true;clearInterval(scrollTimer);scrollStage.classList.add('is-paused');scrollText('scrollStart','استكمال الاختبار');scrollText('scrollStageLive','PAUSED');}return;}scrollReset();scrollRunning=true;scrollStarted=Date.now();scrollStage.classList.add('is-running');scrollText('scrollStageTitle','الاختبار شغال — لف العجلة الآن');scrollText('scrollStageHint','حافظ على اتجاه واحد للحصول على قراءة أدق.');scrollText('scrollStageLive','TEST RUNNING');scrollText('scrollStart','إيقاف مؤقت');$('#scrollReport').hidden=true;scrollTimer=setInterval(tickScroll,200);}
 function tickScroll(){if(!scrollRunning||scrollPaused)return;const elapsed=scrollElapsed+(Date.now()-scrollStarted)/1000,remaining=Math.max(0,scrollRemaining-elapsed);scrollText('scrollCountdown',Math.ceil(remaining)+' ثانية');$('#scrollProgress').style.width=(elapsed/scrollRemaining*100)+'%';const sec=Math.floor(elapsed);if(sec!==scrollLastSecond){scrollLastSecond=sec;scrollText('scrollSpeed',scrollSpeedCount+' / ث');scrollSpeedCount=0;}if(remaining<=0)finishScroll();}
 $('#scrollStart').addEventListener('click',startScroll);$('#scrollReset').addEventListener('click',scrollReset);$('#scrollDuration').addEventListener('change',scrollReset);scrollStage.addEventListener('dblclick',startScroll);
 scrollStage.addEventListener('wheel',e=>{e.preventDefault();if(!scrollRunning||scrollPaused)return;const dy=e.deltaY,dx=e.deltaX,dir=Math.sign(dy);if(!dy&&!dx)return;const reversed=!!(dir&&scrollPrevDir&&dir!==scrollPrevDir);scrollSamples.push({value:dy,reversed});if(scrollSamples.length>180)scrollSamples.shift();scrollSpeedCount++;scrollLastX=dx;scrollLastY=dy;scrollTotalY+=dy;scrollMaxY=Math.max(scrollMaxY,dy);scrollMinY=Math.min(scrollMinY,dy);if(dir<0)scrollUp++;if(dir>0)scrollDown++;if(reversed){scrollReversals++;scrollReverse++;scrollStage.classList.add('is-reversed');scrollText('scrollStageLive','DIRECTION REVERSED!');}else if(dir){scrollStage.classList.remove('is-reversed');scrollText('scrollStageLive','SIGNAL NORMAL');}if(dir)scrollPrevDir=dir;scrollMode=['بكسل','سطر','صفحة'][e.deltaMode]||'غير معروف';scrollText('scrollVertical',Math.round(scrollTotalY));scrollText('scrollMax',Math.round(scrollMaxY));scrollText('scrollMin',Math.round(scrollMinY));scrollText('scrollDeltaX',Math.round(scrollLastX));scrollText('scrollMode',scrollMode);scrollText('scrollSampleCount',scrollSamples.length+' عينة');$('#wheelDot').style.transform='translateY('+((scrollSamples.length%2)?'-5px':'5px')+')';drawScrollChart();},{passive:false});
 window.addEventListener('resize',drawScrollChart);scrollReset();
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