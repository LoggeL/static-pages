const svg=(vb,b)=>'<svg viewBox="'+vb+'" xmlns="http://www.w3.org/2000/svg" fill="none" aria-hidden="true" stroke-linecap="round" stroke-linejoin="round">'+b+'</svg>';

export const loops=()=>{
 const common='<circle cx="160" cy="111" r="95" stroke="currentColor" stroke-opacity=".15" stroke-width="1.5"/>';
 const focus=common+[0,120,240].map(angle=>'<g transform="rotate('+angle+' 160 110)"><circle cx="160" cy="35" r="17" fill="var(--a)"/><path d="M127 72 Q160 45 193 72" stroke="var(--a)" stroke-width="7"/><path d="M160 75v20" stroke="currentColor" stroke-width="2.5"/></g>').join('')+'<circle cx="160" cy="110" r="16" stroke="currentColor" stroke-width="3"/><circle cx="160" cy="110" r="7" fill="currentColor"/>';
 const turns=common+'<path d="M95 115a67 67 0 0 1 124-40l-1-24M219 75l-25-3M225 105a67 67 0 0 1-124 40l1 24M101 145l25 3" stroke="var(--a)" stroke-width="7"/><path d="M147 78h26m-21 1v25l-21 30q-5 8 4 8h50q9 0 4-8l-21-30V79" stroke="currentColor" stroke-width="4"/><path d="M147 119q8-6 14-1t13 0l11 18h-50Z" fill="var(--a)"/><circle cx="161" cy="106" r="3" fill="var(--a)"/>';
 return [svg('0 0 320 220',focus),svg('0 0 320 220',turns)]
};
export function phasePath(){
 const list=['Verstehen','Beobachten','Sichtweise<br> definieren','Ideen<br> finden','Prototypen<br> entwickeln','Testen'];
 let line='<path d="M140 183H1540" stroke="currentColor" stroke-width="3" opacity=".3"/>';
 const chips=list.map((t,i)=>{
  const x=140+280*i;
  const act=i===1||i===5;
  line+='<circle cx="'+x+'" cy="183" r="24" fill="'+(act?'var(--a)':'var(--paper)')+'" stroke="'+(act?'var(--a)':'currentColor')+'" stroke-width="4"/>';
  if(act)line+='<circle cx="'+x+'" cy="183" r="7" fill="var(--paper)"/>';
  if(i<5)line+='<path d="M'+(x+140)+' 173l12 10-12 10" stroke="currentColor" stroke-width="3"/>';
  return '<li><span>0'+(i+1)+'</span>'+t+'</li>';
 }).join('');
 line+='<path d="M1540 212v29q0 117-117 117H536q-116 0-116-116v-10m-15 16 15-24 15 24" stroke="var(--a)" stroke-width="6"/>';
 return '<div class="phases">'+svg('0 0 1680 375',line)+'<ol>'+chips+'</ol><div class="backloop">Zurück zur Beobachtung</div></div>';
}
export function hall(after){
 const shade=after?'#fecf70':'#f7ac69';
 const room='<path d="M15 49L421 6l333 49v288l-389 39L15 332Z" stroke="#998260" stroke-width="2" fill="#242534"/><g stroke="#d7ddfe" opacity=".09">'+Array.from({length:9},(_,i)=>'<path d="M'+(54+80*i)+' 52v280"/>').join('')+'<path d="M30 98H740M30 182H740M30 266H740"/></g>';
 const column=(x,y,j)=>'<g transform="translate('+x+' '+y+')"><ellipse rx="58" ry="43" fill="'+(after||!j?shade:'#8994bc')+'" opacity=".12"/><path d="M-39-21L3-34 40-17 42 21 0 36-39 17Z" fill="#0b0f1f" opacity=".46" transform="translate(6 10)"/><path d="M-37-19H37V22H-37Z" stroke="#ffdfa1" stroke-width="2" fill="#765e40"/><path d="M-37-27H37V12H-37Z" fill="#ead3a2"/><ellipse cx="0" cy="-2" rx="26" ry="9" fill="#bba072"/><path d="M-12 -6C-13-15-23-20-17-31Q-15-36-8-36L-11-48H11L8-36Q15-36 17-31C23-20 13-15 12-6Q0-3-12-6" fill="#9e542d" stroke="#63371b" stroke-width="1.5"/><circle cy="-24" r="7" fill="#ffd868"/></g>';
 const positions=[[185,89],[384,89],[583,89]];
 let lines='',people='';
 const dest=after?positions:[positions[1],positions[1],positions[1]];
 dest.forEach(([x,y],j)=>{
   const sx=150+230*j;
   lines+='<path d="M'+sx+' 348 Q'+sx+' 263 '+(x+(after?0:(j-1)*77))+' 185" stroke="'+shade+'" stroke-width="3" stroke-dasharray="6 10" opacity=".63"/>';
   for(let p=0;p<4;p++){
     const px=x+(after?(p-1.5)*37:(j-1)*67+(p%2-.5)*35);
     const py=after?y+89+Math.abs(p-1.5)*19:y+92+Math.floor(p/2)*45+(j===1?8:0);
     if(after||p<2)lines+='<path d="M'+px+' '+py+'L'+(x-18)+' '+(y+18)+'h36z" fill="'+shade+'" opacity=".17"/>';
     people+='<g transform="translate('+px+' '+py+')"><ellipse cx="3" cy="10" rx="16" ry="16" fill="#060911" opacity=".6"/><rect x="-15" y="-8" width="30" height="27" rx="11" fill="'+['#e49250','#7f9abd','#c7aa72'][j]+'"/><circle cy="-4" r="10.8" fill="#fff3d4" stroke="#2b2526" stroke-width="1.5"/></g>';
   }
 });
 return svg('0 -5 770 400',room+lines+positions.map(([x,y],i)=>column(x,y,i-1)).join('')+people)
}
export function tag(after){
 const id=after?'b':'a';
 return svg('0 0 770 400','<defs><linearGradient id="g'+id+'" x2=".8" y2="1"><stop stop-color="#303537"/><stop offset=".58" stop-color="#4f5257"/><stop offset="1" stop-color="#222427"/></linearGradient><pattern id="grid'+id+'" width="7" height="7" patternUnits="userSpaceOnUse"><path d="M0 1l4 4M3 0l5 4" stroke="#fff" stroke-width=".75" opacity=".16"/></pattern></defs><rect x="4" y="12" width="762" height="376" fill="#e1dfd7"/><g transform="translate(62 44) rotate(-5 178 140)"><rect x="13" y="13" width="330" height="292" rx="6" fill="#534d47" opacity=".24"/><rect width="330" height="292" rx="6" fill="url(#g'+id+')"/><rect width="330" height="292" rx="6" fill="url(#grid'+id+')"/>'+(after?'<rect x="19" y="222" width="197" height="51" fill="#fffaf0"/><text x="34" y="260" font-size="39" font-family="Body" font-weight="680" fill="#272a2e">8 083 00</text>':'')+'</g><g transform="translate(466 147)rotate(6 127 62)"><path d="M9 10h263v130H9l-39-65z" fill="#6a5851" opacity=".24"/><path d="M0 0h263v130H0l-37-65Z" fill="#ed542b"/><circle cx="1" cy="65" r="10" fill="#e1dfd7"/><text x="27" y="43" font-size="26" font-family="Body" fill="#fff">7016 Glatt</text><text x="25" y="100" font-size="48" font-family="Body" fill="#fff" font-weight="760">8 083 00</text></g>');
}
export function icon(i){
 const p=[
 '<path d="M5 38V12a6 6 0 0 1 6-6h36a6 6 0 0 1 6 6v18a6 6 0 0 1-6 6H21L8 46V36M60 24h8v36l-11-9H37v-7"/><circle cx="19" cy="21" r="1"/><circle cx="29" cy="21" r="1"/><circle cx="39" cy="21" r="1"/>',
 '<path d="M9 29C15 5 46 2 58 22l3 6m-15-3 15 3 3-16M64 42C58 66 27 69 15 49l-3-6m15 3-15-3-3 16"/>',
 '<circle cx="34" cy="38" r="27"/><circle cx="34" cy="38" r="15"/><path d="M34 38 59 13m0 0 2-9m-2 9 10 1"/>'
 ][i];
 return svg('0 0 76 74','<g stroke="currentColor" stroke-width="4">'+p+'</g>');
}
