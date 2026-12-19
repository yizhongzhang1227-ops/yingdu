'use strict';
const $=q=>document.querySelector(q), $$=q=>[...document.querySelectorAll(q)];
const escapeHtml=v=>String(v).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&#39;');
const paths={
 book:'M12 6Q7 3 2 5v15q5-2 10 0 5-2 10 0V5q-5-2-10 1v14',
 grid:'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
 out:'M4 15v5h16v-5M12 3v12m-5-5 5 5 5-5',
 upload:'M4 15v5h16v-5M12 15V3m-5 5 5-5 5 5',
 search:'M18 10a8 8 0 1 1-16 0 8 8 0 1 1 16 0m-2 6 6 6',
 crop:'M6 2v16h16M2 6h16v16', x:'M5 5l14 14M5 19 19 5',check:'M3 13l6 6L21 5',
 prev:'M15 5l-7 7 7 7',next:'M9 5l7 7-7 7',play:'M6 4l13 8-13 8z',stop:'M7 4v16M17 4v16',
 zoom:'M3 9V3h6M15 3h6v6M21 15v6h-6M9 21H3v-6', swap:'M3 7h17l-4-4M21 17H4l4 4',
 lock:'M5 10h14v11H5ZM8 10V6a4 4 0 0 1 8 0v4M12 14v3',
 image:'M3 3h18v18H3zM4 18l6-6 4 4 4-4 3 3M8 8h.5'
};
function icon(k){return `<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${paths[k]}"/></svg>`}
$$('[data-icon]').forEach(el=>el.insertAdjacentHTML('afterbegin',icon(el.dataset.icon)));
let timer; function toast(msg){clearTimeout(timer);$('#toast').textContent=msg;$('#toast').classList.add('show');timer=setTimeout(()=>$('#toast').classList.remove('show'),3200)}
const defaults=()=>[{name:'拱廊入口',x:131,y:263},{name:'街角咖啡',x:258,y:141},{name:'江边步道',x:502,y:104},{name:'电车站',x:453,y:273}];
const letter=i=>'ABCD'[i], pad=n=>String(n).padStart(2,'0');
const cnTime=t=>t.slice(11,19);
function readImage(src){return new Promise((res,rej)=>{let i=new Image();i.onload=()=>res(i);i.onerror=()=>rej(Error('图片无法解码，请改用有效的 PNG、JPEG 或 WebP。'));i.src=src})}
function draw(image,box=[0,0,1,1],maxSide=1280){
  let c=document.createElement('canvas'),w=image.naturalWidth||image.width,h=image.naturalHeight||image.height;
  let [x,y,a,b]=box.map((v,i)=>v*(i%2?h:w)), scale=Math.min(1,maxSide/Math.max(a,b));
  c.width=Math.max(1,Math.round(a*scale));c.height=Math.max(1,Math.round(b*scale));
  let ctx=c.getContext('2d',{willReadFrequently:true});ctx.fillStyle='#fff';ctx.fillRect(0,0,c.width,c.height);
  ctx.imageSmoothingQuality='high';ctx.drawImage(image,x,y,a,b,0,0,c.width,c.height); return c;
}
const pack=c=>({url:c.toDataURL('image/png'),w:c.width,h:c.height});
async function raster(pic,crop){
  const c=draw(await readImage(pic.url),crop,216);
  const pixels=c.getContext('2d').getImageData(0,0,c.width,c.height);
  return crop?{width:c.width,height:c.height,data:pixels.data,frac:crop.slice(2)}:pixels
}
let sourceGallery=[],db=[],reference=null,points=defaults(),current='',filter='route',verified=false,limit=68,suggested=68,elapsed=0,playing=null,abort=null;
let sample='sun',customDB=false,msg='';const states={keep:'已保留',wait:'待复核',drop:'已排除'};
const hasDecisions=()=>db.some(r=>r.state==='keep'||r.state==='drop');
const beltGallery=[15,2,14,8,3,13,6,10,7,12,9,4,16,11,5];
const times=[130,255,119,162,260,368,406,433,582,518,545,503,688,726,780,832];
async function demo(key){
  if(['belt'].includes(key))return fieldDemo(key);
  const meta=probes[key], p=await readImage(sheets.probes),sheet=await readImage(sheets[meta.set]);
  const idx=meta.index,c=draw(p,[idx%2/2,Math.floor(idx/2)/2,.5,.5]);
  const ref={...pack(c),box:[...meta.crop],name:meta.name,sim:true};
  const frames=Array.from({length:16},(_,i)=>{
    const cam=Math.floor(i/4), sec=times[i],hh=key==='rain'?15:10;
    const time=`2026-12-18T${hh}:${pad(12+Math.floor(sec/60))}:${pad(sec%60)}`;
    return {...pack(draw(sheet,[i%4/4,cam/4,.25,.25])),cam,time,key:letter(cam)+'-'+pad(i%4+1),sim:true};
  }).reverse();
  return search(ref,frames,key,defaults(),false);
}
function runWorker(){
 const core=buildEngine(); let query;
 self.onmessage=({data})=>{
   try{
     if(data.ref){query=core.template(data.ref);self.postMessage({limit:query.limit})}
     else self.postMessage(core.compare(query,data.image));
   }catch(e){self.postMessage({error:e.message})}
 }
}
async function search(ref,frames,key,sites,local){
 stop();const busy=$('#busy'), cancel=$('#cancelRun'), progress=$('progress');
 busy.hidden=false;cancel.hidden=!db.length;progress.value=0;
 const start=performance.now(), result=[];let worker,url,cancelled=false;
 cancel.onclick=()=>{cancelled=true;abort?.()};
 try{
   const originals=frames;
   const batch=await identity(ref,frames,sites);
   frames=batch.accepted;
   const b=new Blob([buildEngine.toString(),'\n(',runWorker.toString(),')();'],{type:'text/javascript'});
   url=URL.createObjectURL(b);worker=new Worker(url);
   function compute(payload){
     if(cancelled)throw Error('已取消，原有图库与复核结果未变。');
     return new Promise((res,rej)=>{
       abort=()=>rej(Error('已取消，原有图库与复核结果未变。'));
       worker.onmessage=e=>e.data.error?rej(Error(e.data.error)):res(e.data);
       worker.onerror=()=>rej(Error('检索线程不可用，请用新版 Chrome 打开。'));
       worker.postMessage(payload);
     });
   }
   let {limit:recommend}=await compute({ref:await raster(ref,ref.box)});
   for(let i=0;i<frames.length;i++){
     $('#busyText').textContent=`本机检索　${i+1} / ${frames.length}`;
     progress.value=i/frames.length;
     const pic=frames[i],res=await compute({image:await raster(pic)});
     result.push({...pic,...res,state:'wait'});
   }
   elapsed=performance.now()-start;
   sourceGallery=originals;fingerprint=batch.group;checks=batch.checks;historyLog=[];lastError='';
   db=result;reference=ref;sample=key;points=sites;customDB=local;verified=false;filter='route';suggested=limit=recommend;
   current=timeline(db,limit)[0]?.key||'';
   $('#reference').innerHTML=photo(reference,reference.box,'参考图');
   $('#object').textContent=reference.name;
   describeScene();
   $('#limit').value=limit;$('#resetLimit').textContent='建议 '+limit;$('#set').value=key;
   render();
 }catch(e){lastError=e.message;toast(e.message);$('#set').value=sample;$('#summary').textContent=db.length?('原结果保留 · '+db.length+' 张'):e.message}
 finally{worker?.terminate();if(url)URL.revokeObjectURL(url);abort=null;busy.hidden=true}
}

