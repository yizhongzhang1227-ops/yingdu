// 映渡 2.1.0 • pixel-only engine; no frame keys, camera, timestamps or labels.
function buildEngine() {
  const n = 16, stride = n + 2;
  const clamp = x => Math.min(1,Math.max(0,x));
  // Summed-area tables for soft colour histogram, luma and local edge energy.
  function describe({width:w, height:h, data}) {
    const W = w+1, table = new Float32Array((h+1)*W*stride);
    const rows = new Float32Array(stride);
    for(let j=0;j<h;j++){
      rows.fill(0);
      for(let i=0;i<w;i++){
        const k=(j*w+i)*4,r=data[k],g=data[k+1],b=data[k+2];
        const hi=Math.max(r,g,b), lo=Math.min(r,g,b), diff=hi-lo;
        const lum=(r*.27+g*.58+b*.15)/255;
        const col=clamp((diff-7)/73)*clamp((diff/(hi+1)-.08)/.32);
        if(col>0){
          let h2=(hi===r ? (g-b)/diff : (hi===g ? 2+(b-r)/diff : 4+(r-g)/diff))*2;
          if(h2<0) h2+=12;
          let c=Math.floor(h2)%12, f=h2-Math.floor(h2);
          rows[c]+=col*(1-f); rows[(c+1)%12]+=col*f;
        }
        const grey=clamp((lum-.09)*1.27)*3, g1=Math.floor(grey);
        rows[g1+12]+=(1-col)*(1-grey+g1);
        rows[Math.min(15,g1+13)]+=(1-col)*(grey-g1);
        const gi=data[k+1];
        rows[16]+=lum;
        rows[17]+=clamp(((i?Math.abs(gi-data[k-3]):0)+(j?Math.abs(gi-data[k+1-4*w]):0))/78);
        let p=((j+1)*W+i+1)*stride;
        for(let c=0;c<stride;c++)table[p+c]=table[p-W*stride+c]+rows[c];
      }
    }
    function rect(x,y,a,b,out,offset=0){
      let k=(y*W+x)*stride, l=k+a*stride, m=k+b*W*stride, t=m+a*stride, scale=1/(a*b);
      for(let c=0;c<stride;c++) out[offset+c]=(table[t+c]+table[k+c]-table[l+c]-table[m+c])*scale;
    }
    return {w,h,rect};
  }
  function grid(s,x,y,w,h,out) {
    for(let j=0;j<4;j++) for(let i=0;i<3;i++){
      const l=Math.round(w*i/3), t=Math.round(h*j/4);
      s.rect(x+l,y+t,Math.round(w*(i+1)/3)-l,Math.round(h*(j+1)/4)-t,out,(3*j+i)*stride);
    }
    return out;
  }
  // For a small user-selected region, compare appearance at comparable projected
  // scales before allowing large areas of background to claim a match.
  function patch(p){
    if(!p.frac || Math.max(...p.frac)>.18 || Math.min(...p.frac)<.028)return null;
    const {width:w,height:h,data}=p, samples=[];
    for(let j=0;j<8;j++)for(let i=0;i<8;i++){
      const u=(i-3.5)/8,v=(j-3.5)/8;
      if(u*u+v*v>.25)continue;
      let r=0,g=0,b=0,n=0;
      for(let y=Math.floor(j*h/8);y<Math.floor((j+1)*h/8);y++)for(let x=Math.floor(i*w/8);x<Math.floor((i+1)*w/8);x++){
        const k=(y*w+x)*4;r+=data[k];g+=data[k+1];b+=data[k+2];n++
      }
      r/=n;g/=n;b/=n;
      samples.push([u,v,Math.round((r+2*g+b)*.25),Math.round(r-g),Math.round(b-g)]);
    }
    return {samples,frac:p.frac,aspect:w/h}
  }
  function locate(q,img){
    const {width:w,height:h,data}=img, {samples,frac}=q, n=samples.length;
    const luminance=new Int16Array(w*h),u=new Int16Array(w*h),v=new Int16Array(w*h);
    for(let i=0;i<w*h;i++){
      const j=4*i;
      luminance[i]=(data[j]+2*data[j+1]+data[j+2])>>2;
      u[i]=data[j]-data[j+1];v[i]=data[j+2]-data[j+1]
    }
    const L=Int16Array.from(samples,a=>a[2]),U=Int16Array.from(samples,a=>a[3]),V=Int16Array.from(samples,a=>a[4]);
    const distL=new Float32Array(256),distUV=new Float32Array(1030);
    for(let i=0;i<1030;i++){
      if(i<256)distL[i]=Math.min(1,i*i/1450)*11;
      distUV[i]=Math.min(1,i*i/620)*29;
    }
    const edge=[];
    for(let i=0;i<n;i++)for(let j=0;j<n;j++){
      const dx=Math.abs(samples[i][0]-samples[j][0]),dy=Math.abs(samples[i][1]-samples[j][1]);
      if(Math.max(dx,dy)<=.125 && L[i]-L[j]>54)edge.push([i,j]);
    }
    const hot=Int16Array.from(edge,x=>x[0]),cold=Int16Array.from(edge,x=>x[1]);
    const wt=Float32Array.from(L,(l,i)=>l<43?.23:(l>90&&Math.abs(U[i])+Math.abs(V[i])<24?1.65:1));
    let best={dist:Infinity}, top=[];
    function sweep(scale,degree,step=2,center=null){
      const angle=degree*Math.PI/180,c=Math.cos(angle),s=Math.sin(angle);
      const area=w*h*frac[0]*frac[1],dx=Math.sqrt(area*q.aspect)*scale,dy=Math.sqrt(area/q.aspect)*scale, offsets=new Int32Array(n);
      let left=0,right=0,up=0,down=0;
      for(let i=0;i<n;i++){
        const [a,b]=samples[i], x=Math.round(a*dx*c-b*dy*s),y=Math.round(b*dy*c+a*dx*s);
        offsets[i]=y*w+x;left=Math.min(left,x);right=Math.max(right,x);up=Math.min(up,y);down=Math.max(down,y)
      }
      let x0=-left,y0=-up,x1=w-right,y1=h-down;
      if(center){x0=Math.max(x0,center.x-2);x1=Math.min(x1,center.x+3);y0=Math.max(y0,center.y-2);y1=Math.min(y1,center.y+3)}
      let candidate={dist:Infinity};
      for(let y=y0;y<y1;y+=step)for(let x=x0;x<x1;x+=step){
        const base=y*w+x;
        let d=0;
        for(let i=0;i<n;i++){
          const k=base+offsets[i];
          d+=wt[i]*(distL[Math.abs(L[i]-luminance[k])]+distUV[Math.abs(U[i]-u[k])+Math.abs(V[i]-v[k])]);
          if(d>candidate.dist)break;
        }
        if(d<candidate.dist&&hot.length>3){
          let loss=0;for(let a=0;a<hot.length;a++){
            const diff=Math.abs(luminance[base+offsets[hot[a]]]-luminance[base+offsets[cold[a]]]);
            loss+=Math.max(0,1-diff/65);
          }
          d+=n*3*loss/hot.length;
        }
        if(d<candidate.dist){
          let mutual=0,expected=0;
          for(let i=0;i<n;i++){
            const k=base+offsets[i],energy=U[i]*U[i]+V[i]*V[i];
            if(energy<180)continue;
            mutual+=Math.min(energy,Math.max(0,U[i]*u[k]+V[i]*v[k]));
            expected+=energy;
          }
          d+=expected?25*n*Math.max(0,.88-mutual/expected):0
        }
        if(d<candidate.dist)candidate={dist:d,x,y,dx,dy,degree,scale}
      }
      if(!center)top.push(candidate);
      if(candidate.dist<best.dist)best=candidate;
    }
    for(let sc of [.77,1,1.25])for(let angle=-90;angle<=90;angle+=15)sweep(sc,angle);
    for(const item of top.sort((a,b)=>a.dist-b.dist).slice(0,7)){
      for(const sc of [.91,1,1.09])for(const da of [-7,0,7])sweep(item.scale*sc,item.degree+da,1,item)
    }
    if(!isFinite(best.dist))return null;
    const {x,y,dx,dy,degree}=best;
    const a=Math.abs(Math.cos(degree*Math.PI/180)),b=Math.abs(Math.sin(degree*Math.PI/180));
    const bw=Math.hypot(dx*a,dy*b)*1.09,bh=Math.hypot(dx*b,dy*a)*1.09;
    const l=Math.max(0,x-bw/2),t=Math.max(0,y-bh/2);
    const alternatives=top.filter(o=>Math.hypot((x-o.x)/dx,(y-o.y)/dy)>.9).map(o=>o.dist/n);
    
    const delta=Math.min(50,...alternatives)-(best.dist/n);
    return {delta:+delta.toFixed(2),error:+(best.dist/n).toFixed(2),degree,box:[l/w,t/h,(Math.min(w,x+bw/2)-l)/w,(Math.min(h,y+bh/2)-t)/h]};
  }
  function template(p) {
    const s=describe(p), all = new Float32Array(stride);
    s.rect(0,0,s.w,s.h,all);
    const vivid=all.slice(0,12).reduce((a,b)=>a+b,0);
    // Retain distinct peaks: global similarity can hide the loss of a small, salient colour.
    const peaks=[];
    for(let k=0;k<12;k++)if(all[k]>.050&&all[k]>=all[(k+11)%12]&&all[k]>all[(k+1)%12])peaks.push(k);
    const layout=grid(s,0,0,s.w,s.h,new Float32Array(12*stride));
    const localized=peaks.some(k=>Array.from({length:12},(_,i)=>layout[i*stride+k]).some(a=>a>.3));
    return {patch:patch(p),localized,vivid,peaks,aspect:s.w/s.h, limit:vivid<.25?78:68, all, cells:layout};
  }
  function rescore(q,img){
    const loc=locate(q.patch,img);
    if(!loc)return null;
    const {width:w,height:h,data}=img;
    const [l,t,a,b]=loc.box.map((f,i)=>Math.round(f*(i%2?h:w)));
    let xx=0,xy=0,energy=0,ring=0,count=0;
    for(let y=Math.max(1,t-3);y<Math.min(h-1,t+b+3);y++)for(let x=Math.max(1,l-3);x<Math.min(w-1,l+a+3);x++){
      const k=(y*w+x)*4+1,dx=data[k+4]-data[k-4],dy=data[k+4*w]-data[k-4*w],g=dx*dx+dy*dy;
      if(x<l||x>=l+a||y<t||y>=t+b){ring+=Math.min(90,Math.sqrt(g));count++}
      else{xx+=dx*dx-dy*dy;xy+=2*dx*dy;energy+=g}
    }
    const coherence=Math.hypot(xx,xy)/Math.max(1,energy), clutter=ring/Math.max(count,1);
    const texture=Math.max(0,clutter-43)*.9+Math.max(0,.32-coherence)*22;
    const ambiguous=Math.max(0,1.5-loc.delta);
    // When the image has many edges, low-colour templates produce many
    // accidental matches. Apply a bounded uncertainty penalty.
    let busy=0;
    for(let y=0;y<h-1;y++)for(let x=0;x<w-1;x++){
      const k=(y*w+x)*4+1;
      if(Math.abs(data[k]-data[k+4])+Math.abs(data[k]-data[k+4*w])>30)busy++;
    }
    const density=busy/((w-1)*(h-1)),uncertainty=9*clamp((density-.25)/.15);
    const err=q.vivid<.25?1.34*loc.error+texture+ambiguous+uncertainty:1.18*loc.error;
    const score=Math.round(clamp(1-err/100)*100);
    const parts=[100-loc.error,coherence*100,100-clutter,100*clamp(loc.delta/10)].map(v=>Math.round(Math.min(100,Math.max(v,0))));
    return {box:loc.box,score,parts,extra:{method:'patch',edgeFraction:+density.toFixed(4),angle:loc.degree,error:loc.error,margin:loc.delta,coherence:+coherence.toFixed(3),clutter:+clutter.toFixed(2)}}
  }
  function compare(q,img){
    if(q.patch){const result=rescore(q,img);if(result)return result}
    const s=describe(img), {all,cells,aspect}=q;
    const surround = new Float32Array(stride), scratch = new Float32Array(stride), reg = new Float32Array(stride*12);
    let best = {raw:-1,box:[],parts:[]};
    function score(x,y,w,h){
      s.rect(x,y,w,h,scratch);
      let color=0;
      for(let c=0;c<n;c++)color+=Math.min(all[c],scratch[c]);
      // Local histogram intersection is bounded above by global, up to rounding.
      if(.8*color+.36 < best.raw) return;
      const x1=Math.max(0,x-Math.ceil(w*.20)), y1=Math.max(0,y-Math.ceil(h*.20));
      const W=Math.min(x+Math.ceil(w*1.2),s.w)-x1,H=Math.min(y+Math.ceil(h*1.2),s.h)-y1;
      s.rect(x1,y1,W,H,surround);
      let overlap=0;
      for(let c=0;c<n;c++) {
        let f=(surround[c]*W*H-scratch[c]*w*h)/Math.max(1,W*H-w*h);
        overlap+=Math.min(all[c],Math.max(0,f));
      }
      let side=0;
      if(all[16]<.25 && q.vivid<.25){
        const l=Math.max(0,x-Math.ceil(.28*w)),r=Math.min(s.w,x+w+Math.ceil(.28*w));
        for(const [start,len] of [[l,x-l],[x+w,r-x-w]]){
          if(len<2)continue;
          s.rect(start,y+Math.floor(.3*h),len,Math.ceil(.55*h),surround);
          side+=.078*clamp((all[16]+.045-surround[16])/.10);
        }
      }
      const penalty=side+.19*Math.max(0,overlap-.28)+.07*clamp(1-w*h/(s.w*s.h*.065));
      grid(s,x,y,w,h,reg);
      
      for(let flip=0;flip<2;flip++){
        let a=0,b=0,d=0;
        for(let j=0;j<12;j++){
          let v=j*stride, z=(flip?j+2-2*(j%3):j)*stride;
          for(let c=0;c<n;c++)a+=Math.min(cells[v+c],reg[z+c]);
          b+=Math.abs(cells[v+16]-reg[z+16]);
          d+=Math.abs(cells[v+17]-reg[z+17]);
        }
        let accent=1;
        for(const k of q.peaks){
          let common=0,total=0;
          for(let j=0;j<12;j++){
            const v=j*stride+k,z=(flip?j+2-2*(j%3):j)*stride+k;
            common+=Math.min(cells[v],reg[z]);total+=cells[v];
          }
          accent=Math.min(accent,common/Math.max(.001,total));
        }
        const cost=q.peaks.length>1?.34*clamp((.53-accent)/.38):0;
        const bonus=q.localized&&q.vivid<.25?.14*clamp((accent-.36)/.43):0;
        const raw=bonus-cost+.43*color+.37*(a/12)+.15*clamp(1-b/5)+.05*clamp(1-d/5)-penalty;
        if(raw>best.raw)best={raw,x,y,w,h,extra:{coverage:q.peaks.length?Math.round(accent*100):null,adjust:Math.round((bonus-cost)*100)},box:[x/s.w,y/s.h,w/s.w,h/s.h],parts:[color,a/12,clamp(1-b/5),clamp(1-d/5)].map(v=>Math.round(clamp(v)*100))};
      }
    }
    for(const ratio of [1,.79,1.24]){
      let r=aspect*ratio, maxH=Math.min(s.h,s.w/r);
      for(let hh=maxH;hh>=Math.max(8,maxH*.112);hh/=1.235){
        const w=Math.round(hh*r), h=Math.round(hh);
        if(w<7 || h<8 || w>s.w || h>s.h)continue;
        const nx=Math.ceil((s.w-w)/Math.max(2,w*.162)),ny=Math.ceil((s.h-h)/Math.max(2,h*.162));
        for(let j=0;j<=ny;j++) for(let i=0;i<=nx;i++){
          score(Math.round(i*(s.w-w)/(nx||1)),Math.round(j*(s.h-h)/(ny||1)),w,h);
        }
      }
    }
    if(!best.box.length)throw Error('图片或目标选区过窄，请重选。');
    for(const shift of [.08,.036]){
      const {x,y,w,h}=best;
      for(let di=-1;di<=1;di++)for(let dj=-1;dj<=1;dj++)
        for(const ratio of [1,1+shift,1-shift]){
          let a=Math.round(w*ratio), b=Math.round(h*ratio), l=Math.round(x+di*w*shift), t=Math.round(y+dj*h*shift);
          if(l>=0 && t>=0 && a>=7 && b>=8 && l+a<=s.w && t+b<=s.h)score(l,t,a,b);
        }
    }
    const [x,y,w,h]=best.box, left=Math.max(0,x-.13*w),top=Math.max(0,y-.13*h);
    best.box=[left,top,Math.min(1,x+1.13*w)-left,Math.min(1,y+1.13*h)-top];
    return {score:Math.round(clamp(best.raw)*100),box:best.box,parts:best.parts,extra:best.extra};
  }
  return {template,compare};
}
if(typeof module!=='undefined')module.exports=buildEngine;
