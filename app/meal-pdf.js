'use strict';

async function mealPDF(t,logo,printPages=null){
 const {PDFDocument,StandardFonts,rgb}=PDFLib, doc=await PDFDocument.create();
 const [body,bold,title]=await Promise.all(['Helvetica','HelveticaBold','TimesRomanBold'].map(k=>doc.embedFont(StandardFonts[k])));
 const image=await doc.embedPng(logo);
 doc.setTitle(String(t.name)+' - Meal plan');
 const color=hex=>rgb(...hex.match(/../g).map(c=>parseInt(c,16)/255));
 const pine=color('22432F'),ink=color('23332C'),muted=color('54675D'),edge=color('D7DFD4');
 const clean=v=>Array.from(String(v??'').replace(/\s+/g,' ').trim()).map(c=>{try{body.encodeText(c);return c}catch{return '?'}}).join('');
 const wrap=(str,max,f=body,size=11)=>{
   let lines=[],line='';
   for(const word of clean(str).split(' ')){
    if(line && f.widthOfTextAtSize(line+' '+word,size)>max){lines.push(line);line=''}
    if(line)line+=' ';
    for(const letter of word){if(f.widthOfTextAtSize(line+letter,size)>max){lines.push(line);line=''}line+=letter}
   }
   return [...lines,line];
 };
 let p,y;
 // Keep the print view on the same A4 coordinates as the downloaded file.
 const sheets=new Map();
 const css=c=>'rgb('+[c.red,c.green,c.blue].map(n=>Math.round(n*255)).join(',')+')';
 function element(tag,attrs){
   if(!printPages)return;
   const node=document.createElementNS('http://www.w3.org/2000/svg',tag);
   for(const [key,value] of Object.entries(attrs))node.setAttribute(key,value);
   sheets.get(p).append(node);
   return node;
 }
 function newPage(x,top,size){
   p=doc.addPage([595,842]);
   p.drawImage(image,{x,y:842-top-size,width:size,height:size});
   if(!printPages)return;
   const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
   svg.setAttribute('viewBox','0 0 595 842');
   sheets.set(p,svg);printPages.append(svg);
   element('image',{x,y:top,width:size,height:size,href:'icons/boy-and-suitcase-oat-192.png'});
 }
 const box=(x,top,w,h,c)=>{
   p.drawRectangle({x,y:842-top-h,width:w,height:h,color:c});
   element('rect',{x,y:top,width:w,height:h,fill:css(c)});
 };
 const text=(s,x,top,size=11,font=body,c=ink)=>{
   p.drawText(clean(s),{x,y:842-top-size,size,font,color:c});
   const node=element('text',{x,y:top+size,'font-family':font===title?'Times New Roman, serif':'Arial, sans-serif','font-size':size,'font-weight':font===body?400:700,fill:css(c)});
   if(node)node.textContent=s;
 };
 const date=(s,long=false)=>new Date(s+'T12:00:00').toLocaleDateString('en-GB',{weekday:long?'long':undefined,month:long?'long':'short',day:'numeric',year:long?undefined:'numeric'});
 const range=[t.departure,t.returnDate].filter(Boolean).map(d=>date(d)).join('  –  ');
 const start=label=>{
   newPage(36,28,46);
   text('Little Luggage',90,40,18,title,pine);
   text(label,423,43,10,bold,muted);
   box(36,82,523,1,edge);
   y=95;
   for(const line of wrap(t.name,520,title,26)){text(line,36,y,26,title,pine);y+=29}
   text(range,37,y+4,11,bold,muted);y+=34;
 };
 const compactStart=()=>{
   newPage(36,30,48);
   text('Little Luggage',94,29,14,title,pine);
   text('MEAL PLAN',490,31,10,bold,muted);
   y=46;
   for(const line of wrap(t.name,460,title,23)){text(line,94,y,23,title,pine);y+=25}
   text(range,95,y+2,10,body,muted);y+=28;
 };
 compactStart();
 if(!t.meals.length){text('No meals planned yet.',36,y);y+=32}
 const cols=[36,118,265,412,559];
 function dishLines(dishes,width){
   if(!dishes.length)return [{str:'–',font:body,size:10}];
   const lines=[];
   for(const dish of dishes){
     const add=(str,font,size)=>wrap(str,width,font,size).forEach(str=>lines.push({str,font,size}));
     add(dish.name,bold,10);
     if(dish.prepared)add('Pre-packed',body,9.5);
     else {
       const names=(dish.ingredients||[]).filter(i=>!i.condimentId).map(i=>i.name).filter(Boolean);
       if(names.length)add(names.join(', '),body,9.5);
     }
     if(dish.supplies?.length)add('Supplies: '+dish.supplies.map(i=>i.name).join(', '),body,9.5);
   }
   return lines;
 }
 for(const group of ['family','baby']){
   const meals=t.meals.filter(m=>m.group===group);
   if(!meals.length)continue;
   const dates=[...new Set(meals.map(m=>m.date))].sort();
   const heading=()=>{
     text(group==='family'?'Family meals':'Baby meals',36,y,18,title,pine);
     y+=26;
     ['Day','Breakfast','Lunch','Supper'].forEach((v,i)=>text(v,cols[i]+3,y,10,bold,muted));
     y+=16;box(36,y,523,1,pine);y+=1;
   };
   for(const [index,d] of dates.entries()){
     const cells=['breakfast','lunch','supper'].map((slot,i)=>dishLines(meals.filter(m=>m.date===d&&m.slot===slot),cols[i+2]-cols[i+1]-10));
     let first=true;
     while(cells.some(c=>c.length)){
       if(y+(index===0?43:0)+Math.min(300,Math.max(...cells.map(c=>c.length))*12+12)>787){compactStart();heading()}
       else if(index===0&&first)heading();
       const count=Math.min(Math.max(...cells.map(c=>c.length)),Math.floor((787-y-12)/12));
       text(new Date(d+'T12:00:00').toLocaleDateString('en-GB',{weekday:'short',month:'short',day:'numeric'}),39,y+6,10,bold,pine);
       cells.forEach((lines,i)=>lines.splice(0,count).forEach((line,j)=>text(line.str,cols[i+1]+3,y+6+12*j,line.size,line.font,line.font===bold?pine:ink)));
       y+=count*12+12;box(36,y,523,.6,edge);first=false;
     }
   }
   y+=10;
 }
 // Guests receive separate, permission-filtered rows without the host's packing data.
 const food=t.guestAccess
   ? (['food','all'].includes(t.guestAccess.shopping) ? (t.sharedShopping||[]).filter(i=>i.measured!=null&&!i.bought).map(i=>({...i,needsBuying:true})) : [])
   : (t.items||[]).filter(i=>(i.mealKey||i.condiment)&&!(i.condiment && i.bought?i.packed:i.needsBuying?i.bought:i.packed))
       .map(i=>i.condiment&&i.bought?{...i,needsBuying:false,doneQuantity:0}:i);
 const list=buy=>food.filter(i=>!!i.needsBuying===buy).map(i=>{
  const left=Math.round(((i.quantity||1)-(i.doneQuantity||0))*1000)/1000;
  return {name:i.name+(i.measured?'  '+left+' '+(i.unit||''):left>1?' × '+left:''),group:t.guestAccess?'Shared':i.condiment?'Self-catering':i.category==='baby'?'Baby':'Family'}
 }).sort((a,b)=>a.name.localeCompare(b.name));
 let lists=[list(true),list(false)];
 do{
   const height=32+Math.max(...lists.map(list=>list.reduce((a,it)=>a+5+wrap(it.name,156,body,10).length*12,0)));
   if(y+Math.min(Math.max(height,60),550)>785)start('TRIP CHECKLIST');
   for(let i=0;i<2;i++){
    const x=36+i*269,items=lists[i];
    text(i?'To pack':'To buy',x,y,18,title,pine);
    box(x,y+25,254,1,pine);
    let pos=y+28;
    if(!items.length&&pos<780){
      const hidden=t.guestAccess && (i===1 || !['food','all'].includes(t.guestAccess.shopping));
      text(hidden?'This list is not shared.':'Nothing left on this list.',x+10,pos,11,body,muted);
    }
    while(items.length){
     const item=items[0],lines=wrap(item.name,156,body,10),h=5+lines.length*12;
     if(h>550)throw new Error('Food item is too long for the printed page.');
     if(pos+h>785)break;
     element('rect',{x:x+7,y:pos+3,width:10,height:10,stroke:css(muted),fill:'none'});
     p.drawRectangle({x:x+7,y:842-pos-13,width:10,height:10,borderWidth:1,borderColor:muted});
     lines.forEach((line,k)=>text(line,x+26,pos+2+12*k,10));
     text(item.group,x+244-bold.widthOfTextAtSize(item.group,9),pos+3,9,bold,muted);
     pos+=h;box(x,pos,254,.6,edge);items.shift()
    }
   }
   y=790;
 }while(lists.some(l=>l.length));
 doc.getPages().forEach((page,i)=>{p=page;box(36,798,523,1,edge);text('Little Luggage   /   '+('Trip meals'),36,807,9,bold,muted);text((i+1)+' / '+doc.getPageCount(),527,807,9,bold,muted)});
 return doc.save()
}

