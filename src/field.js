const buildVersion='2.1.0';
let fingerprint='',checks={duplicates:0,references:0},historyLog=[],lastError='';
async function signature(value){
 const data=new TextEncoder().encode(value);
 return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',data)),n=>n.toString(16).padStart(2,'0')).join('');
}
async function identity(ref,frames,sites){
 const refId=await signature(ref.url),seen=new Set(),accepted=[];
 let references=0,duplicates=0;
 for(const item of frames){
  const id=await signature(item.url);
  if(id===refId){references++;continue}
  if(seen.has(id)){duplicates++;continue}
  seen.add(id);accepted.push({...item,contentId:id})
 }
 if(!accepted.length)throw Error('图库仅含参考照或没有图片，已保留原结果。');
 const group=await signature(JSON.stringify([buildVersion,refId,ref.box,sites,accepted.map(v=>[v.contentId,v.cam,v.key,v.time,v.sim])]));
 return {accepted,group,checks:{references,duplicates}};
}
const offsetLabel=f=>f.offset!=null?'片内 '+f.offset.toFixed(1)+' 秒':cnTime(f.time);
function logDecision(f,action){
 const next=f.state===action?'wait':action;
 historyLog.push({seq:historyLog.length+1,key:f.key,from:f.state,to:next,when:new Date().toISOString()});
 f.state=next;
}
async function fieldDemo(key){
 const sheet=await readImage(sheets.belt);
 const get=i=>pack(draw(sheet,[i%4/4,Math.floor(i/4)/4,.25,.25]));
 const ref={...get(0),box:[122/384,39/256,141/384,195/256],name:'紫色箱 · 黄带',sim:true};
 const t=['','23:49:15','23:52:30','23:45:10','00:02:11','23:45:30','23:51:07','00:06:32','00:00:20','00:02:11','00:04:18','23:59:17','00:09:04','23:51:09','00:09:42','00:06:15'];
 const rows=beltGallery.map(n=>{
  const i=n-1,cam=Math.floor(i/4);
  return {...get(i),key:letter(cam)+'-'+pad(n),time:(t[i].startsWith('23')?'2026-12-18T':'2026-12-19T')+t[i],cam,sim:true}
 });
 return search(ref,rows,key,defaults(),false)
}
function tracePanel(route,f){
 const frames=[...db].sort((a,b)=>a.time.localeCompare(b.time));
 return `<div class="rail"><div class="railHead">片内时间　/　单机位 <b>${route.length} 张候选</b></div><div class="railTicks">${frames.map(x=>`<button data-seek="${x.key}" class="${route.includes(x)?'hot':''} ${x===f?'current':''}" aria-label="片内 ${x.offset} 秒"></button>`).join('')}</div><div class="ends"><span>3.2 s</span><span>54.2 s</span></div>
 <div class="moment">${f?photo(f,f.box,'实拍抽帧'):'当前无选中项'}</div>
 <div class="railNote">实拍节选每 3 秒取图 · 单镜头不推断跨点路线</div></div>`
}
function describeScene(){
 const isStreet=db.some(x=>x.offset!=null);
 const kind=isStreet?'实拍 · 单机位':customDB?(db.every(r=>r.sim)?'本地导入 · 程序模拟图':'本地导入 · 请核时'):(reference.sim?'程序模拟图片':'自选参考 · 模拟图库');
 $('#title').textContent=isStreet?'涩谷路口':customDB?'自建图片库':'江岸街区';
 $('#chip').textContent=kind;
 $('.mapping h2').textContent=isStreet?'原片索引':'点位轨迹';
 $('#sourceLine').textContent=isStreet?'[4] Basile Morin · CC BY-SA 4.0 · 本机节选 0.2 秒作参考，逐帧时间为片内偏移，非真实时钟。':sample==='belt'?'近色对照　｜　检查行李箱中部黄带，留意无带同色箱。点位与拍摄时间均为模拟。':'点击点位联动原图。连线只表示图片拍摄先后，无法证明实际通行路径。';
 $('#summary').textContent=`${new Set(db.map(r=>r.cam)).size} 个点位　/　已检索 ${db.length} 张　/　${(elapsed/1000).toFixed(2)} 秒`;
 $('#stats').textContent=(checks.references+checks.duplicates)?`排除参考 ${checks.references} 张 · 去重 ${checks.duplicates} 张`:'参考照已隔离';
 $('#map').classList.toggle('real',isStreet);
}
function statusPanel(){
 modal('本机检索引擎',`<div class="note">映渡 ${buildVersion}　·　像素检索　·　无外部权重</div>
 <div class="diag">${[['处理耗时',Math.round(elapsed)+' ms'],['图片数',db.length],['参考照剔除',checks.references],['重复剔除',checks.duplicates],['建议阈值',suggested],['操作记录',historyLog.length]].map(([a,b])=>`<div><small>${a}</small><b>${b}</b></div>`).join('')}</div>
 <h3>本批校验码</h3><code>${fingerprint}</code>
 <p>只在本机按图片内容、点位、拍摄时间和框选范围校验，未读取文件名。程序剔除完全重复的图像，无法保证识别重拍、重编码或裁切副本。</p>
 <h3>人工操作</h3><p>${historyLog.length?historyLog.slice(-6).map(a=>a.seq+'　'+escapeHtml(a.key)+'　'+states[a.from]+' → '+states[a.to]).join('<br>'):'还没有人工选择。'}</p>
 <p>${lastError?'上次中断或错误 · '+escapeHtml(lastError):'检索完成，照片仅存于当前页内存。'}</p>`)
}
function outline(rows){return rows.map(r=>({key:r.key,camera:letter(r.cam),time:r.time+'+08:00',offset:r.offset??null}))}
function restoreAudit(data){
 if(data.version!==buildVersion||data.source!=='#07'||data.batch!==fingerprint)throw Error('档案与当前图片、选框或点位不一致，原结果未变。');
 const level=data.threshold;
 if(!Number.isInteger(level)||level<1||level>100||!Array.isArray(data.actions)||data.actions.length>25000||data.records?.length!==db.length)throw Error('记录结构错误，原结果未变。');
 const temp=db.map(f=>({...f,state:'wait'})),log=[];
 for(const r of data.actions){
   const f=temp.find(f=>f.key===r.key);
   if(!f||r.seq!==log.length+1||r.from!==f.state||!['keep','drop','wait'].includes(r.to)||r.from===r.to||typeof r.when!=='string'||!Number.isFinite(Date.parse(r.when)))throw Error('操作记录不连续，原结果未变。');
   f.state=r.to;log.push({seq:r.seq,key:r.key,from:r.from,to:r.to,when:r.when});
 }
 for(const f of temp){
   const a=data.records.find(x=>x.key===f.key);
   if(!a||a.contentId!==f.contentId||a.status!==f.state||a.score!==f.score||a.time!==f.time+'+08:00'||a.active!==timeline(temp,level).includes(f))throw Error('分数、状态或时间不符，原结果未变。')
 }
 if(JSON.stringify(outline(timeline(temp,level)))!==JSON.stringify(data.route))throw Error('轨迹不一致，拒绝应用。');
 db=temp;historyLog=log;limit=level;verified=false;filter='route';current='';$('#limit').value=limit;render();scrollFrame();
 dialog.close();toast('复核记录已恢复 · '+historyLog.length+' 次操作')
}
function restorePanel(){
 modal('恢复复核记录',`<p>先打开与记录相同的样例，或重新导入相同顺序的图片、时间、点位与参考选框。仅在图片和结果校验一致时，才会替换当前复核选择和阈值。</p>
 <p>档案不含照片。来源不明的文件请勿使用。校验用于避免串批，不提供防伪保证。</p>
 <label class="btn">选择完整记录 JSON<input type="file" id="restoreFile" accept="application/json,.json" hidden></label><div id="hintFile"></div>
 <div class="end"><button id="restoreNow" class="primary">校验并恢复</button></div>`,'compact');
 const fileInput=$('#restoreFile');
 fileInput.onchange=()=>{$('#hintFile').textContent=fileInput.files.length?'已选择档案，等待核对。':''};
 $('#restoreNow').onclick=async()=>{
  try{const file=fileInput.files[0];if(!file||file.size>4e6)throw Error('请选择 4 MB 以内的 JSON 记录。');
   const data=JSON.parse(await file.text());if($('#restoreFile')===fileInput)restoreAudit(data)
  }catch(e){if($('#restoreFile')===fileInput)fail(e instanceof SyntaxError?Error('文件无法解析，原结果未变。'):e)}
 }
}

