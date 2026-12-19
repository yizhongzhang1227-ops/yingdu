// Shared time-order and decision logic. A review never reclassifies another frame.
function timeline(items,threshold,verifiedOnly=false) {
  return items.filter(r=>r.state==='keep'||(!verifiedOnly&&r.state==='wait'&&r.score>=threshold))
    .sort((a,b)=>a.time.localeCompare(b.time)||a.key.localeCompare(b.key));
}
function simpleMap(points,seq,active,editor=false){
  const out=[], add=s=>out.push(s);
  add(`<svg preserveAspectRatio="none" viewBox="0 0 660 386" xmlns="http://www.w3.org/2000/svg" role="group" aria-label="虚构街区平面示意图">
  <defs>
    <pattern id="water" height="25" width="55" patternUnits="userSpaceOnUse"><rect width="55" height="25" fill="#b7dedf"/><path d="M7 9h20m4 10h16" stroke="#bee9e8" stroke-width="1.5"/></pattern>
    <pattern id="park" width="8" height="8" patternUnits="userSpaceOnUse"><rect width="8" height="8" fill="#c9ddbf"/><circle cx="4" cy="4" r="1" fill="#b5cfad"/></pattern>
    <marker id="turn" markerWidth="5" markerHeight="5" viewBox="0 0 10 10" refX="5" refY="5" orient="auto"><path d="M0 0L10 5L0 10L3 5Z" fill="#0b6256"/></marker>
  </defs><rect width="660" height="386" fill="#e5e8e2"/>
  <g transform="rotate(-14 330 193)">
   <path d="M-80 51H172V201H-80Z M394 220H470V338H394Z" fill="url(#park)"/>
   <path d="M-55 40H750 M-55 206H750 M-55 346H750 M186 -80V490 M374 -90V480 M477 -90V490" stroke="#cdd6ce" stroke-width="21"/>
   <path d="M-55 40H750 M-55 206H750 M-55 346H750 M186 -80V490 M374 -90V480 M477 -90V490" stroke="#fafbf9" stroke-width="18"/>
   <path d="M-70 119H750 M-55 275H650 M4 -90V490 M289 -93V490 M90 199V390" stroke="#fafbf9" stroke-width="8"/>
   <path d="M-50 40H630M-55 206H740 M374 -90V480M186 -80V490" stroke="#d9dfd8" stroke-dasharray="7 6" stroke-width="1.5"/>`);
  // Hand-laid blocks, split courtyards, park paths. A purely fictional site model.
  for(const [x,w] of [[-42,38],[14,66],[102,65],[206,69],[302,54],[390,66],[495,52],[559,73]]){
    for(const [y,h] of [[-46,70],[58,46],[135,53],[222,40],[288,42],[365,59]]){
      if((x<180&&y>40&&y<200)||(x===390&&y>212&&y<350))continue;
      let dx=(x+y)%7,dy=(x+y+12)%5;
      let poly=`M${x+dx} ${y+dy}h${w-dx}v${h*.43}h-${w*.4}v${h*.57-dy}h-${w*.6-dx}Z`;
      add(`<path d="${poly}" transform="translate(3 4)" fill="#cdd5cf"/><path d="${poly}" fill="#f4f5ef" stroke="#d5dcd5" stroke-width="1.1"/><rect x="${x+w*.69}" y="${y+h*.59}" width="${w*.29}" height="${h*.38}" fill="#f4f5ef" stroke="#d0d7d0"/>`)
    }
  }
  add(`<path d="M20 77L90 119L164 180M400 227L449 312M400 330L434 280" fill="none" stroke="#faf9ec" stroke-width="5"/>
   <path d="M67 77Q117 50 138 81Q153 103 128 105H62Q39 95 67 77Z" fill="#acd5d3"/>
   <g font-size="11" fill="#6c827a" letter-spacing="4" text-anchor="middle">
   <text x="277" y="210">清 远 街</text><text x="71" y="163">梧桐园</text><text x="282" y="44">同 安 路</text>
   <text x="478" y="231" transform="rotate(90 478 231)">车站路</text></g>`);
  for(let i=0;i<49;i++){
    let x=i<23?12+(i*41%149):i<36?398+(i*11%56):-14+(i-36)*40,
        y=i<23?53+(i*29%144):i<36?221+(i*37%108):356;
    if(y>68&&y<123&&x<163)continue;
    const r=i%4+4;
    add(`<circle cx="${x+2}" cy="${y+3}" r="${r}" fill="#88ae87" opacity=".5"/><circle cx="${x}" cy="${y}" r="${r}" fill="${i%2?'#9fc092':'#afcda4'}"/>`)
  }
  add(`</g><path d="M477 -20Q503 90 553 173T605 408H690V-20Z" fill="url(#water)" stroke="#fafbf5" stroke-width="9"/>
  <path d="M467 -20Q493 90 543 173T595 408" stroke="#9fbeaa" stroke-width="3" fill="none"/>
  <text x="606" y="84" transform="rotate(62 606 84)" font-size="14" fill="#5d969a" letter-spacing="9">沿 江</text>
  <g transform="translate(34 46)"><text y="-17" text-anchor="middle" font-size="11" font-weight="700" fill="#264943">N</text><path d="M0 -12L-7 10L0 5Z" fill="#223e39"/><path d="M0 -12L7 10L0 5Z" fill="white" stroke="#223e39"/></g>`)
  const stops=seq.filter((f,i)=>!i||seq[i-1].cam!==f.cam);
  for(let i=1;i<stops.length;i++){
    let p=points[stops[i-1].cam],q=points[stops[i].cam];
    const opposite=stops.some((s,j)=>j>0 && stops[j-1].cam===stops[i].cam && s.cam===stops[i-1].cam);
    const length=Math.hypot(q.x-p.x,q.y-p.y)||1;
    const dx=opposite?(p.y-q.y)*16/length:0,dy=opposite?(q.x-p.x)*16/length:0;
    let mid=`${Math.round((p.x+q.x)/2+dx)} ${Math.round((p.y+q.y)/2+dy)}`, d=`M${p.x} ${p.y}L${mid}L${q.x} ${q.y}`;
    add(`<path d="${d}" fill="none" stroke="#fff" stroke-width="7" opacity=".89"/><path d="${d}" stroke="#0b6256" fill="none" stroke-width="3.5" stroke-dasharray="8 4" marker-mid="url(#turn)"/>`)
  }
  for(let i=0;i<points.length;i++){
    let {x,y,name}=points[i], n=seq.filter(f=>f.cam===i).length, on=i===active;
    let c=on?'#e3562c':n||editor?'#0b645a':'#81928e', tag='ABCD'[i];
    let safe=escapeHtml(name.slice(0,7)), w=Math.max(73,Math.min(7,name.length)*13+43);
    let tx=Math.min(655-w-x,Math.max(5-x,-w/2)), top=y<66?25:-52;
    add(`<g class="pin" tabindex="0" role="button" data-pin="${i}" aria-label="${tag} ${safe}，${n} 张" transform="translate(${x} ${y})">
      ${on?'<circle r="30" fill="#eb6c3b" opacity=".18"/><circle r="24" fill="#eb6c3b" opacity=".2"/>':''}
      <circle r="17" cy="2" fill="#263e39" opacity=".18"/><circle r="16" stroke="white" stroke-width="3" fill="${c}"/>
      <text y="5.1" text-anchor="middle" font-size="15" font-weight="750" fill="white">${tag}</text>
      <g transform="translate(${tx} ${top})"><rect width="${w}" height="25" y="2" rx="6" fill="#38514a" opacity=".15"/><rect width="${w}" height="25" rx="6" fill="white"/>
      <text x="9" y="16.6" fill="#203c37" font-size="12.5" font-weight="600">${safe}</text><text x="${w-15}" y="16.6" font-size="12" font-weight="700" fill="${c}" text-anchor="middle">${editor?tag:n}</text></g>
      </g>`)
  }
  add('</svg>');
  return out.join('');
}
if(typeof module!=='undefined')module.exports={timeline};

