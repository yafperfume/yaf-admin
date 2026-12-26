/* v44 (26 Dec): spray calculator + first screen + chat bot. Loaded before yaf-app.js; the last two start after it */
/* v44: how many days a bottle lasts. 12 sprays per ml, always in days, a note for every choice */
window.__yafCalc=function(ar,S){var D=function(n){n=Math.round(n);if(!ar)return n+" days";var a=String(n).replace(/\d/g,function(x){return"٠١٢٣٤٥٦٧٨٩"[x]});return a+(n>=3&&n<=10?" أيام":" يوم")},
T=ar?{5:"رشة خفيفة، ليك وللي قريب منك.",8:"الثبات بيفضل معاك اليوم كله، وبيتحسن لو رشيت على نقط النبض.",16:"مظبوطة للخروجات، ريحتك هتبان للي حواليك.",20:"كده هتبقى فوّاح، وريحتك هتسبقك في أي مكان تدخله."}:{5:"A light touch, for you and whoever is close.",8:"It stays with you all day, and gets stronger when you spray on pulse points.",16:"Right for going out. The people around you will notice it.",20:"That is a full trail. People will notice you before they see you."},
B=[5,8,16,20].map(function(n){return'<button data-spd="'+n+'" class="'+(n===S?"on":"")+'">'+(ar?D(n).split(" ")[0]:n)+"</button>"}).join("");
return ar?'<div class="calc ar" dir="rtl"><b>هتقعد معاك قد إيه؟</b><div class="cq"><span>رشات في اليوم</span>'+B+'</div><div class="yc-t"><p><span>الزجاجة ٥٠ مل</span><b>حوالي '+D(600/S)+'</b></p><p><span>التستر ١٠ مل</span><b>حوالي '+D(120/S)+'</b></p></div><p class="ctip">'+T[S]+'</p><small>المل الواحد فيه حوالي ١٢ رشة. أحسن أماكن للرش: الرقبة والمعصم والهدوم.</small></div>'
:'<div class="calc"><b>How long will it last?</b><div class="cq"><span>Sprays a day</span>'+B+'</div><div class="yc-t"><p><span>50 ml bottle</span><b>About '+D(600/S)+'</b></p><p><span>10 ml tester</span><b>About '+D(120/S)+'</b></p></div><p class="ctip">'+T[S]+'</p><small>About 12 sprays per ml. Best places to spray: neck, wrists and clothes.</small></div>'};
/* note photos cut from YAF's own product photos (Files > yaf-notes-own.webp, 7 x 4 cells of 160px). yaf-app.js fixNotes asks for them first */
window.YAF_OWN=(function(){var M={"Fig":[0,0],"Coconut":[1,0],"Saffron":[2,0],"Orange Blossom":[3,0],"Lotus":[4,0],"Sand":[5,0],"Honey":[6,0],"Leather":[0,1],"Suede":[1,1],"Amber":[2,1],"Amberwood":[2,1],"Bergamot":[3,1],"Calabrian Bergamot":[3,1],"Woods":[4,1],"Vanilla":[5,1],"Bourbon Vanilla":[5,1],"Cardamom":[6,1],"Oud":[0,2],"Laotian Oud":[0,2],"Peach":[1,2],"Mandarin":[2,2],"Tangerine":[2,2],"Lavender":[3,2],"Berries":[4,2],"Rose":[5,2],"Bulgarian Rose":[5,2],"Hibiscus":[6,2],"Pear":[0,3],"Apple":[1,3],"Lemon":[2,3],"Sicilian Lemon":[2,3],"Mineral":[3,3],"Marine Notes":[3,3],"Tea":[4,3],"Rooibos":[4,3],"Rooibos Tea":[4,3],"Vetiver":[5,3]},U="url(https://cdn.shopify.com/s/files/1/0843/5797/2119/files/yaf-notes-own.webp?v=1)";/* second strip (5 cells, YAF's own photos) and free photos (CC0 / public domain) for the notes his photos do not show: [file, size, position] */
var F="https://cdn.shopify.com/s/files/1/0843/5797/2119/files/",W={"Tonka":0,"Tonka Bean":0,"Pepper":1,"Black Pepper":1,"Brown Sugar":2,"Violet":3,"Cedar":4,"Cedarwood":4},X={"Patchouli":["patchouli.jpg","170%","50% 60%"],"Musk":["musk.jpg","cover","50% 50%"],"White Musk":["musk.jpg","cover","50% 50%"],"Ambergris (Ambroxan)":["ambergris.jpg","cover","50% 50%"],"Ambergris":["ambergris.jpg","cover","50% 50%"],"Birch":["birch.jpg","cover","50% 50%"],"Chestnut":["chestnut.jpg","cover","50% 60%"],"Rum":["rum.jpg","cover","50% 50%"]};
return function(n){if(n in W)return["url("+F+"yaf-notes-own2.webp?v=2)","500% 100%",W[n]*25+"% 0%"];if(X[n])return["url("+F+"yaf-note-"+X[n][0]+"?v=2&width=300)",X[n][1],X[n][2]];var c=M[n];return c?[U,"700% 400%",(c[0]*100/6).toFixed(3)+"% "+(c[1]*100/3).toFixed(3)+"%"]:null}})();
document.addEventListener("DOMContentLoaded",function(){
/* scent page on phones: the photo is cropped to its two bottles so the name, notes and sizes fit the first screen.
   [height of the crop, its position %], measured per photo (width = 300) */
(function(){var K={"tornado":[253,42],"dominance":[250,41],"desert-tonka":[290,31],"royal-valley":[290,28],"vanilla-addiction":[250,46],"white-whisper":[245,58],"rose-queen":[281,37],"pink-cloud":[243,52],"caramel-veil":[251,46],"horizon":[246,46],"fresh-mode":[258,60],"honey-noir":[267,43],"green-escape":[290,32],"vanguard":[246,52],"bare-elegance":[270,49],"sand-amber":[278,38],"fruit-mirage":[282,44],"clean-linen":[287,32],"orange-sky":[290,26],"sugar-roma":[234,48],"maverick":[251,41],"loud-luxe":[256,45],"cold-suede":[275,41],"hibijad":[255,44],"don-black":[264,41],"ginger-pop":[271,41],"lavender-knight":[290,34],"addicted-to-you":[225,56],"silk-paradox":[238,40],"sweet-crime":[248,47],"dark-apple":[259,43],"soft-cashmere":[290,24],"sarai":[213,51],"moon-pudding":[251,45],"pear-spark":[290,36],"tofan":[232,46],"sicrocco":[261,41],"sugar-palm":[269,36],"berry-girl":[230,51],"luna-myst":[290,24],"azure-island":[290,31],"far-lands":[261,47],"gilded-oud":[252,48],"winners-elixir":[222,51],"golden-tale":[254,48],"warm-tea":[264,42],"legacy":[260,46],"obsidian":[290,39],"ghaya":[241,45],"faros":[290,39],"chic":[259,56],"nectar":[244,40]},pm=document.getElementById("pm");if(!pm)return;
function fit(){var g=document.getElementById("galWrap"),m=document.getElementById("galMain");if(!g||!m||g._u===m.src)return;g._u=m.src;var v=null;for(var i in window.SHOP||{}){var p=SHOP[i];if(p.img&&K[p.h]&&m.src.split("?")[0].split("/").pop()===p.img.split("?")[0].split("/").pop()){v=K[p.h];break}}g.classList.toggle("fitc",!!v);if(v){g.style.setProperty("--ch",v[0]);g.style.setProperty("--cy",v[1]+"%");g.style.setProperty("--bgi","url(\""+m.src+"\")")}}
new MutationObserver(function(){fit();var n=pm.querySelector(".nrow");if(n&&!n._f&&window.__yafNotes){n._f=1;__yafNotes()}}).observe(pm,{childList:true,subtree:true,attributes:true,attributeFilter:["src"]});fit()})();
/* v44: first screen. Scents come from the admin site (shop metafield yaf.home) through window.YAF_HOME */
(function(){var root=document.getElementById("yh"),H=(window.YAF_HOME||{}).slides||[];if(!root||!H.length||typeof P==="undefined")return;
const AR=document.documentElement.dir==="rtl",$=i=>document.getElementById(i),calm=matchMedia("(prefers-reduced-motion:reduce)").matches,stage=$("yhStage"),pics=$("yhPics"),row=$("yhRow"),pick=$("yhPick"),go1=$("yhGo"),sp=$("yhSpray");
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
function go(i){i=(i+S.length)%S.length;if(busy||i===cur||state!=="open")return;root.classList.remove("notes");const a=im[cur],b=im[i];loadAll();if(!b.complete||!b.naturalWidth){b.addEventListener("load",()=>go(i),{once:true});return}
 cur=i;bars(i);row.classList.add("off");setTimeout(()=>{fill(i);row.classList.remove("off")},200);if(calm){a.className="";b.className="on";return}
 busy=true;b.className="in";setTimeout(()=>{a.className="";b.className="on";busy=false},1100);
 const w=stage.clientWidth,h=stage.clientHeight,[x0,y0]=nozzle(),far=Math.hypot(w,h)*.7,Q=[];if(sp.width!==w||sp.height!==h){sp.width=w;sp.height=h}sp.getContext("2d").setTransform(1,0,0,1,0,0);
 for(let k=0;k<20;k++)Q.push({m:1,t:-.5+(Math.random()-.5)*1.6,d:far*(.25+Math.random()*.75),r:34+Math.random()*70,b:Math.random()*220,l:800+Math.random()*400,a:.6+Math.random()*.4});
 for(let k=0;k<70;k++)Q.push({t:-.45+(Math.random()-.5)*1.5,d:far*(.15+Math.random()*.9),r:1.6+Math.random()*1.8,b:Math.random()*280,l:700+Math.random()*600,a:.7+Math.random()*.3,c:col()});spray(Q,1600,x0,y0,w,h)}
function set(i){cur=i;im.forEach((x,k)=>x.className=k===i?"on":"");bars(i);fill(i)}
bt.forEach((b,i)=>b.onclick=()=>go(i));
let px=null,py=0;
stage.addEventListener("pointerdown",e=>{if(state==="open"){px=e.clientX;py=e.clientY}});
stage.addEventListener("pointerup",e=>{if(px===null)return;const d=e.clientX-px,v=e.clientY-py;px=null;if(Math.abs(d)<12&&Math.abs(v)<12){soft(e);return}if(Math.abs(d)>30&&Math.abs(d)>Math.abs(v))go(cur+(d<0?-1:1)*rtl)});
for(const n of["pointercancel","pointerleave"])stage.addEventListener(n,()=>{px=null});
/* reading or about to press: give the visitor time */
let ht=0;const hold=ms=>{root.classList.add("hold");clearTimeout(ht);ht=setTimeout(()=>root.classList.remove("hold"),ms)};$("yhIn").addEventListener("pointerdown",()=>hold(7000));
/* a tap on the photo: a soft puff under the finger and the scent's three notes; the photo waits. Another tap, or the next photo, puts them away. Nothing opens */
const nt=document.createElement("div");nt.className="yh-nt notr";nt.setAttribute("aria-hidden","true");stage.appendChild(nt);let nh=0,rt=0;
const NT=n=>AR&&typeof NOTE==="object"&&NOTE&&NOTE[n]||n;
function away(){clearTimeout(nh);root.classList.remove("notes")}
function icons(k){const t=document.createElement("div");t.className="nrow big";t.style.cssText="position:absolute;visibility:hidden;pointer-events:none";t.innerHTML=k.map(n=>"<span>"+__YB.icon(n)+"</span>").join("");document.body.appendChild(t);const o=[...t.children].map(e=>{const i=e.firstChild;if(i.tagName==="I"){const c=getComputedStyle(i);i.style.backgroundImage=c.backgroundImage;i.style.backgroundSize=c.backgroundSize}else i.loading="eager";return i.outerHTML});t.remove();return o}
function soft(e){if(root.classList.contains("notes")){away();root.classList.remove("hold");return}hold(6500);/* tapped while the photo is changing: wait for the new photo */if(busy){const n=(e.n||0)+1,x={clientX:e.clientX,clientY:e.clientY,n};clearTimeout(rt);if(n<25)rt=setTimeout(()=>soft(x),200);return}const p=P.find(x=>x.id===S[cur].id),k=(p&&p.key||"").split("·").map(x=>x.trim()).filter(Boolean).slice(0,3);
 if(k.length&&!busy&&window.__YB){const ic=icons(k);nt.innerHTML=k.map((n,i)=>`<div>${ic[i]}<em>${NT(n)}</em></div>`).join("");window.__yafNotes&&__yafNotes();nt.offsetWidth;root.classList.add("notes");clearTimeout(nh);nh=setTimeout(away,6200)}
 if(busy||calm)return;const g=stage.getBoundingClientRect(),w=stage.clientWidth,h=stage.clientHeight,Q=[];sp.width=w;sp.height=h;
 for(let i=0;i<5;i++)Q.push({m:1,a:.55,t:-1.57+(Math.random()-.5)*2.2,d:16+Math.random()*34,r:18+Math.random()*20,b:Math.random()*90,l:800+Math.random()*300});
 for(let i=0;i<22;i++)Q.push({a:.85,t:-1.57+(Math.random()-.5)*2.6,d:18+Math.random()*62,r:1.2+Math.random()*1.3,b:Math.random()*140,l:750+Math.random()*450,c:col()});spray(Q,1300,e.clientX-g.left,e.clientY-g.top,w,h)}
let wt=0;const next=()=>{clearTimeout(wt);if(state==="open"&&!busy&&vis())go(cur+1);else wt=setTimeout(next,900)};
pick.addEventListener("animationend",next);if(calm)setInterval(()=>{if(vis())go(cur+1)},6500);

function start(){if(seen)return;seen=true;(window.requestIdleCallback||setTimeout)(loadAll,{timeout:1500});state="open";set(0)}
/* the chat button would sit on the hero buttons, so it waits until they scroll away */
if("IntersectionObserver"in window)new IntersectionObserver(e=>document.documentElement.classList.toggle("yh-top",e[e.length-1].isIntersecting&&innerWidth<860),{rootMargin:"0px 0px -70px"}).observe(go1);
if(!im[0].getAttribute("src"))im[0].src=S[0].img;
if("IntersectionObserver"in window)new IntersectionObserver((e,o)=>{if(e.some(x=>x.isIntersecting)){o.disconnect();start()}}).observe(stage);else start();
})();
/* v44: the chat bot behind the gold button. Order status and scent requests go to the site-bot function */
(function(){var B=window.__YB,box=document.getElementById("ybot");if(!B||!box)return;
const AR=document.documentElement.dir==="rtl",$=i=>document.getElementById(i),API="https://lxjxlgxoqrdxssdpwlug.supabase.co/functions/v1/site-bot",L=(a,e)=>AR?a:e,esc=s=>String(s).replace(/[&<>"']/g,c=>"&#"+c.charCodeAt(0)+";"),num=s=>AR?String(s).replace(/\d/g,x=>"٠١٢٣٤٥٦٧٨٩"[x]):String(s);
const C=window.YAF_CFG||{},FB="https://m.me/"+(C.fb||"61586612447384"),IG="https://ig.me/m/"+(C.ig||"yaf_perfume"),TT="https://www.tiktok.com/@"+(C.tt||"yaf_perfume");
const say=h=>B.say("bot",h),me=t=>B.say("me",esc(t)),ops=a=>'<div class="yb-ops">'+a.map(([k,t,v])=>`<button type="button" data-yb="${k}"${v?` data-v="${esc(v)}"`:""}>${t}</button>`).join("")+"</div>",
people=()=>`<div class="yb-ops"><a href="${FB}" target="_blank" rel="noopener">Messenger</a><a href="${IG}" target="_blank" rel="noopener">Instagram</a><a href="${TT}" target="_blank" rel="noopener">TikTok</a></div>`;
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

/* the phone's Back button closes what is open (scent, bag, search, menu, contact, chat) instead of leaving the page */
(function(){var ids=["pm","bag","sr","mnav","cbub"],$=function(i){return document.getElementById(i)},mine=!!(history.state&&history.state.yafov),skip=0,user=0,at=location.href,y=0;
/* stay where the shopper was, some pages jump to the top on Back */
function stay(){[0,60,160].forEach(function(t){setTimeout(function(){if(!open()&&Math.abs(scrollY-y)>2)window.scrollTo({top:y,left:0,behavior:"instant"})},t)})}
function open(){var pp=document.body.dataset.page==="product",yb=$("ybot");return ids.some(function(i){var e=$(i);return e&&!(pp&&i==="pm")&&e.classList.contains("on")})||!!(yb&&!yb.inert)}
function shut(){var yb=$("ybot"),pp=document.body.dataset.page==="product";if(yb&&!yb.inert&&window.YBOT&&YBOT.close)YBOT.close();
 if(pp){["bag","sr","mnav"].forEach(function(i){var e=$(i);e&&e.classList.remove("on")});$("shade")&&$("shade").classList.remove("on")}else window.__YB&&__YB.close()}
function look(){if(open()){if(!mine&&location.hash.indexOf("#p-")!==0){try{history.scrollRestoration="manual";history.pushState({yafov:1},"",location.href);history.scrollRestoration="auto";mine=true;at=location.href;y=scrollY}catch(e){}}return}
 /* closed by hand: take our step back out, so one press of Back still leaves the page */
 if(mine&&Date.now()-user<900&&history.state&&history.state.yafov){mine=false;skip=1;history.back()}}
document.addEventListener("click",function(e){var t=e.target;if(t&&t.closest&&t.closest("#shade,[data-close],#ybot [data-x],#cbtn"))user=Date.now()},true);
document.addEventListener("keydown",function(e){if(e.key==="Escape")user=Date.now()},true);
/* a tap outside the chat only closes it: the tap does not also press what is under it. Scrolling keeps it open */
document.addEventListener("click",function(e){var yb=$("ybot"),t=e.target;if(!yb||yb.inert||!t||!t.closest||t.closest("#ybot,#cbtn")||ids.some(function(i){var x=$(i);return x&&!(i==="pm"&&document.body.dataset.page==="product")&&x.classList.contains("on")}))return;
 e.preventDefault();e.stopImmediatePropagation();user=Date.now();window.YBOT&&YBOT.close()},true);
window.addEventListener("popstate",function(e){setTimeout(function(){try{history.scrollRestoration="auto"}catch(x){}},1500);if(skip){skip=0;e.stopImmediatePropagation();stay();return}
 var was=mine;mine=!!(history.state&&history.state.yafov);if(mine)at=location.href;if(!was||mine||location.href!==at)return;/* a link moved the page: not a Back */
 if(open()){e.stopImmediatePropagation();shut();stay()}else history.back()},true);
function on(){var o=new MutationObserver(look);ids.concat("ybot").forEach(function(i){var e=$(i);e&&o.observe(e,{attributes:true,attributeFilter:["class","inert"]})})}
if(document.readyState==="complete")on();else window.addEventListener("load",on)})();
