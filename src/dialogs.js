const dialog=$('#dialog');
function modal(title,html,style=''){
 stop();if(dialog.open)dialog.close();
 dialog.className=style;
 dialog.innerHTML=`<div class="bar dhead"><h2>${title}</h2><button id="close" aria-label="关闭" class="subtle">${icon('x')}</button></div><div class="content">${html}<div id="error" role="alert"></div></div>`;
 $('#close').onclick=()=>dialog.close();dialog.showModal();dialog.scrollTop=0;
 dialog.oninput=()=>{if($('#error'))$('#error').textContent=''};
}
function fail(e){$('#error').textContent=e.message;$('#error').scrollIntoView({block:'nearest'})}
function confirmReplace(action,replacing=false){
 if(!hasDecisions()&&!(replacing&&(customDB||(!reference.sim&&!reference.real))))return action();
 modal('开始新的检索？',`<p>已有的复核选择将被清空。${replacing?'打开样例会替换当前参考图及图库。':''}如需留存，请先导出复核记录。</p>
 <div class="end"><button id="back">返回</button><button class="primary" id="continue">继续检索</button></div>`,'compact');
 $('#back').onclick=()=>dialog.close();$('#continue').onclick=()=>{dialog.close();action()};
}
function compareDialog(){
 const f=selected();if(!f)return;
 modal('对照查看　'+f.key,`<div class="twoCompare"><div><h3>参考目标</h3><div class="photo">${photo(reference,reference.box,'参考图')}</div></div><div><h3>${letter(f.cam)}　${escapeHtml(points[f.cam].name)} <small>${f.offset!=null?offsetLabel(f):f.time.replace('T',' ')}</small></h3><div class="photo">${photo(f,f.box,'候选图')}</div></div></div>
 <div class="scores">${(f.extra.method==='patch'?['局部相似','方向一致','周边平滑','候选分离']:['整体颜色','分区颜色','明暗布局','边缘纹理']).map((v,i)=>`<div>${v}<b>${f.parts[i]}</b><progress value="${f.parts[i]}" max="100"></progress></div>`).join('')}</div>
 <p>总相似分 <strong>${f.score}</strong>。${f.extra.method==='patch'?'小物件旋转比对，候选角度 '+f.extra.angle+'°。四项为辅助读数。':'已考虑显色覆盖、背景与小框修正。'}每张图取最相近区域，框仅辅助定位。请核对口袋、提手和遮挡等细节。</p>
 <div class="end"><button id="markDrop">${f.state==='drop'?'撤销排除':'排除'}</button><button class="primary" id="markKeep">${f.state==='keep'?'撤销保留':'保留'}</button></div>`,'large');
 $('#markDrop').onclick=()=>{dialog.close();decide('drop')};$('#markKeep').onclick=()=>{dialog.close();decide('keep')}
}
const policy='仅限获授权的非监控图片，拍到的人须同意。不得使用人脸、身体特征或身份信息作参考。';
async function readLocal(file){
 if(!file||!/^image\/(jpeg|png|webp)$/.test(file.type))throw Error('仅支持 JPEG、PNG 和 WebP 图片。');
 if(file.size>12*1024*1024)throw Error('单张图片不得超过 12 MB。');
 const u=URL.createObjectURL(file);
 try{
  const i=await readImage(u);const a=i.width/i.height;
  if(Math.min(i.width,i.height)<40||a<.2||a>5||i.width*i.height>26000000)throw Error('图片过小、过长或超过 2600 万像素。请更换图片。');
  const c=draw(i,undefined,960);
  return {url:c.toDataURL('image/jpeg',.94),w:c.width,h:c.height,sim:false};
 }finally{URL.revokeObjectURL(u)}
}
function cropDialog(replace){
 let src=replace?null:{...reference,box:[...reference.box]},anchor=null;
 modal('框选参考物',`<p>${policy} 请紧贴物品、背包或服饰拖出矩形，避开人脸和背景。</p>
 <div id="cropPane" class="photo"></div><div class="row fileRow"><label class="btn">${icon('upload')} 选择参考图<input id="refFile" type="file" accept="image/png,image/jpeg,image/webp" hidden></label><span id="size"></span></div>
 <label class="agree"><input type="checkbox" id="author" ${src?.sim?'checked':''}> 已核实授权，框内仅含物品或服饰外观。</label>
 <div class="end"><button id="applyCrop" class="primary">按选区检索</button></div>`);
 const pane=$('#cropPane');
 function update(){
   pane.innerHTML=src?photo(src,src.box,'在这里拖动框选'):'<span>请先选择参考图</span>';
   $('#size').textContent=src&&src.box?`选区 ${Math.round(src.w*src.box[2])} × ${Math.round(src.h*src.box[3])} px`:'等待框选';
 }
 update();if(replace)$('#refFile').click();
 $('#refFile').onchange=async e=>{
  if(!e.target.files.length)return;let f=e.target.files[0];
  try{let s=await readLocal(f);if(!dialog.open||$('#refFile')!==e.target)return;src={...s,name:'自选物品',box:null};$('#author').checked=false;$('#error').textContent='';update()}catch(e){fail(e)}
 };
 function coords(e){
  const rect=$('#cropPane .img').getBoundingClientRect();
  return [Math.min(1,Math.max(0,(e.clientX-rect.x)/rect.width)),Math.min(1,Math.max(0,(e.clientY-rect.y)/rect.height))]
 }
 pane.onpointerdown=e=>{if(!src||!e.target.closest('.img'))return;$('#error').textContent='';e.preventDefault();anchor=coords(e);pane.setPointerCapture(e.pointerId)};
 pane.onpointermove=e=>{
   if(!anchor)return;let [x,y]=coords(e);src.box=[Math.min(x,anchor[0]),Math.min(y,anchor[1]),Math.abs(x-anchor[0]),Math.abs(y-anchor[1])];update()
 };
 pane.onpointerup=e=>{if(anchor)pane.onpointermove(e);anchor=null};pane.onpointercancel=()=>{anchor=null};
 $('#applyCrop').onclick=()=>{
  if(!src?.box)return fail(Error('请拖动框选参考物。'));
  const w=src.w*src.box[2],h=src.h*src.box[3];
  if(w<16||h<16||w/h<.17||w/h>6)return fail(Error('选区过小或过窄，请重新框选。'));
  if(!$('#author').checked)return fail(Error('请核实图像授权与框选范围。'));
  dialog.close();confirmReplace(()=>search(src,sourceGallery,'custom',points,customDB))
 }
}
function libraryDialog(){
 let working=sourceGallery.map(f=>({...f})),sites=points.map(p=>({...p})),dirty=false,slot=0,counter=0;
 modal('管理图库',`<p>${policy} 支持 1–80 张。本机内存处理，刷新后自建图库和复核结果清空。上传前请按北京时间核对拍摄时间。</p>
 <div class="libraryGrid"><div><div id="editMap"></div><p class="help">选择点位，在示意图上单击可移位。坐标仅用于示意。</p>
 <div class="row siteRow"><select aria-label="选择点位" id="cam">${sites.map((p,i)=>`<option value="${i}">点位 ${letter(i)}</option>`).join('')}</select><input id="camName" aria-label="点位名称" maxlength="7" value="${escapeHtml(sites[0].name)}"></div>
 <div class="row siteRow"><input type="datetime-local" id="start" aria-label="首图时间" step="1" value="2026-12-19T10:00:00"><label class="btn" id="addLabel">${icon('upload')} 加入图片<input type="file" hidden multiple id="files" accept="image/png,image/jpeg,image/webp"></label></div>
 <p class="help">首次添加将替换样例。每批按文件名排序，首图时间须指定，之后每张暂加 1 分钟，可逐项修改。</p></div>
 <div><div class="bar"><strong id="libCount"></strong><button id="empty" class="link">清空草稿</button></div><div id="table"></div></div></div>
 <label class="agree"><input type="checkbox" id="simLib"> 本次导入的是 程序模拟图片，页面和导出文件标注为模拟。</label><label class="agree"><input type="checkbox" id="confirmLib"> 我已核对来源、点位和时间，确认用此草稿替换当前图库并重新检索，清空上一轮复核。</label>
 <div class="end"><button id="applyLib" class="primary">应用并检索</button></div>`,'large');
 const map=$('#editMap'),table=$('#table');
 if(working.some(f=>f.offset!=null))working=[];
 if(customDB&&working.every(r=>r.sim))$('#simLib').checked=true;
 function preview(){map.innerHTML=simpleMap(sites,[],slot,true)}
 function list(){
  $('#libCount').textContent='草稿 · '+working.length+' 张';
  table.innerHTML=working.map((r,i)=>`<div class="libRow"><img alt="图 ${i+1}" src="${r.url}"><b>${letter(r.cam)}</b><input type="datetime-local" aria-label="第 ${i+1} 张时间" data-idx="${i}" step="1" value="${r.time}"><button data-remove="${i}" aria-label="移除第 ${i+1} 张" class="subtle">${icon('x')}</button></div>`).join('')||'<p>请选择点位并加入图片。</p>';
  preview();
 }
 function setSlot(i){slot=i;$('#cam').value=i;$('#camName').value=sites[slot].name;preview()}
 $('#cam').onchange=e=>setSlot(+e.target.value);
 $('#camName').oninput=e=>{sites[slot].name=e.target.value.trim();preview()};
 map.onclick=e=>{
  let pin=e.target.closest('[data-pin]');if(pin)return setSlot(+pin.dataset.pin);
  const rect=map.querySelector('svg').getBoundingClientRect(),x=Math.round((e.clientX-rect.left)/rect.width*660),y=Math.round((e.clientY-rect.top)/rect.height*386);
  if(sites.some((s,i)=>i!==slot&&Math.hypot(s.x-x,s.y-y)<58))return fail(Error('两个点位过近，请分开标记。'));
  Object.assign(sites[slot],{x:Math.max(24,Math.min(636,x)),y:Math.max(24,Math.min(359,y))});preview()
 };
 list();table.oninput=e=>{if(e.target.dataset.idx) working[+e.target.dataset.idx].time=toSeconds(e.target.value)};
 table.onclick=e=>{const b=e.target.closest('[data-remove]');if(b){working.splice(+b.dataset.remove,1);list()}};
 $('#empty').onclick=()=>{working=[];list()};
 const toSeconds=t=>t.length===16?t+':00':t;
 function valid(t){return /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d$/.test(t)&&Number.isFinite(Date.parse(t+'Z'))}
 const add=$('#files'),apply=$('#applyLib');
 add.onchange=async e=>{
  const fs=[...add.files].sort((a,b)=>a.name.localeCompare(b.name,undefined,{numeric:true})),cam=slot;
  add.value='';if(!fs.length)return;
  const first=toSeconds($('#start').value),replace=!dirty&&!customDB;
  if(!valid(first))return fail(Error('请输入首图时间。'));
  if(fs.length+(replace?0:working.length)>80)return fail(Error('图库最多可容纳 80 张图片。'));
  let batch=[];
  try{
   add.disabled=apply.disabled=true;$('#error').textContent='';
   for(let f of fs){
    const pic=await readLocal(f);
    if(!dialog.open||$('#files')!==add)return;
    const time=new Date(Date.parse(first+'Z')+60000*batch.length).toISOString().slice(0,19);
    batch.push({...pic,time,cam,key:letter(cam)+'-'+String(++counter+db.length).padStart(3,'0')})
   }
   if(replace)working=[];dirty=true;working.push(...batch);$('#simLib').checked=false;list();table.scrollTop=table.scrollHeight;
   $('#confirmLib').checked=false;
  }catch(e){fail(e)}finally{add.disabled=apply.disabled=false}
 };
 apply.onclick=()=>{
  if(!working.length)return fail(Error('请先添加图片。'));
  if(working.some(r=>!valid(r.time)))return fail(Error('请检查图片时间。'));
  if(sites.some(s=>!s.name.trim()))return fail(Error('点位名称不能为空。'));
  if(!$('#confirmLib').checked)return fail(Error('请先确认图库来源和时间。'));
  working.forEach((f,i)=>f.key=letter(f.cam)+'-'+String(i+1).padStart(3,'0'));
  const imported=dirty||customDB;
  if(working.some(f=>f.offset!=null)){return fail(Error('实拍演示保留片内时间。请先清空草稿，再导入自己的图库。'))}
  if($('#simLib').checked)working.forEach(f=>f.sim=true);
  dialog.close();search(reference,working,'custom',sites,imported)
 }
}
function download(name,value){
 const u=URL.createObjectURL(new Blob([JSON.stringify(value,null,2)],{type:'application/json'}));
 const a=document.createElement('a');a.href=u;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(u),5000)
}
function exportDialog(){
 const kept=timeline(db,limit,true);
 modal('导出复核',`<p>本轮检索 ${db.length} 张，人工保留 ${kept.length} 张，排除 ${db.filter(f=>f.state==='drop').length} 张。导出到本机，不含源文件名或图片。</p>
 <h3>复核记录</h3><p>含操作顺序、复核后轨迹与内容摘要，可在同批图片上恢复。模拟时间只为演示。</p>
 <button id="audit">下载完整记录 JSON</button>
 <h3>对接 #10 预警看板</h3><p>仅含人工保留项，按时间导出。每条都是待核实的外观相似线索，不能据此自动处置。</p>
 <button id="pass" class="primary" ${kept.length?'':'disabled'}>下载 ${kept.length} 条线索 JSON</button>`,'compact');
 const convert=f=>({key:f.key,offset:f.offset??null,id:'YD-'+fingerprint.slice(0,12)+'-'+f.time.replace(/[^0-9]/g,'')+'-'+f.key,source:'#07',time:f.time+'+08:00',camera:letter(f.cam)+' · '+points[f.cam].name,type:'物品外观相似提示',summary:(f.offset!=null?'实拍 · 片内 '+f.offset+' 秒 · 时间为演示锚点 · ':f.sim?'程序模拟图 · ':'本地图片 · ')+reference.name+' · 相似分 '+f.score+' · '+states[f.state]+'，仅供复核',score:f.score,status:f.state,simulated:f.sim});
 $('#pass').onclick=()=>download('映渡-07-人工保留.json',kept.map(convert));
 $('#audit').onclick=()=>download('映渡-07-本机复核.json',{version:'2.1.0',source:'#07',batch:fingerprint,actions:historyLog,route:outline(timeline(db,limit)),kept:outline(kept),dedup:checks,exported:new Date().toISOString(),threshold:limit,suggested,elapsedMs:Math.round(elapsed),points,subject:reference.name,referenceBox:reference.box,geography:'虚构示意坐标，非真实定位',records:[...db].sort((a,b)=>a.time.localeCompare(b.time)||a.key.localeCompare(b.key)).map(f=>({...convert(f),contentId:f.contentId,active:timeline(db,limit).includes(f),correction:f.extra,box:f.box,components:f.parts,overThreshold:f.score>=limit,inCandidates:timeline(db,limit).includes(f)}))})
}
function methodDialog(){
 modal('方法与引用',`<div class="note">映渡 2.1.0　·　离线图像检索　·　无预训练模型、无权重、无云端接口</div>
 <h3>用局部图像找候选 [1] [2] [3]</h3><p>框定物品、背包或服饰，检索器只接收像素。先把长边缩至至多 216 像素，再用积分图加速多尺度滑动窗口，对比 16 档颜色和 3 × 4 分区，兼顾水平镜像。每幅只取一个最佳区域。</p>
 <p>选区宽高分别占原图对应边 2.8% 至 18% 时，采用局部旋转模板 [3]，按相对大小尝试多尺度和方向，比较亮度、色差及边缘，弱色目标另考虑边缘方向、周边杂乱度与全图边缘密度。缩放、反光或更换视角可能导致错框。其他选区的分数由整体颜色 43%、分区颜色 37%、明暗布局 15%、边缘纹理 5% 组合，并对背景和小框扣分。复核分区的显色覆盖，缺少辅助颜色最多扣 34 分，低饱和中局部集中的色块最多加 14 分。暗色物体同时检查两侧轮廓。彩色通道占比不足 25% 时建议 78 分，否则建议 68 分。相似分与概率无关。</p>
 <h3>由人工确认去留</h3><p>点时间线或地图切换图片，同点位可重复点击。保留项始终进入候选，排除项可撤销。用「图库」查低分图；同秒按图片编号排序。图片间隔不能证明实际经过的地点。</p>
 <h3>限制与来源</h3><p>近色物体、视觉遮挡、远小目标容易错漏。仅作线索提示，禁用真实监控、身份信息、人脸与生物特征。本机内存处理，刷新会重置记录。公开交互版仅含程序绘制物品图，四个点位和时间均为模拟。请勿上传真实图片。</p>
 <p>下列为已核对的方法文档。自编 JavaScript 实现，未包含 OpenCV 库。示例为 Canvas 程序绘制，仅用于本地模拟。</p>
 <div class="refs">[1] OpenCV 4.13.0 · Integral images<br>https://docs.opencv.org/4.13.0/d7/d1b/group__imgproc__misc.html<br>[2] OpenCV 4.13.0 · HISTCMP_INTERSECT<br>https://docs.opencv.org/4.13.0/d6/dc7/group__imgproc__hist.html<br>[3] OpenCV 4.13.0 · Template matching<br>https://docs.opencv.org/4.13.0/df/dfb/group__imgproc__object.html</div>`)
}

