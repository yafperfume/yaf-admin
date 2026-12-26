/* v44 (26 Dec): spray calculator + first screen + chat bot. Loaded before yaf-app.js; the last two start after it */
/* v44: how many days a bottle lasts. 12 sprays per ml, always in days, a note for every choice */
window.__yafCalc=function(ar,S){var D=function(n){n=Math.round(n);if(!ar)return n+" days";var a=String(n).replace(/\d/g,function(x){return"٠١٢٣٤٥٦٧٨٩"[x]});return a+(n>=3&&n<=10?" أيام":" يوم")},
T=ar?{5:"رشة خفيفة، ليك وللي قريب منك.",8:"الثبات بيفضل معاك اليوم كله، وبيتحسن لو رشيت على نقط النبض.",16:"مظبوطة للخروجات، ريحتك هتبان للي حواليك.",20:"كده هتبقى فوّاح، وريحتك هتسبقك في أي مكان تدخله."}:{5:"A light touch, for you and whoever is close.",8:"It stays with you all day, and gets stronger when you spray on pulse points.",16:"Right for going out. The people around you will notice it.",20:"That is a full trail. People will notice you before they see you."},
B=[5,8,16,20].map(function(n){return'<button data-spd="'+n+'" class="'+(n===S?"on":"")+'">'+(ar?D(n).split(" ")[0]:n)+"</button>"}).join("");
return ar?'<div class="calc ar" dir="rtl"><b>هتقعد معاك قد إيه؟</b><div class="cq"><span>رشات في اليوم</span>'+B+'</div><div class="yc-t"><p><span>الزجاجة ٥٠ مل</span><b>حوالي '+D(600/S)+'</b></p><p><span>التستر ١٠ مل</span><b>حوالي '+D(120/S)+'</b></p></div><p class="ctip">'+T[S]+'</p><small>المل الواحد فيه حوالي ١٢ رشة. أحسن أماكن للرش: الرقبة والمعصم والهدوم.</small></div>'
:'<div class="calc"><b>How long will it last?</b><div class="cq"><span>Sprays a day</span>'+B+'</div><div class="yc-t"><p><span>50 ml bottle</span><b>About '+D(600/S)+'</b></p><p><span>10 ml tester</span><b>About '+D(120/S)+'</b></p></div><p class="ctip">'+T[S]+'</p><small>About 12 sprays per ml. Best places to spray: neck, wrists and clothes.</small></div>'};
document.addEventListener("DOMContentLoaded",function(){
/* v44: first screen. Scents come from the admin site (shop metafield yaf.home) through window.YAF_HOME */
(function(){var root=document.getElementById("yh"),H=(window.YAF_HOME||{}).slides||[];if(!root||!H.length||typeof P==="undefined")return;
const AR=document.documentElement.dir==="rtl",$=i=>document.getElementById(i),calm=matchMedia("(prefers-reduced-motion:reduce)").matches,stage=$("yhStage"),pics=$("yhPics"),row=$("yhRow"),pick=$("yhPick"),go1=$("yhGo"),cv=$("yhFog"),sp=$("yhSpray");
const S=H.map(s=>{const p=P.find(x=>x.id===s.id)||{};return{id:s.id,n:p.n||s.n,ins:p.ins||"",img:s.img,u:s.u,pr:p.pr||s.pr}});
const ad=n=>AR?String(n).replace(/\d/g,x=>"٠١٢٣٤٥٦٧٨٩"[x])+" ج.م":"EGP "+n;
const OX=.323,OY=.262,rtl=AR?1:-1;
S.forEach((s,i)=>{if(!i)return;const m=new Image;m.alt="YAF "+s.n;m.draggable=false;m.decoding="async";pics.appendChild(m)});
const im=[...pics.children].slice(0,S.length);let loaded=false;
const loadAll=()=>{if(loaded)return;loaded=true;im.forEach((m,i)=>{if(i&&!m.src)m.src=S[i].img})};
pick.innerHTML=S.map((s,i)=>`<button type="button" aria-label="${s.n}" aria-pressed="${!i}"><i></i></button>`).join("");
const bt=[...pick.children];let cur=0,busy=false,state="",seen=false;
const vis=()=>!document.hidden&&root.offsetParent!==null&&root.getBoundingClientRect().bottom>90;
function fill(i){const s=S[i],a=row.querySelector("a");a.href=go1.href=s.u;a.dataset.i=go1.dataset.i=i;a.children[0].textContent=s.n;a.children[1].textContent=ad(s.pr);go1.querySelector("bdi").textContent=s.n;const o=document.createElement("bdi");o.textContent=s.ins;a.children[2].replaceChildren(s.ins?(AR?"مستوحى من ":"Inspired by "):" ",o)}
fill(0);
root.addEventListener("click",e=>{const a=e.target.closest("a[data-i]");if(!a||e.metaKey||e.ctrlKey||e.shiftKey||!window.__YB)return;e.preventDefault();const id=S[+a.dataset.i].id;__YB.spray(()=>__YB.product(id),{})});
const fit=(c,w,h,m)=>{const d=Math.min(m||2,devicePixelRatio||1);c.width=w*d;c.height=h*d;const x=c.getContext("2d");x.setTransform(d,0,0,d,0,0);return x};
const puff=document.createElement("canvas");puff.width=puff.height=64;{const x=puff.getContext("2d"),g=x.createRadialGradient(32,32,0,32,32,32);g.addColorStop(0,"rgba(255,250,238,.5)");g.addColorStop(1,"rgba(255,250,238,0)");x.fillStyle=g;x.fillRect(0,0,64,64)}
const bars=i=>bt.forEach((b,k)=>{b.className=k<i?"past":"";b.setAttribute("aria-pressed",k===i)});
const nozzle=()=>{const p=pics.getBoundingClientRect(),s=stage.getBoundingClientRect();return[p.left-s.left+OX*p.width,p.top-s.top+OY*p.height]};
function spray(P,ms,x0,y0,w,h){const c=sp.getContext("2d");let t0=0;requestAnimationFrame(function f(t){t0=t0||t;const e=t-t0;c.clearRect(0,0,w,h);for(const p of P){const u=(e-p.b)/p.l;if(u<0||u>1)continue;const o=1-(1-u)**3,x=x0+Math.cos(p.t)*p.d*o,y=y0+Math.sin(p.t)*p.d*o+30*u*u;c.globalAlpha=p.a*Math.min(1,u*7)*(1-u);if(p.m){const R=p.r*(.4+o*1.3);c.drawImage(puff,x-R,y-R,R*2,R*2)}else{c.fillStyle=p.c;c.fillRect(x,y,p.r,p.r)}}c.globalAlpha=1;if(e<ms)requestAnimationFrame(f);else c.clearRect(0,0,w,h)})}
const col=()=>Math.random()<.6?"#b98a3e":"#fff6e2";
function go(i){i=(i+S.length)%S.length;if(busy||i===cur||state!=="open")return;const a=im[cur],b=im[i];loadAll();if(!b.complete||!b.naturalWidth){b.addEventListener("load",()=>go(i),{once:true});return}
 cur=i;bars(i);row.classList.add("off");setTimeout(()=>{fill(i);row.classList.remove("off")},200);if(calm){a.className="";b.className="on";return}
 busy=true;b.className="in";setTimeout(()=>{a.className="";b.className="on";busy=false},1100);
 const w=stage.clientWidth,h=stage.clientHeight,[x0,y0]=nozzle(),far=Math.hypot(w,h)*.7,Q=[];if(sp.width!==w||sp.height!==h){sp.width=w;sp.height=h}sp.getContext("2d").setTransform(1,0,0,1,0,0);
 for(let k=0;k<20;k++)Q.push({m:1,t:-.5+(Math.random()-.5)*1.6,d:far*(.25+Math.random()*.75),r:34+Math.random()*70,b:Math.random()*220,l:800+Math.random()*400,a:.6+Math.random()*.4});
 for(let k=0;k<70;k++)Q.push({t:-.45+(Math.random()-.5)*1.5,d:far*(.15+Math.random()*.9),r:1.6+Math.random()*1.8,b:Math.random()*280,l:700+Math.random()*600,a:.7+Math.random()*.3,c:col()});spray(Q,1600,x0,y0,w,h)}
/* ---- mist on the glass ---- */
let logo=null,dark=null,c,w,h,timer=0,hit=new Set,drips=[],raf=0,touched=false,at0=null,quick=false;const later=(f,ms)=>{clearTimeout(timer);timer=setTimeout(f,ms)};
const brush=document.createElement("canvas");brush.width=brush.height=128;{const x=brush.getContext("2d"),g=x.createRadialGradient(64,64,0,64,64,64);g.addColorStop(0,"#000");g.addColorStop(.62,"rgba(0,0,0,.9)");g.addColorStop(1,"rgba(0,0,0,0)");x.fillStyle=g;x.fillRect(0,0,128,128)}
function loadLogo(){return fetch(root.dataset.logo).then(r=>r.text()).then(t=>{const v=(t.match(/viewBox="([^"]+)"/)||[])[1];if(!v)throw 0;const b=v.split(/[\s,]+/).map(Number);t=t.replace(/<svg([^>]*)>/,(m,a)=>"<svg"+a.replace(/\s(width|height)="[^"]*"/g,"")+` width="${b[2]*2}" height="${b[3]*2}">`);const g=new Image;g.src=URL.createObjectURL(new Blob([t],{type:"image/svg+xml"}));return g.decode().then(()=>{logo=g;dark=document.createElement("canvas");dark.width=b[2]*2;dark.height=b[3]*2;const x=dark.getContext("2d");x.drawImage(g,0,0,dark.width,dark.height);x.globalCompositeOperation="source-in";x.fillStyle="#3a0d12";x.fillRect(0,0,dark.width,dark.height)})}).catch(()=>{})}
function steam(i){w=stage.clientWidth;h=stage.clientHeight;c=fit(cv,w,h,1.5);const r=pics.getBoundingClientRect(),g=stage.getBoundingClientRect(),a=document.createElement("canvas");a.width=20;a.height=26;a.getContext("2d").drawImage(im[i],0,0,20,26);const m=document.createElement("canvas");m.width=80;m.height=104;const y=m.getContext("2d");y.imageSmoothingQuality="high";y.drawImage(a,0,0,80,104);c.imageSmoothingQuality="high";c.drawImage(m,r.left-g.left,r.top-g.top,r.width,r.height);c.fillStyle="rgba(248,232,212,.46)";c.fillRect(0,0,w,h);
 const n=Math.min(1800,w*h/150);for(let k=0;k<n;k++){const X=Math.random()*w,Y=Math.random()*h,q=.5+Math.random()**4*3.6;c.fillStyle="rgba(90,45,35,.17)";c.beginPath();c.arc(X,Y+q*.35,q,0,6.3);c.fill();c.fillStyle="rgba(255,248,236,.55)";c.beginPath();c.arc(X-q*.2,Y-q*.2,q*.55,0,6.3);c.fill()}c.globalCompositeOperation="destination-out"}
function wipe(x,y,r){c.drawImage(brush,x-r,y-r,r*2,r*2);for(let a=-1;a<2;a++)for(let b=-1;b<2;b++)hit.add(((x+a*r*.6)/w*12|0)+","+((y+b*r*.6)/h*14|0))}
function line(a,b,r){const d=Math.hypot(b[0]-a[0],b[1]-a[1]),n=Math.max(1,d/(r*.25)|0);for(let k=1;k<=n;k++)wipe(a[0]+(b[0]-a[0])*k/n,a[1]+(b[1]-a[1])*k/n,r)}
function drip(x,y){if(drips.length<16)drips.push({x,y,v:.4+Math.random(),r:2.2+Math.random()*2.6,l:50+Math.random()*150})}
function run(){raf=0;drips=drips.filter(d=>d.l>0&&d.y<h);for(const d of drips){d.v+=.03*(Math.random()<.9?1:-14*d.v);d.v=Math.max(.15,d.v);d.y+=d.v;d.x+=(Math.random()-.5)*.5;d.l-=d.v;c.beginPath();c.arc(d.x,d.y,d.r,0,6.3);c.fill()}if(drips.length)raf=requestAnimationFrame(run)}
const flow=()=>{if(!raf&&drips.length)raf=requestAnimationFrame(run)};
function mark(x,y,W,H2){c.drawImage(logo,x,y,W,H2);c.globalCompositeOperation="source-over";c.globalAlpha=.62;c.drawImage(dark,x,y,W,H2);c.globalAlpha=1;c.globalCompositeOperation="destination-out"}
function write(){const LH=h*.44,LW=logo?LH*dark.width/dark.height:0,x=(w-LW)/2,y=h*.4-LH/2;if(!logo){later(clear,quick?400:1200);return}if(quick){mark(x,y,LW,LH);later(clear,650);return}
 let t0=0,z=0;requestAnimationFrame(function f(n){if(state!=="fog"||touched)return;t0=t0||n;const u=Math.min(1,(n-t0)/1600),e=u*u*(3-2*u);c.save();c.beginPath();const y2=Math.round((LH+8)*e);c.rect(x-4,y-4+z,LW+8,y2-z);z=y2;c.clip();mark(x,y,LW,LH);c.restore();c.globalCompositeOperation="destination-out";if(u<1)requestAnimationFrame(f);else{for(let k=0;k<4;k++)drip(x+LW*(.25+Math.random()*.5),y+LH*(.55+Math.random()*.4));flow();later(clear,2000)}})}
function open(){cv.style.opacity=0;state="open";drips=[];root.classList.remove("fog");const b=bt[cur];b.setAttribute("aria-pressed",false);b.offsetWidth;b.setAttribute("aria-pressed",true)}
function clear(){if(state!=="fog")return;state="clearing";let t0=0;const X=w*.4,Y=h*.55,M=Math.hypot(w,h)*1.1;requestAnimationFrame(function f(n){t0=t0||n;const u=Math.min(1,(n-t0)/(quick?850:1100)),R=M*u*u*(3-2*u)+1,g=c.createRadialGradient(X,Y,0,X,Y,R);g.addColorStop(0,"rgba(0,0,0,.5)");g.addColorStop(.6,"rgba(0,0,0,.35)");g.addColorStop(1,"rgba(0,0,0,0)");c.fillStyle=g;c.fillRect(0,0,w,h);c.fillStyle="#000";if(u<1)requestAnimationFrame(f);else open()})}
function set(i){cur=i;im.forEach((x,k)=>x.className=k===i?"on":"");bars(i);fill(i)}
function fogTo(i){if(busy||state!=="open")return;loadAll();if(!im[i].complete||!im[i].naturalWidth||calm){go(i);return}
 hit.clear();drips=[];touched=false;at0=null;quick=false;state="rising";steam(i);const W=stage.clientWidth,H2=stage.clientHeight,[x0,y0]=nozzle(),far=Math.hypot(W,H2)*.85,Q=[];sp.width=W;sp.height=H2;
 for(let k=0;k<40;k++)Q.push({m:1,a:1,t:Math.random()*6.3,d:far*(.15+Math.random()*.8),r:30+Math.random()*80,b:Math.random()*220,l:900+Math.random()*400});for(let k=0;k<110;k++)Q.push({a:1,t:Math.random()*6.3,d:far*(.1+Math.random()*.9),r:1.4+Math.random()*1.8,b:Math.random()*260,l:800+Math.random()*600,c:col()});spray(Q,1600,x0,y0,W,H2);
 root.classList.add("fog");cv.style.opacity=1;setTimeout(()=>{set(i);state="fog";write()},950)}
bt.forEach((b,i)=>b.onclick=()=>{if(state==="fog"){set(i);clear()}else go(i)});
const pos=e=>{const r=stage.getBoundingClientRect();return[e.clientX-r.left,e.clientY-r.top]};let px=null,py=0;
stage.addEventListener("pointerdown",e=>{if(state==="fog"){at0=pos(e);touched=true;wipe(...at0,34);later(clear,3300)}else if(state==="open"){px=e.clientX;py=e.clientY}});
stage.addEventListener("pointermove",e=>{if(!at0||state!=="fog")return;const p=pos(e);line(at0,p,34);if(Math.random()<.1)drip(p[0],p[1]+26);flow();at0=p;later(clear,2400);if(hit.size>75)clear()});
stage.addEventListener("pointerup",e=>{at0=null;if(px===null)return;const d=e.clientX-px,v=e.clientY-py;px=null;if(Math.abs(d)<12&&Math.abs(v)<12)fogTo((cur+1)%S.length);else if(Math.abs(d)>30&&Math.abs(d)>Math.abs(v))go(cur+(d<0?-1:1)*rtl)});
for(const n of["pointercancel","pointerleave"])stage.addEventListener(n,()=>{at0=null;px=null});
/* reading or about to press: give the visitor time */
let ht=0;$("yhIn").addEventListener("pointerdown",()=>{root.classList.add("hold");clearTimeout(ht);ht=setTimeout(()=>root.classList.remove("hold"),7000)});
let wt=0;const next=()=>{clearTimeout(wt);if(state==="open"&&!busy&&vis())go(cur+1);else wt=setTimeout(next,900)};
pick.addEventListener("animationend",next);if(calm)setInterval(()=>{if(vis())go(cur+1)},6500);
let ow=innerWidth;addEventListener("resize",()=>{if(innerWidth===ow)return;ow=innerWidth;if(state==="fog"||state==="rising"){clearTimeout(timer);state="fog";open()}});
function start(){if(seen)return;seen=true;(window.requestIdleCallback||setTimeout)(loadAll,{timeout:1500});let had=calm;try{had=had||sessionStorage.getItem("yhMist");sessionStorage.setItem("yhMist","1")}catch(e){}
 if(had){loadLogo();open();return}
 root.classList.add("fog");Promise.all([loadLogo(),im[0].decode().catch(()=>{})]).then(()=>{cv.style.transition="none";quick=true;state="fog";steam(0);cv.style.opacity=1;cv.offsetWidth;cv.style.transition="";let k=0;(function w8(){if(document.querySelector(".intro")&&k++<60)setTimeout(w8,100);else write()})()}).catch(()=>{state="fog";open()})}
/* the chat button would sit on the hero buttons, so it waits until they scroll away */
if("IntersectionObserver"in window)new IntersectionObserver(e=>document.documentElement.classList.toggle("yh-top",e[e.length-1].isIntersecting&&innerWidth<860),{rootMargin:"0px 0px -70px"}).observe(go1);
if(!im[0].getAttribute("src"))im[0].src=S[0].img;
if("IntersectionObserver"in window)new IntersectionObserver((e,o)=>{if(e.some(x=>x.isIntersecting)){o.disconnect();start()}}).observe(stage);else start();
})();
/* v44: the chat bot behind the gold button. Order status and scent requests go to the site-bot function */
(function(){var B=window.__YB,box=document.getElementById("ybot");if(!B||!box)return;
const AR=document.documentElement.dir==="rtl",$=i=>document.getElementById(i),API="https://lxjxlgxoqrdxssdpwlug.supabase.co/functions/v1/site-bot",L=(a,e)=>AR?a:e,esc=s=>String(s).replace(/[&<>"']/g,c=>"&#"+c.charCodeAt(0)+";"),num=s=>AR?String(s).replace(/\d/g,x=>"٠١٢٣٤٥٦٧٨٩"[x]):String(s);
const C=window.YAF_CFG||{},FB="https://m.me/"+(C.fb||"61586612447384"),IG="https://ig.me/m/"+(C.ig||"yaf_perfume");
const say=h=>B.say("bot",h),me=t=>B.say("me",esc(t)),ops=a=>'<div class="yb-ops">'+a.map(([k,t,v])=>`<button type="button" data-yb="${k}"${v?` data-v="${esc(v)}"`:""}>${t}</button>`).join("")+"</div>",
people=()=>`<div class="yb-ops"><a href="${FB}" target="_blank" rel="noopener">Messenger</a><a href="${IG}" target="_blank" rel="noopener">Instagram</a></div>`;
const T={scent:L("عايز عطر يناسبني","Find my scent"),order:L("أوردري فين؟","Where is my order?"),ask:L("عندي سؤال","I have a question"),prob:L("فيه مشكلة في أوردري","Problem with my order"),human:L("كلّم حد مننا","Talk to us"),menu:L("القايمة الرئيسية","Main menu")};
const Q={
 ship:[L("الشحن بكام وبياخد قد إيه؟","Shipping cost and time"),L("الشحن يبدأ من ٩٥ ج.م، ومجاني من زجاجتين أو أكتر. بيوصل غالبًا من ٣ لـ٥ أيام عمل لكل مصر.","Shipping starts from EGP 95 and is free on 2 bottles or more. It usually arrives within 3 to 5 working days, anywhere in Egypt.")],
 pay:[L("أدفع إزاي؟","How do I pay?"),L("الدفع عند الاستلام متاح. باقي طرق الدفع هتلاقيها وانت بتكمّل الطلب.","Cash on delivery is available. You will see the other ways to pay at checkout.")],
 test:[L("يعني إيه تستر؟","What is a tester?"),L("زجاجة ١٠ مل من نفس العطر، تجربه كام يوم قبل ما تختار الزجاجة الـ٥٠ مل.","A 10 ml bottle of the same scent, so you can wear it for a few days before the 50 ml.")],
 ret:[L("ينفع أرجّع أو أبدّل؟","Returns and exchanges"),L("عندك ١٤ يوم من الاستلام ترجّع أو تبدّل الزجاجة لو ما استخدمتهاش. ولو وصلت تالفة أو غلط أو فيها عيب، عندك ٣٠ يوم ومن غير أي تكلفة عليك. بعد ما الزجاجة تتفتح أو يترش منها مش هنقدر نستلمها لو غيرت رأيك في الريحة.","You have 14 days from delivery to return or exchange an unused bottle. If it arrives damaged, wrong or faulty, you have 30 days and it costs you nothing. Once a bottle is opened or sprayed we cannot take it back for a change of mind.")],
 offer:[L("إيه العروض دلوقتي؟","Current offers"),()=>L("العروض الشغالة دلوقتي:","Running now:")+"<br>"+[...document.querySelectorAll("#announce .an")].map(x=>"• "+esc(x.textContent.trim())).join("<br>")]};
let last="",ft=0;
function menu(){box.classList.remove("scent");say(L("أهلًا بيك في YAF، نساعدك في إيه؟","Welcome to YAF. How can we help?")+ops([["scent",T.scent],["order",T.order],["ask",T.ask],["prob",T.prob]]))}
const order=()=>{box.classList.remove("scent");say(L("اكتب رقم الأوردر والتليفون اللي طلبت بيه، ونقولك وصل لفين.","Enter your order number and the phone you ordered with.")+`<form class="yb-f" data-f="order"><label>${L("رقم الأوردر (في رسالة التأكيد)","Order number (in your confirmation)")}<input name="n" inputmode="numeric" autocomplete="off" maxlength="12" placeholder="1024"></label><label>${L("رقم التليفون","Phone number")}<input name="p" type="tel" inputmode="tel" autocomplete="tel" maxlength="18" placeholder="01xxxxxxxxx"></label><span class="yb-e" role="alert" hidden></span><button>${L("اعرف حالة الأوردر","Check my order")}</button></form>`)};
function want(kind,v,name){box.classList.remove("scent");say((kind==="restock"?L(`<b>${esc(name)}</b> خلصان دلوقتي. سيب رقمك ونكلمك أول ما يتوفر.`,`<b>${esc(name)}</b> is sold out right now. Leave your number and we will contact you when it is back.`):L(`تمام، محتاج <b>${esc(name)}</b>. سيب رقمك ونكلمك لو هنقدر نوفره.`,`Got it, you want <b>${esc(name)}</b>. Leave your number and we will contact you if we can make it.`))+`<form class="yb-f" data-f="want" data-k="${kind}" data-v="${esc(v)}"><label>${L("رقم التليفون","Phone number")}<input name="p" type="tel" inputmode="tel" autocomplete="tel" maxlength="18" placeholder="01xxxxxxxxx"></label><span class="yb-e" role="alert" hidden></span><button>${L("ابعت","Send")}</button><small>${L("هنستخدم رقمك عشان نكلمك عن العطر ده بس. ده مش أوردر، ومفيش أي دفع.","We only use your number to contact you about this scent. This is not an order. Nothing to pay.")}</small></form>`)}
const human=()=>say(L("كلّمنا على اللي يناسبك وهنرد عليك:","Message us wherever suits you:")+people());
const ask=()=>{box.classList.remove("scent");say(L("عايز تعرف إيه؟","What would you like to know?")+ops(Object.keys(Q).map(k=>["q",Q[k][0],k])))};
const prob=()=>{box.classList.remove("scent");say(L("حقك علينا، وهنحلها. ابعتلنا رقم الأوردر واللي حصل، ولو الزجاجة وصلت تالفة أو غلط ابعت صورة معاهم.","Sorry about that, we will sort it out. Send us your order number and what happened. If the bottle arrived damaged or wrong, add a photo.")+people()+ops([["order",T.order],["q",Q.ret[0],"ret"]]))};
const scent=()=>{box.classList.add("scent");say(L("قولّي على عطر بتحبه، أو إيه اللي بتحبه: حلو، منعش، خشبي… ولو عايز عطر معين اكتب اسمه.","Tell me a perfume you love, or what you like: sweet, fresh, woody… Looking for a specific one? Type its name."));if(innerWidth>=760)$("fin").focus()};
const answer=k=>say((typeof Q[k][1]==="function"?Q[k][1]():Q[k][1])+ops([["ask",L("سؤال تاني","Another question")],["human",T.human]]));
const act={menu,order,ask,prob,scent,human};
/* YAF's own names, the way people write them in Arabic */
const AN={"tornado":"تورنيدو|تورنادو","dominance":"دومينانس|دومينس","desert":"ديزرت تونكا|ديزيرت تونكا","royal":"رويال فالي|رويال فالى","vanilla":"فانيلا اديكشن|فانيليا اديكشن","white":"وايت ويسبر","rosequeen":"روز كوين","pinkcloud":"بينك كلاود","caramel":"كراميل فيل","horizon":"هورايزون|هوريزون|هورايزن|هورايزين","freshmode":"فريش مود","honeynoir":"هني نوار|هوني نوار","greenescape":"جرين اسكيب|جرين ايسكيب","vanguard":"فانجارد|فانغارد|فانجرد","bare":"بير اليجانس|بير ايليجانس","blonde":"ساند امبر","erba":"فروت ميراج","rosendo":"كلين لينن|كلين لينين","stellar":"اورنج سكاي|اورانج سكاي","roma":"شوجر روما|شوقر روما","talisman":"مافريك|مافيريك","fabulous":"لاود لوكس","ganymede":"كولد سويد","hibiscus":"هيبيجاد|هيبيجد|هبيجاد","padrino":"دون بلاك","ginger":"جينجر بوب|جنجر بوب","lemaleparfum":"لافندر نايت|لافندر نايتس","stronger":"اديكتد تو يو|ادكتد تو يو","musk-silk":"مسك سيلك|مسك حرير","musk-powder":"مسك باودر|مسك بودره","musk-ruman":"مسك رمان|مسك الرمان","paradoxe":"سيلك بارادوكس","sweetcrime":"سويت كرايم","layton":"دارك ابل","body":"سوفت كاشمير","guidance":"ساراي","angels":"مون بودينج|مون بودنج","labelle":"بير سبارك","tofan":"طوفان|توفان","sicrocco-sahara":"سيروكو|سيكروكو","sugar-palm":"شوجر بالم|شوقر بالم","berry-girl":"بيري جيرل","luna-myst":"لونا ميست","azure-island":"ازور ايلاند","far-lands":"فار لاندز","gilded-oud":"جيلدد عود|جيلديد عود","winners-elixir":"وينرز اليكسير|وينرز الكسير","golden-tale":"جولدن تيل","warm-tea":"وورم تي","legacy":"ليجاسي|ليغاسي","obsidian":"اوبسيديان|ابسيديان","ghaya":"غايه|غايا","faros":"فاروس","chic":"شيك","nectar":"نكتار"};
const nz=t=>t.toLowerCase().replace(/[أإآ]/g,"ا").replace(/ة/g,"ه").replace(/ى/g,"ي").replace(/[؟?!.,،]/g," ").replace(/\s+/g," ").trim();
const own=t=>{const s=" "+nz(t)+" ";for(const p of P){if(!p.pr)continue;const a=[nz(p.n),...(AN[p.id]||"").split("|").filter(Boolean)];if(a.some(x=>x.length>3?s.includes(" "+x)||s.includes(" ال"+x):s.trim()===x||s.includes(" عطر "+x+" ")))return p}return null};
const bare=t=>t.replace(/[؟?!]/g," ").replace(/(^|\s)(عندكم|عندكو|عندك|عايز|عايزه|عايزة|عاوز|عاوزه|محتاج|محتاجه|ممكن|هل|لو سمحت|في|فيه|عطر|عطور|برفان|بيرفيوم|اسمه|اسمها|ده|دي|i want|do you have|have you got|perfume called|perfume|called)(?=\s|$)/gi," ").replace(/(^|\s)(عطر|اسمه|عندكم|في|فيه|ده)(?=\s|$)/g," ").replace(/\s+/g," ").trim()||t.trim();
const sold=p=>p.out||(window.SOLDOUT||[]).includes(p.id)||((window.SHOP||{})[p.id]||{}).a===false;
function mine(p,t){if(sold(p)){say(L(`<b>${esc(p.n)}</b> عندنا، بس خلصان دلوقتي.`,`We have <b>${esc(p.n)}</b>, but it is sold out right now.`)+`<div class="yb-ops"><button type="button" data-yreq="${p.id}">${L("ادّينا خبر إنك محتاجه","Tell us you want it")}</button><button type="button" data-yb="near" data-v="${esc(p.n)}">${L("وريني عطور قريبة منه","Show me similar scents")}</button></div>`);return}box.classList.add("scent");B.ask(p.n,1)}
function route(t){const s=t.toLowerCase().replace(/[أإآ]/g,"ا").replace(/ة/g,"ه").replace(/ى/g,"ي");const has=r=>r.test(s);
 if(has(/(مشكل|تالف|مكسور|مكسوره|غلط|شكوي|عيب|problem|broken|damaged|wrong|complain)/))return prob();
 if(has(/((اوردر|طلبي|طلبيه|شحنتي|order|parcel).*(فين|وصل|اتاخر|امتي|حاله|where|status|track|late)|(فين|متابعه|تتبع|حاله|where|track|status).*(اوردر|طلبي|الطلب|شحنه|order)|^(اوردري|طلبي|my order)$)/))return order();
 if(has(/(كلم حد|اكلم|خدمه العملاء|واتس|رقمكو|تليفونكو|انسان|موظف|human|agent|support|whatsapp|contact)/))return human();
 if(has(/(ارجع|استرجاع|استبدال|ابدل|مرتجع|return|refund|exchange)/))return answer("ret");
 if(has(/(شحن|توصيل|بيوصل|هيوصل|يوصل|shipping|delivery|deliver)/))return answer("ship");
 if(has(/(ادفع|الدفع|كاش|فيزا|تقسيط|pay|cash|visa|card)/))return answer("pay");
 if(has(/(عرض|عروض|خصم|كود|offer|discount|promo|code)/))return answer("offer");
 if(has(/(يعني ايه تستر|ايه التستر|التستر ايه|what.*tester)/))return answer("test");
 if(has(/^(اهلا|هاي|هلو|سلام|السلام عليكم|صباح|مساء|hi|hello|hey)[\s!.]*/)&&s.length<22)return menu();
 return false}
window.YBOT={scent,open:show,close:hide,request:reqId,
 /* the finder has no such scent: offer a special request after its answer */
 miss(t){last=bare(String(t)).slice(0,60);clearTimeout(ft);ft=setTimeout(()=>say(L("لو محتاج عطر مش عندنا، ادّينا خبر ونشوف هنقدر نوفره ولا لأ.","If you want a scent we do not have, let us know and we will see if we can make it.")+ops([["special",L("محتاج: ","I want: ")+"<bdi>"+esc(last)+"</bdi>",last],["human",T.human]])),700)}};
function reqId(id){const p=P.find(x=>x.id===id),s=(window.SHOP||{})[id];if(!p||!s)return;show(1);me(L("عايز ","I want ")+p.n);want("restock",s.b,p.n)}
let first=true,back=null;
function show(quiet){back=document.activeElement;try{B.close()}catch(e){}box.classList.add("on");box.removeAttribute("inert");$("cbtn").setAttribute("aria-expanded","true");if(first){first=false;$("flog").innerHTML="";quiet===1||menu()}setTimeout(()=>box.querySelector("[data-x]").focus({preventScroll:true}),60)}
function hide(){box.classList.remove("on");box.setAttribute("inert","");$("cbtn").setAttribute("aria-expanded","false");if(back&&back.focus)try{back.focus({preventScroll:true})}catch(e){}}
$("cbtn").onclick=()=>show();$("cbtn").setAttribute("aria-label",L("محادثة YAF","YAF chat"));
$("fin").placeholder=L("اكتب سؤالك أو اسم عطر","Ask us, or type a perfume");
$("fform").onsubmit=e=>{e.preventDefault();const t=$("fin").value.trim();if(!t)return;$("fin").value="";const lv=$("flive");if(lv)lv.innerHTML="";const o=/(أوردر|اوردر|مشكل|شحن|تالف|مكسور|order|broken|shipping)/i.test(t)?null:own(t);if(o){me(t);mine(o,t);return}const r=route(t);if(r===false){box.classList.add("scent");B.ask(t)}else{const f=$("flog").lastElementChild;me(t);f&&$("flog").appendChild(f);f&&(f.scrollIntoView({block:"nearest"}))}};
document.addEventListener("click",e=>{const q=e.target.closest("[data-yreq]");if(q){e.preventDefault();e.stopPropagation();reqId(q.dataset.yreq)}},true);
box.addEventListener("click",e=>{if(e.target.closest("[data-x]")){hide();return}if(e.target.closest("[data-open]")){setTimeout(hide,0);return}const b=e.target.closest("[data-yb]");if(!b)return;const k=b.dataset.yb,v=b.dataset.v;if(!b.closest(".yb-top"))me(b.textContent);if(k==="q")answer(v);else if(k==="near"){box.classList.add("scent");B.ask(v,1)}else if(k==="special")want("special",v,v);else act[k]&&act[k]()});
box.addEventListener("keydown",e=>{if(e.key==="Escape")hide()});
const post=b=>fetch(API,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(b)}).then(r=>r.json().then(j=>j,()=>({error:"fail"}))).catch(()=>({error:"fail"}));
const day=d=>{const[y,m,k]=d.split("-");return num(+k+"/"+ +m)};
box.addEventListener("submit",async e=>{const f=e.target.closest("form[data-f]");if(!f)return;e.preventDefault();const er=f.querySelector(".yb-e"),bn=f.querySelector("button"),bad=t=>{er.textContent=t;er.hidden=false;bn.disabled=false};er.hidden=true;
 const lat=s=>s.replace(/[٠-٩]/g,x=>"٠١٢٣٤٥٦٧٨٩".indexOf(x)),ph=lat(f.p.value).replace(/\D/g,"").replace(/^(0020|20)(?=1)/,"").replace(/^0/,"");
 const n=f.n&&lat(f.n.value).replace(/\D/g,"");if(f.n&&!/^\d{3,8}$/.test(n))return bad(L("اكتب رقم الأوردر، أرقام بس.","Enter the order number, digits only."));if(!/^1[0125]\d{8}$/.test(ph))return bad(L("رقم التليفون لازم يبقى 11 رقم ويبدأ بـ01.","The phone should be 11 digits starting with 01."));
 bn.disabled=true;const r=await post(f.dataset.f==="order"?{do:"order",number:n,phone:ph}:f.dataset.k==="restock"?{do:"restock",v:f.dataset.v,phone:ph}:{do:"special",name:f.dataset.v,phone:ph});
 if(r.error==="slow")return bad(L("جربت كذا مرة. استنى ربع ساعة، أو كلّمنا.","Too many tries. Wait 15 minutes, or message us."));if(r.error)return bad(L("حصلت مشكلة، جرّب تاني كمان شوية.","Something went wrong. Try again in a moment."));
 if(f.dataset.f==="want"){f.replaceWith(Object.assign(document.createElement("div"),{className:"yb-st",textContent:L("وصلنا خبرك.","We got your note.")}));say(L("هنكلمك على رقمك أول ما يكون فيه جديد. تحب تشوف حاجة تانية؟","We will contact you as soon as there is news. Anything else?")+ops([["scent",L("عطر قريب منه","Something similar")],["menu",T.menu]]));return}
 bn.disabled=false;const m=[["menu",T.menu]];
 if(!r.found)return void say(L("مش لاقيين أوردر بالرقمين دول. راجعهم، ولو طلبت من ماسنجر أو إنستجرام كلّمنا هناك.","We could not find an order with these two numbers. Check them, or message us if you ordered on Messenger or Instagram.")+people());
 const no=num(n);f.closest(".fm").remove();
 if(r.status==="delivered")say(`<span class="yb-st">${L("أوردرك وصل","Delivered")}</span>`+L(`أوردر ${no} اتسلّم يوم ${day(r.since)}. لو فيه حاجة مش مظبوطة كلّمنا.`,`Order ${no} was delivered on ${day(r.since)}. If anything is not right, message us.`)+ops([["prob",T.prob],...m]));
 else if(r.status==="cancelled")say(`<span class="yb-st">${L("الأوردر ملغي","Cancelled")}</span>`+L(`أوردر ${no} اتلغى يوم ${day(r.since)}. لو مش انت اللي لغيته كلّمنا.`,`Order ${no} was cancelled on ${day(r.since)}. If that was not you, message us.`)+people());
 else if(r.status==="refused")say(`<span class="yb-st">${L("الأوردر رجع لنا","Returned to us")}</span>`+L(`أوردر ${no} رجع من غير استلام. لو عايزه يوصلك تاني كلّمنا.`,`Order ${no} came back undelivered. If you still want it, message us.`)+people());
 else say(`<span class="yb-st">${L("أوردرك عندنا، ولسه ماوصلش","We have your order, not delivered yet")}</span>`+(r.late?L(`أوردر ${no} اتسجل يوم ${day(r.date)} واتأخر عن المعتاد. كلّمنا وهنتابعه معاك.`,`Order ${no} was placed on ${day(r.date)} and is taking longer than usual. Message us and we will follow it up.`)+people():L(`أوردر ${no} اتسجل يوم ${day(r.date)}. التوصيل غالبًا من ٣ لـ٥ أيام عمل.`,`Order ${no} was placed on ${day(r.date)}. Delivery usually takes 3 to 5 working days.`)+ops(m)))});
hide();back=null;if(/#(bot|chat)$/.test(location.hash))show();
})();
});
