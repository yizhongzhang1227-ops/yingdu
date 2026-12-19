// Original, deterministic drawing fixtures. Only rasterized pixels enter the matcher.
function drawingSheet(kind) {
 const refs=kind==='probes', canvas=document.createElement('canvas');
 canvas.width=1536;canvas.height=1024;
 const g=canvas.getContext('2d');
 function rect(x,y,w,h,r,color){g.beginPath();g.roundRect(x,y,w,h,r);g.fillStyle=color;g.fill()}
 function line(x,y,x1,y1,w,c){g.beginPath();g.moveTo(x,y);g.lineTo(x1,y1);g.strokeStyle=c;g.lineWidth=w;g.stroke()}
 const objects={
  belt: ['target','target','bag','plain','target','blue','plain','target','plain','target','blue','grey','target','plain','target','bag'],
  sun: ['yellow','blue','navy','yellow','grey','yellow','blue','grey','navy','yellow','yellow','grey','grey','blue','yellow','bag'],
  rain: ['grey','tool','blue','grey','tool','blue','bag','tool','tool','grey','blue','tool','grey','blue','tool','blue']
 };
 for(let j=0;j<(refs?4:16);j++){
  const scene=Math.floor(j/4),sample=refs?['yellow','tool','navy','bag'][j]:objects[kind][j];
  const reference=refs||kind==='belt'&&j===0;
  g.save();g.translate((j%(refs?2:4))*(refs?768:384),Math.floor(j/(refs?2:4))*(refs?512:256));if(refs)g.scale(2,2);
  g.beginPath();g.rect(0,0,384,256);g.clip();
  const colors=['#d3c3ae','#c0d2c8','#b7d7e1','#c6ced5'];
  rect(0,0,384,256,0,reference?'#e9ece9':colors[scene]);
  if(!reference){
    for(let m=-1;m<6;m++){
      const X=m*82+7-(j*13%45);
      rect(X,23,66,117,scene===0?32:5,['#ab8060','#43766b','#78aab4','#8d9ca5'][scene]);
      rect(X+7,33,52,105,scene===0?25:3,'#e2e7e2');
      line(X+33,43,X+33,138,3,'#aab9b6');line(X+6,88,X+60,88,3,'#aab9b6');
    }
    rect(0,135,384,121,0,['#bea587','#c9c1b1','#a8b2a9','#a9a8a3'][scene]);
    for(let y=141;y<260;y+=26)line(0,y,384,y,2,'#ffffff44');
    for(let x=-200;x<700;x+=103)line(199+(x-199)*.32,135,x,256,1,'#59655c33');
    rect(0,134,384,6,1,'#4c5f59');rect(19,58,43,28,4,'#244a44');
    g.fillStyle='white';g.font='bold 15px sans-serif';g.fillText('ABCD'[scene],34,78);
    const tx=j%2?60:314;rect(tx-13,148,26,36,3,'#966e54');rect(tx-3,82,6,68,2,'#786953');rect(tx-24,63,48,75,23,'#6f9674');
  }
  g.translate(reference?192:104+(j*67%180),reference?132:146+j*11%26);
  const sc=reference?1:.60+(j%4)*.057;
  g.scale(sc*(reference?1:.95+j%3*.05),sc);g.rotate(reference?0:((j%5)-2)*.038);
  g.fillStyle='#0e252636';g.beginPath();g.ellipse(5,90,95,10,0,0,Math.PI*2);g.fill();
  if(sample==='tool'){
    rect(-43,-63,86,52,10,'#20272b');rect(-33,-54,66,34,5,'#808887');rect(-135,-36,270,119,8,'#bf2b1b');rect(-136,-40,272,36,6,'#20272b');
    for(const x of [-84,70])rect(x,-22,14,31,3,'#c9c7c4');
  }else if(['yellow','navy','bag'].includes(sample)){
    let c=sample==='yellow'?'#ffbe19':sample==='navy'?'#23304a':'#673a80';
    rect(-24,-109,48,36,9,'#232932');rect(-82,-93,164,191,42,c);rect(-71,0,142,81,21,'#18202a');line(-62,17,60,17,2,'#838b8b');rect(41,14,7,17,2,'#c3bbb1')
  }else{
    const c={blue:'#294783',grey:'#485d64'}[sample]||'#773893';
    rect(-32,-112,64,35,10,'#292735');rect(-24,-105,48,22,5,'#c7cbc9');
    for(const x of [-56,41])rect(x,81,16,23,7,'#20252a');
    rect(-71,-94,142,186,15,'#282036');rect(-68,-91,136,179,13,c);
    for(let x=-53;x<=56;x+=21){rect(x,-80,8,155,4,'#ffffff18');rect(x+7,-79,2,154,1,'#23003435')}
    if(sample==='target'){rect(-71,-12,142,24,3,'#f5ee20');rect(-12,-14,24,28,4,'#262739')}
  }
  g.restore()
 }
 return canvas.toDataURL('image/png')
}
const sheets=Object.fromEntries(['belt','rain','probes','sun'].map(key=>[key,drawingSheet(key)]));