function photo(pic,box,alt){
 const el=box?`<span class="bbox" style="left:${100*box[0]}%;top:${100*box[1]}%;width:${100*box[2]}%;height:${100*box[3]}%"></span>`:'';
 return `<span class="img" style="aspect-ratio:${pic.w}/${pic.h};--ratio:${pic.w/pic.h}"><img alt="${escapeHtml(alt)}" draggable="false" src="${pic.url}">${el}</span>`
}
function shown(){
 const route=timeline(db,limit,verified);
 const sorted=[...db].sort((a,b)=>a.time.localeCompare(b.time)||a.key.localeCompare(b.key));
 const list=filter==='route'?route:filter==='drop'?sorted.filter(r=>r.state==='drop'):filter==='keep'?sorted.filter(r=>r.state==='keep'):sorted;
 return {route,list}
}
function selected(){return db.find(r=>r.key===current)}
function render(){
 if(!db.length)return;
 const {route,list}=shown();
 if(!list.some(r=>r.key===current))current=list[0]?.key||'';
 const f=selected(), nk=db.filter(r=>r.state==='keep').length, nd=db.filter(r=>r.state==='drop').length;
 $('#map').innerHTML=db.some(v=>v.offset!=null)?tracePanel(route,f):simpleMap(points,route,f?.cam);
 $('#readout').textContent=limit;
 $('#limit').style.setProperty('--pct',(limit-1)/.99+'%');
 $$('[data-route]').forEach(b=>b.classList.toggle('selected',(b.dataset.route==='kept')===verified));
 $('#journey').innerHTML=route.length?route.filter((f,i)=>!i||f.cam!==route[i-1].cam).map(r=>`<b class="${r.cam===f?.cam?'now':''}">${letter(r.cam)}</b>`).join('<span>→</span>'):'暂无轨迹';
 $('#counts').textContent=`${list.length} 张`;
 $('#play').disabled=route.length<2;
 $('#filters').innerHTML=[['route',verified?'已保留轨迹':'候选',route.length],['keep','保留',nk],['drop','排除',nd],['all','图库',db.length]].map(([id,label,num])=>
 `<button class="${filter===id?'selected':''}" data-filter="${id}">${label} ${num}</button>`).join('');
 $('#strip').innerHTML=list.map(r=>`<button class="frame ${current===r.key?'active':''} ${r.state}" data-frame="${r.key}" aria-pressed="${current===r.key}">
   <span class="still">${photo(r,null,'点位 '+letter(r.cam))}<b>${letter(r.cam)}</b><i>${r.score} 分</i></span>
   <span class="when">${offsetLabel(r)}<em>${r.state==='drop'?'排除':r.state==='keep'?'保留':r.score<limit?'低于阈值':'待复核'}</em></span>
   <span class="where">${r.offset!=null?'实拍':r.time.slice(5,10)}　${escapeHtml(points[r.cam].name)}</span></button>`).join('')||'<div class="empty">没有符合条件的图片。可查看全部图库，或调整阈值。</div>';
 $('#prev').disabled=$('#next').disabled=list.length<2;
 $('#reject').disabled=$('#keep').disabled=!f;
 $('#reviewBadge').className='chip '+(f?.state||'');
 $('#reviewBadge').textContent=f?(f.state==='wait'&&f.score<limit?'低于阈值':states[f.state]):'无选中图片';
 $('#focus').innerHTML=f?`<button class="hero photo" id="zoom" aria-label="打开大图对照">${photo(f,f.box,'当前候选图')}<span class="overlay">${icon('zoom')}</span></button>
   <div class="row selectedMeta"><strong>${letter(f.cam)}　${escapeHtml(points[f.cam].name)}</strong><b>${f.score} <small>分</small></b></div>
   <div class="row detail"><time>${f.offset!=null?offsetLabel(f):f.time.replace('T',' ')}</time><button class="link" id="compare">对照查看 ${icon('next')}</button></div>`:'<div class="empty">选中一张图片后，可在这里核对。</div>';
 $('#reject').innerHTML=icon('x')+(f?.state==='drop'?'撤销排除':'排除');
 $('#keep').innerHTML=icon('check')+(f?.state==='keep'?'撤销保留':'保留');
 if(f)$('#zoom').onclick=$('#compare').onclick=compareDialog;
}
function scrollFrame(){const frame=$('.frame.active');if(frame){let parent=$('#strip');parent.scrollLeft=frame.offsetLeft-parent.clientWidth/2+frame.offsetWidth/2}}
function changeFocus(key){current=key;render();scrollFrame()}
function decide(action){
 stop();const f=selected();if(!f)return;const {list}=shown(),i=list.indexOf(f);
 logDecision(f,action);
 const remaining=shown().list;
 if(!remaining.includes(f))current=remaining[Math.min(i,remaining.length-1)]?.key||'';
 render();scrollFrame();toast(f.key+'　'+states[f.state]+' · 已同步更新轨迹')
}
function step(dir){
 const {list}=shown();if(!list.length)return;let i=list.findIndex(r=>r.key===current);
 changeFocus(list[(i+dir+list.length)%list.length].key)
}
function stop(){
 if(playing!==null){clearInterval(playing);playing=null;$('#play').innerHTML=icon('play')+'回放'}
}
$('#play').onclick=()=>{
 if(playing!==null){stop();return}
 filter='route';const items=shown().route;if(items.length<2)return;
 let i=0;changeFocus(items[0].key);$('#play').innerHTML=icon('stop')+'停止';
 playing=setInterval(()=>{i++;if(i>=items.length){stop();return}changeFocus(items[i].key)},1350)
}
$('#map').onclick=e=>{
 const tick=e.target.closest('[data-seek]');if(tick){stop();filter='all';changeFocus(tick.dataset.seek);return}
 const pin=e.target.closest('[data-pin]');if(!pin)return;
 stop();const cam=+pin.dataset.pin;const group=shown().route.filter(f=>f.cam===cam);
 if(!group.length){toast('此点位暂无轨迹候选，可在图库查看所有图片。');return}
 filter='route';changeFocus(group[(group.findIndex(r=>r.key===current)+1)%group.length].key)
}
$('#map').onkeydown=e=>{if((e.key==='Enter'||e.key===' ')&&e.target.closest('[data-pin]')){e.preventDefault();e.target.dispatchEvent(new MouseEvent('click',{bubbles:true}))}};
$('#view').onclick=e=>{if(!e.target.dataset.route)return;stop();verified=e.target.dataset.route==='kept';filter='route';render();scrollFrame()};
$('#strip').onclick=e=>{let b=e.target.closest('[data-frame]');if(b){stop();changeFocus(b.dataset.frame);if(innerWidth<=630)$('.review').scrollIntoView({block:'center'})}};
$('#filters').onclick=e=>{let b=e.target.closest('[data-filter]');if(!b)return;stop();filter=b.dataset.filter;render();scrollFrame()};
$('#prev').onclick=()=>{stop();step(-1)};$('#next').onclick=()=>{stop();step(1)};
$('#keep').onclick=()=>decide('keep');$('#reject').onclick=()=>decide('drop');
$('#limit').oninput=e=>{stop();limit=+e.target.value;filter='route';verified=false;render();scrollFrame()};
$('#resetLimit').onclick=()=>{$('#limit').value=suggested;$('#limit').dispatchEvent(new Event('input'))};
$('#run').onclick=()=>confirmReplace(()=>search(reference,sourceGallery,sample,points,customDB));
$('#set').onchange=e=>{const k=e.target.value;e.target.value=sample;if(k!=='custom')confirmReplace(()=>demo(k),true)};
$('#method').setAttribute('aria-label','方法与引用');$('#method').onclick=methodDialog;$('#library').onclick=libraryDialog;
$('#export').onclick=exportDialog;$('#pick').onclick=()=>cropDialog(true);$('#crop').onclick=()=>cropDialog(false);
document.addEventListener('keydown',e=>{
 if($('#dialog').open||!$('#busy').hidden||['SELECT','INPUT','BUTTON'].includes(e.target.tagName))return;
 if(e.key==='ArrowLeft'||e.key==='ArrowRight'){stop();step(e.key==='ArrowRight'?1:-1)}
});
$('#engine').onclick=statusPanel;$('#reloadLog').onclick=restorePanel;
demo('belt').catch(e=>$('#summary').textContent=e.message);