let pdfLoading;
function loadPdfLibrary(){
  if(window.PDFLib)return Promise.resolve();
  if(!pdfLoading)pdfLoading=new Promise((resolve,reject)=>{
    const script=document.createElement('script');
    script.src=document.querySelector('[data-pdf-library]').dataset.pdfLibrary;
    script.onload=()=>window.PDFLib?resolve():reject(new Error('PDF library unavailable'));
    script.onerror=()=>reject(new Error('PDF library unavailable'));
    document.head.append(script);
  }).catch(error=>{pdfLoading=null;throw error});
  return pdfLoading;
}

async function downloadTripMeals(button){
  const trip=currentTrip();
  if(!trip || button.disabled || editor.open || (trip.guestAccess && !trip.guestAccess.meals))return;
  if(!trip.meals?.length){
    notify('Add a meal before downloading your plan.');
    return;
  }
  const plan={name:trip.name,departure:trip.departure,returnDate:trip.returnDate,
    meals:trip.meals,items:trip.items,guestAccess:trip.guestAccess,sharedShopping:trip.sharedShopping};
  const label=button.innerHTML;
  button.disabled=true;
  button.textContent='Preparing PDF…';
  try{
    const [,logo]=await Promise.all([loadPdfLibrary(),
      fetch('icons/boy-and-suitcase-oat-192.png').then(r=>r.arrayBuffer())]);
    const pages=document.createElement('div');
    pages.id='print-meals';
    const bytes=await mealPDF(plan,logo,pages);
    if(!button.isConnected || editor.open || currentTrip()?.id!==trip.id)return;
    const filename='Little Luggage - '+trip.name.replace(/[\\/:*?"<>|]/g,'-')+'.pdf';
    const file=new File([bytes],filename,{type:'application/pdf'});
    const url=URL.createObjectURL(file);
    const share={files:[file]};
    editor.classList.remove('quick-add-dialog');
    editor.innerHTML='<div class="meal-file"><h2 id="dialog-title">Your meal plan is ready</h2>'+
      '<p>Check Downloads for your PDF or print it here.</p>'+
      '<button type="button" class="button primary" data-print>Print</button>'+
      '<a class="button" data-save>Save PDF again</a>'+
      '<a class="button" data-open target="_blank" rel="noopener">Open PDF</a>'+
      '<button type="button" class="button" data-share hidden>Share PDF</button>'+
      '<button type="button" class="text-button" data-close>Done</button></div>';
    const save=editor.querySelector('[data-save]');
    save.href=url;
    save.download=filename;
    editor.querySelector('[data-open]').href=url;
    editor.querySelector('[data-close]').onclick=()=>editor.close();
    editor.querySelector('[data-print]').onclick=()=>window.print();
    const shareButton=editor.querySelector('[data-share]');
    if(navigator.share && navigator.canShare?.(share)){
      shareButton.hidden=false;
      shareButton.onclick=async()=>{
        try{await navigator.share(share)}
        catch(error){if(error.name!=='AbortError')editor.querySelector('p').textContent='Try opening the PDF or saving it to Downloads.'}
      };
    }
    document.body.append(pages);
    editor.addEventListener('close',()=>{
      pages.remove();
      setTimeout(()=>URL.revokeObjectURL(url),60000);
    },{once:true});
    editor.showModal();
    save.click();
  }catch(error){
    notify('Could not prepare the PDF. Please reload the app and try again.');
  }finally{
    button.disabled=false;
    button.innerHTML=label;
  }
}

if(typeof window!=='undefined'){
  document.addEventListener('click',event=>{
    const button=event.target.closest('[data-meal-pdf]');
    if(button)downloadTripMeals(button);
  });
}else module.exports=mealPDF;
