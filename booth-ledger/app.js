/* Booth ledger, tester build.
   Same screens as the No. 45 inventory artifact, backed by Supabase.
   Needs window.BOOTH_CONFIG (config.js), supabase-js v2 and jsPDF loaded first. */
(() => {
const CFG = window.BOOTH_CONFIG || {};
const root = document.getElementById('booth-app');
if (!root) return;
root.classList.add('ba');
const APP = CFG.appName || 'Booth ledger';

if (!window.supabase || !CFG.supabaseUrl || !CFG.supabaseKey || /YOUR-/.test(CFG.supabaseUrl + CFG.supabaseKey)) {
  root.innerHTML = '<div class="band"><p class="note">This app isn\'t connected yet. Put your Supabase project URL and publishable key in config.js.</p></div>';
  return;
}
const sb = window.supabase.createClient(CFG.supabaseUrl, CFG.supabaseKey, {
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false }
});

/* ---------- markup ---------- */
root.innerHTML = `
<div class="loading" id="s-load">Loading…</div>

<section id="s-auth" hidden>
  <header class="band top"><h1>${esc(APP)}</h1><p class="sub">Tester sign in. Your inventory is private to your account.</p></header>
  <main class="band">
    <div class="bar" id="authtabs"><button class="chip on" data-a="in">Sign in</button><button class="chip" data-a="up">Create account</button></div>
    <form class="form one" id="authform" novalidate>
      <label>Email<input type="email" id="a-email" autocomplete="email" inputmode="email" required></label>
      <label>Password<input type="password" id="a-pw" autocomplete="current-password" minlength="8" required><span class="hint" id="a-pwhint" hidden>At least 8 characters.</span></label>
      <p class="hint" id="a-uphint" hidden>Use the email you gave for the tester list. Accounts only work for emails on that list.</p>
      <p class="flag" id="a-err" hidden></p>
      <div class="bar"><button class="pri" id="a-go">Sign in</button><button type="button" class="link" id="a-forgot">Forgot password?</button></div>
    </form>
    <form class="form one" id="resetform" hidden novalidate>
      <h2>Reset your password</h2>
      <label>Email<input type="email" id="r-email" autocomplete="email" inputmode="email" required></label>
      <div class="bar"><button type="button" id="r-send">Email me a code</button></div>
      <label>Code from the email<input id="r-code" inputmode="numeric" autocomplete="one-time-code" maxlength="10"></label>
      <label>New password<input type="password" id="r-pw" autocomplete="new-password" minlength="8"></label>
      <p class="flag" id="r-err" hidden></p>
      <div class="bar"><button class="pri" id="r-go">Set new password</button><button type="button" class="link" id="r-back">Back to sign in</button></div>
    </form>
  </main>
</section>

<section id="s-setup" hidden>
  <header class="band top"><h1>Set up your stores</h1><p class="sub">Add each place you sell. You can change these any time on the Stores tab.</p></header>
  <main class="band">
    <p class="note">Rent and commission feed your monthly numbers. The booth number prints on tags. The item prefix starts each item number, so 12-0001 is the first item in booth 12. For Facebook Marketplace or anywhere without tags, untick "Prints tags".</p>
    <div id="setupslot"></div>
    <div class="bar" style="margin-top:24px"><button class="pri" id="setupdone" disabled>Done, take me to my items</button></div>
  </main>
</section>

<section id="s-app" hidden>
<header class="band top">
  <h1>${esc(APP)}</h1>
  <p class="sub">Every item gets a photo, a number and a price. Tags print from the same list.</p>
  <div class="bar" id="locs" style="margin:16px 0 0"></div>
  <div class="stats" id="stats"></div>
</header>
<nav id="nav">
  <a href="#items" data-v="items">Items</a>
  <a href="#add" data-v="add">Add item</a>
  <a href="#tags" data-v="tags">Print tags</a>
  <a href="#sales" data-v="sales">Sales</a>
  <a href="#expenses" data-v="expenses">Expenses</a>
  <a href="#stores" data-v="stores">Stores</a>
</nav>
<main class="band">
  <p class="note" id="status" hidden></p>

  <section id="v-items">
    <div class="bar"><input id="q" type="search" placeholder="Search number or description" style="max-width:320px"></div>
    <div class="bar" id="chips"></div>
    <div class="note" id="auditbar"></div>
    <div class="grid" id="grid"></div>
    <p class="hint" id="empty" hidden></p>
  </section>

  <section id="v-add" hidden>
    <h2 id="formtitle">Add an item</h2>
    <form class="form" id="form">
      <div class="full photo">
        <div class="ph" id="prev">No photo</div>
        <div style="flex:1;display:grid;gap:8px">
          <span style="font-size:14px;font-weight:500">Photo</span>
          <div class="bar" style="margin:0">
            <button type="button" id="pick-cam">Take photo</button>
            <button type="button" id="pick-file">Choose from files</button>
          </div>
          <input type="file" id="file-cam" accept="image/*" capture="environment" hidden>
          <input type="file" id="file" accept="image/*" hidden>
          <span class="hint">Use the camera, or pick a photo already on your phone or computer.</span>
        </div>
      </div>
      <label class="full" id="codewrap" hidden>Item number<input id="f-code" maxlength="20" autocomplete="off"><span class="hint">Change this to match a tag that's already on the shelf. It needs a number in it.</span></label>
      <label class="full">Description<input id="f-desc" maxlength="120" placeholder="Green Depression glass sherbet, set of 2" required></label>
      <label>Store<select id="f-loc"></select><span class="hint">Tags print with this store's booth number.</span></label>
      <label>Category<select id="f-cat"><option>Vintage</option><option>Books</option><option>Ephemera</option><option>Apothecary</option><option>Jewelry</option><option>Handmade</option><option>Other</option></select></label>
      <label>Quantity<input id="f-qty" type="number" min="1" step="1" value="1" inputmode="numeric"><span class="hint">For identical pieces at one price, like 13 ornaments. One tag prints for each.</span></label>
      <label>Tag type<select id="f-tagtype"><option value="sticker">Sticker label</option><option value="hang">Hang tag</option></select></label>
      <label>Purchase price (each)<input id="f-cost" type="number" step="0.01" min="0" inputmode="decimal"><span class="hint">Only you see this. Never printed on tags.</span></label>
      <label>Lowest I'd take<input id="f-floor" type="number" step="0.01" min="0" inputmode="decimal"><span class="hint">Tag price fills in as this ÷ 0.9</span></label>
      <label>Tag price<input id="f-price" type="number" step="0.01" min="0" inputmode="decimal" required><span class="hint" id="disc"></span></label>
      <label class="check full" style="font-weight:400"><input type="checkbox" id="f-round"> Round the filled-in tag price up to a whole dollar</label>
      <label>Spot in booth<input id="f-spot" placeholder="Baker's rack, top shelf"></label>
      <label class="full">Notes<input id="f-notes" placeholder="Where I got it, condition, maker's mark"></label>
      <label class="check full"><input type="checkbox" id="f-need" checked> Needs a tag printed</label>
      <div class="full" id="statusbox" hidden>
        <p class="hint" id="soldcount" style="margin:0 0 8px"></p>
        <div class="form" style="max-width:none">
          <label>Status<select id="f-status"><option value="stock">In booth</option><option value="sold">Sold</option><option value="missing">Missing</option><option value="pulled">Pulled from booth</option></select></label>
          <label>Sold for<input id="f-sold" type="number" step="0.01" min="0" inputmode="decimal"></label>
          <label>Sale date<input id="f-solddate" type="date"></label>
        </div>
      </div>
      <p class="flag full" id="ferr" hidden></p>
      <div class="full bar">
        <button class="pri" type="submit" id="save">Save item</button>
        <button type="button" id="cancel">Clear</button>
        <button type="button" class="warn" id="del" hidden>Delete</button>
      </div>
    </form>
  </section>

  <section id="v-tags" hidden>
    <h2>Print tags</h2>
    <div class="bar">
      <button class="chip on" data-t="sticker">Sticker labels (Avery 5160)</button>
      <button class="chip" data-t="hang">Cardstock tags (print and cut)</button>
    </div>
    <details class="note" id="tagdesign">
      <summary style="cursor:pointer;font-weight:500">Tag layout</summary>
      <p class="hint" style="margin:8px 0 12px">Changes save on their own and apply to both sticker labels and cardstock tags. The preview shows the tag type picked above.</p>
      <div class="form" style="max-width:none">
        <label>Top line<select id="t-header">
          <option value="booth">Booth number with the word "Booth"</option>
          <option value="number">Booth number only</option>
          <option value="store">Store short name</option>
          <option value="custom">My own text</option>
          <option value="none">Nothing</option>
        </select></label>
        <label>Top line goes on the<select id="t-side"><option value="left">Left (item number on the right)</option><option value="right">Right (item number on the left)</option></select></label>
        <label id="t-customwrap">Your text<input id="t-custom" maxlength="24" placeholder="Fletcher Creek Finds"></label>
        <label>Bottom line<input id="t-footer" maxlength="30" placeholder="Optional, like a shop name or @handle"></label>
        <label>Font<select id="t-font">
          <option value="default">Standard (as before)</option>
          <option value="helvetica">Clean</option>
          <option value="times">Serif</option>
          <option value="courier">Typewriter</option>
        </select></label>
        <label>Price size<select id="t-price"><option value="regular">Regular</option><option value="big">Big</option></select></label>
        <div style="display:grid;gap:6px;align-content:end">
          <label class="check"><input type="checkbox" id="t-code"> Show item number</label>
          <label class="check"><input type="checkbox" id="t-desc"> Show description</label>
          <label class="check"><input type="checkbox" id="t-cents"> Always show cents ($8.00)</label>
        </div>
        <p class="flag full" id="t-codewarn" hidden>Without the item number, the mall's sales report can't be matched to your items.</p>
        <div class="full"><span class="hint">Preview</span><canvas id="t-prev" style="display:block;margin-top:6px;background:#fff;border:1px solid var(--line);border-radius:6px;max-width:100%"></canvas></div>
      </div>
    </details>
    <label class="hint" id="skipwrap" style="display:grid;gap:4px;max-width:320px;margin-bottom:14px">Skip labels already used on the sheet
      <input type="number" id="skip" min="0" max="29" value="0">
    </label>
    <div class="list" id="taglist"></div>
    <div class="bar" style="margin-top:14px">
      <button class="pri" id="mkpdf">Download tag PDF</button>
      <button id="marktagged" hidden>Mark these as tagged</button>
    </div>
    <p class="hint">Print at 100% scale (turn off "fit to page"). For cardstock, set the printer paper type to cardstock or heavy paper, cut on the dotted lines and punch the circle for string. Cardstock tags list every item waiting for a tag.</p>
  </section>

  <section id="v-sales" hidden>
    <h2>Sales</h2>
    <label style="display:grid;gap:4px;max-width:760px;font-weight:500">Item numbers from the mall's sales report
      <textarea id="paste" placeholder="12-0012 18&#10;S7-0031&#10;7 12.50"></textarea>
      <span class="hint">One line per piece sold, from any store or Marketplace. Add the sale price after the number if you have it. Plain numbers like 7 work too. If 3 ornaments from the same item sold, put its number on 3 lines.</span>
    </label>
    <div class="bar" style="margin-top:10px"><button class="pri" id="marksold">Mark sold</button></div>
    <div id="pasteout"></div>
    <div class="bar" style="margin-top:24px">
      <label style="display:grid;gap:4px;font-size:14px;font-weight:500">Month<input type="month" id="month"></label>
      <button id="csv" style="align-self:end">Export all items (CSV)</button>
    </div>
    <div class="scroll"><table class="stack" id="soldtbl"></table></div>
  </section>

  <section id="v-expenses" hidden>
    <h2>Expenses</h2>
    <p class="hint" style="margin-top:-6px">Rent is counted automatically each month from the Stores tab, so there's no need to log it here. Item purchase prices go on the item itself.</p>
    <div class="xt" id="xtot"></div>
    <form class="form" id="xform">
      <label>Date<input type="date" id="x-date" required></label>
      <label>Amount<input type="number" id="x-amt" step="0.01" min="0" inputmode="decimal" required></label>
      <label class="full">What it was for<input id="x-desc" maxlength="80" placeholder="40 fruit crates from Marketplace" required></label>
      <label>Type<select id="x-cat"><option>Booth setup</option><option>Supplies</option><option>Other</option></select><span class="hint">Supplies: tags, labels, bags, tape</span></label>
      <div class="full bar"><button class="pri" type="submit" id="x-save">Add expense</button></div>
    </form>
    <div class="scroll" style="margin-top:20px"><table class="stack" id="xtbl"></table></div>
  </section>

  <section id="v-stores" hidden>
    <h2>Stores</h2>
    <p class="hint" style="margin-top:-6px">Rent and commission feed the monthly numbers. Leave a booth number blank until you know it, and tags will print the store's short name instead. Changing a prefix only affects items you add after the change.</p>
    <div id="storeslot"></div>
    <h2 style="margin-top:36px">Item numbers</h2>
    <p class="hint" style="margin-top:-6px">Each store's prefix goes in front, from the table above. These settings only change items you add from now on. To change one existing item's number, open the item.</p>
    <form class="form" id="numform">
      <label>Next number<input id="u-next" type="number" min="1" step="1" inputmode="numeric"><span class="hint" id="u-nexthint"></span></label>
      <label>Digits<select id="u-digits"><option value="3">3 (062)</option><option value="4">4 (0062)</option><option value="5">5 (00062)</option><option value="0">No padding (62)</option></select></label>
      <label>Between prefix and number<select id="u-sep"><option value="-">Dash (78-0062)</option><option value=".">Dot (78.0062)</option><option value="">Nothing (780062)</option></select></label>
      <p class="full hint" id="u-preview" style="margin:0"></p>
      <div class="full bar"><button class="pri" type="submit" id="u-save">Save numbering</button></div>
    </form>
    <h2 style="margin-top:36px">Account</h2>
    <p id="whoami" class="hint"></p>
    <div class="bar"><button id="signout">Sign out</button></div>
  </section>
</main>
</section>

<div hidden id="stash"><div id="storeed">
  <div class="scroll"><table class="stack stores" id="sttbl"></table></div>
  <div class="bar" style="margin-top:10px" id="stsavebar" hidden><button class="pri" id="stsave">Save changes</button></div>
  <h2 style="margin-top:28px" id="addsthead">Add a store</h2>
  <form class="form" id="stform">
    <label class="full">Store name<input id="n-name" maxlength="80" placeholder="Ole Rusty Bucket, Odessa" required></label>
    <label>Short name<input id="n-short" maxlength="24" placeholder="Rusty Bucket"><span class="hint">For buttons and for tags when there's no booth number.</span></label>
    <label>Booth number<input id="n-booth" maxlength="10" placeholder="45"></label>
    <label>Rent a month<input id="n-rent" type="number" step="0.01" min="0" inputmode="decimal" placeholder="0"></label>
    <label>Commission %<input id="n-comm" type="number" step="0.1" min="0" max="100" inputmode="decimal" placeholder="0"></label>
    <label>Item prefix<input id="n-prefix" maxlength="8" placeholder="Booth number"><span class="hint">Leave blank to use the booth number.</span></label>
    <label class="check" style="align-self:end"><input type="checkbox" id="n-tags" checked> Prints tags</label>
    <div class="full bar"><button class="pri" type="submit" id="n-add">Add store</button><button type="button" id="n-mkt">Add Facebook Marketplace</button></div>
  </form>
</div></div>
<div id="toast" role="status"></div>`;

/* ---------- helpers ---------- */
function esc(v){return String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))}
const $=s=>root.querySelector(s), $$=s=>[...root.querySelectorAll(s)];
const today=()=>{const d=new Date();return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')};
const money=n=>(Number(n)<0?'-':'')+'$'+Math.abs(Number(n)||0).toFixed(2).replace(/\.00$/,'');
const num=v=>v===''||v==null?null:Number(v);
const errMsg=e=>e?.message||e?.error_description||String(e);

let user=null,stores=[],items=[],expenses=[],vstate={next_item_no:1,audit_active:false,audit_started_at:0};
let curLoc='all',filter='stock',q='',editing=null,photoBlob=null,priceTouched=false,tagType='sticker',lastPrinted=[],delArmed=false,xArmed=null,stArmed=null,lastLoad=0,authMode='in';
const urls={},wanted=new Set();let filling=false;

const S=id=>stores.find(s=>s.id===id);
const L=id=>S(id)||{name:'Unknown store',short_name:'Unknown',booth:'',rent:0,commission:0,prints_tags:true,prefix:''};
const shortOf=s=>s.short_name||s.name;
const locOf=i=>i.store_id;
const inLoc=i=>curLoc==='all'||locOf(i)===curLoc;
const prefixFor=id=>{const s=L(id);return (s.prefix||s.booth||'').trim()};
const rentNow=()=>curLoc==='all'?stores.reduce((a,s)=>a+(+s.rent||0),0):(+L(curLoc).rent||0);
const commOf=(i,p)=>Math.round(p*(+L(locOf(i)).commission||0))/100;
const boothOf=i=>L(locOf(i)).booth||'';
const byId=id=>items.find(i=>i.id===id);
const stLabel={stock:'In booth',sold:'Sold',missing:'Missing',pulled:'Pulled'};
const qtyOf=i=>Math.max(1,parseInt(i.qty)||1);
const salesOf=i=>Array.isArray(i.sales)&&i.sales.length?i.sales:(i.status==='sold'?[{date:i.sold_date,price:i.sold_price??i.price}]:[]);
const leftOf=i=>i.status==='stock'?Math.max(0,qtyOf(i)-salesOf(i).length):0;
const salesIn=m=>items.filter(inLoc).flatMap(i=>salesOf(i).filter(s=>(s.date||'').startsWith(m)).map(s=>({i,s})));
const costOf=i=>i.cost==null?null:Number(i.cost);
const P=i=>Number(i.price)||0;

const toast=m=>{const t=$('#toast');t.textContent=m;t.classList.add('show');clearTimeout(toast.h);toast.h=setTimeout(()=>t.classList.remove('show'),2600)};
const status=m=>{const s=$('#status');s.hidden=!m;s.textContent=m||''};

function screen(name){['load','auth','setup','app'].forEach(k=>$('#s-'+k).hidden=k!==name)}

/* photos live in a private bucket, so the app asks for short-lived signed links */
function thumb(i,cls){
  const p=i.photo_path;if(!p)return `<div class="${cls}">No photo</div>`;
  const c=urls[p];if(c&&c.exp>Date.now())return `<img class="${cls}" src="${esc(c.u)}" alt="" loading="lazy">`;
  wanted.add(p);return `<div class="${cls}" data-ph="${esc(p)}"></div>`;
}
async function fillUrls(){
  if(filling||!wanted.size)return;filling=true;
  const paths=[...wanted];wanted.clear();
  try{
    for(let k=0;k<paths.length;k+=100){
      const {data}=await sb.storage.from('photos').createSignedUrls(paths.slice(k,k+100),21600);
      (data||[]).forEach(d=>{if(d.signedUrl&&d.path)urls[d.path]={u:d.signedUrl,exp:Date.now()+21000e3}});
    }
  }catch{}
  filling=false;
  $$('[data-ph]').forEach(el=>{const c=urls[el.dataset.ph];if(!c)return;const img=document.createElement('img');img.className=el.className;img.id=el.id;img.src=c.u;img.alt='';img.loading='lazy';el.replaceWith(img)});
  if(wanted.size)fillUrls();
}

/* ---------- data ---------- */
async function fetchAll(table,order){
  let out=[],from=0;
  for(;;){
    const {data,error}=await sb.from(table).select('*').order(order).range(from,from+999);
    if(error)throw error;out=out.concat(data);if(data.length<1000)break;from+=1000;
  }
  return out;
}
async function loadAll(){
  const [st,it,ex,vs]=await Promise.all([fetchAll('stores','created_at'),fetchAll('items','item_no'),fetchAll('expenses','date'),sb.from('vendor_state').select('*').maybeSingle()]);
  if(vs.error)throw vs.error;
  stores=st;items=it;expenses=ex;vstate=vs.data||{next_item_no:1,audit_active:false,audit_started_at:0};lastLoad=Date.now();
  if(curLoc!=='all'&&!S(curLoc))curLoc='all';
}
async function updItem(id,patch){
  const {data,error}=await sb.from('items').update(patch).eq('id',id).select().single();
  if(error)throw error;const k=items.findIndex(x=>x.id===id);if(k>-1)items[k]=data;else items.push(data);return data;
}
async function updItems(ids,patch){
  if(!ids.length)return;
  const {data,error}=await sb.from('items').update(patch).in('id',ids).select();
  if(error)throw error;data.forEach(d=>{const k=items.findIndex(x=>x.id===d.id);if(k>-1)items[k]=d});
}
async function setState(patch){
  let r=await sb.from('vendor_state').update(patch).eq('user_id',user.id).select().maybeSingle();
  if(!r.error&&!r.data)r=await sb.from('vendor_state').insert({user_id:user.id,...patch}).select().single();
  if(r.error)throw r.error;vstate=r.data;
}

/* ---------- views ---------- */
const VIEWS=['items','add','tags','sales','expenses','stores'];
function show(){
  if($('#s-app').hidden)return;
  const v=VIEWS.includes(location.hash.slice(1))?location.hash.slice(1):'items';
  VIEWS.forEach(k=>$('#v-'+k).hidden=k!==v);
  $$('#nav a').forEach(a=>a.classList.toggle('on',a.dataset.v===v));
  if(v==='stores')$('#storeslot').appendChild($('#storeed'));
}

function renderLocs(){
  $('#locs').hidden=stores.length<2;
  $('#locs').innerHTML=[['all','All'],...stores.map(s=>[s.id,shortOf(s)])].map(([k,l])=>`<button class="chip${curLoc===k?' on':''}" data-loc="${esc(k)}">${esc(l)}</button>`).join('');
}
function renderStats(){
  renderLocs();
  const stock=items.filter(i=>i.status==='stock'&&inLoc(i));
  const ym=today().slice(0,7),rent=rentNow();
  const sold=salesIn(ym);
  const sp=r=>r.s.price??P(r.i);
  const soldSum=sold.reduce((a,r)=>a+Number(sp(r)),0);
  const comm=sold.reduce((a,r)=>a+commOf(r.i,sp(r)),0);
  const pct=rent?Math.max(0,Math.min(100,Math.round((soldSum-comm)/rent*100))):100;
  const xm=curLoc==='all'?expFor(ym):0;
  const profit=soldSum-comm-sold.reduce((a,r)=>a+(costOf(r.i)||0),0)-rent-xm;
  const noTags=curLoc!=='all'&&!L(curLoc).prints_tags;
  const where=noTags?'listed':'in the booth'+(curLoc==='all'&&stores.length>1?'s':'');
  $('#stats').innerHTML=`<div class="stat"><b>${stock.reduce((a,i)=>a+leftOf(i),0)}</b><span>pieces ${where}</span></div>
  <div class="stat"><b>${money(stock.reduce((a,i)=>a+P(i)*leftOf(i),0))}</b><span>value at tag price</span></div>
  <div class="stat"><b>${money(soldSum)}</b><span>sold this month${rent?`, ${pct}% of ${money(rent)} rent${comm?' after commission':''}`:''}</span>${rent?`<div class="meter"><i style="width:${pct}%"></i></div>`:''}</div>
  <div class="stat"><b>${money(profit)}</b><span>profit this month after items${comm?', commission':''}${rent?', rent':''}${xm?' and expenses':''}</span></div>
  <div class="stat"><b>${stock.filter(i=>i.needs_tag&&L(locOf(i)).prints_tags).length}</b><span>waiting on tags</span></div>`;
}
function expFor(ym){return expenses.filter(e=>(e.date||'').startsWith(ym)).reduce((a,e)=>a+(Number(e.amount)||0),0)}
function renderExpenses(){
  const ym=today().slice(0,7),all=expenses.reduce((a,e)=>a+(Number(e.amount)||0),0),setup=expenses.filter(e=>e.category==='Booth setup').reduce((a,e)=>a+(Number(e.amount)||0),0);
  $('#xtot').innerHTML=`<div><b>${money(expFor(ym))}</b><span>spent this month</span></div><div><b>${money(setup)}</b><span>booth setup, all time</span></div><div><b>${money(all)}</b><span>all expenses, all time</span></div>`;
  const list=[...expenses].sort((a,b)=>(b.date||'').localeCompare(a.date||''));
  $('#xtbl').innerHTML=`<thead><tr><th>Date</th><th>What</th><th>Type</th><th class="n">Amount</th><th></th></tr></thead><tbody>`+
    (list.map(e=>`<tr><td data-l="Date">${esc(e.date)}</td><td data-l="What">${esc(e.description)}</td><td data-l="Type">${esc(e.category)}</td><td class="n" data-l="Amount">${money(e.amount)}</td><td><button class="warn chip" data-x="${esc(e.id)}">${xArmed===e.id?'Tap again':'Remove'}</button></td></tr>`).join('')||'<tr><td colspan="5" class="hint">No expenses logged yet.</td></tr>')+'</tbody>';
}

function seen(i){return vstate.audit_active&&(Number(i.last_seen)||0)>=(Number(vstate.audit_started_at)||0)}
function renderItems(){
  const audit=vstate.audit_active;
  const chips=[['stock','In booth'],['needtag','Needs tag'],...(audit?[['unseen','Not checked']]:[]),['sold','Sold'],['missing','Missing'],['pulled','Pulled'],['all','All']];
  if(!audit&&filter==='unseen')filter='stock';
  $('#chips').innerHTML=chips.map(([k,l])=>`<button class="chip${filter===k?' on':''}" data-f="${k}">${l}</button>`).join('');
  const s=q.trim().toLowerCase();
  const list=items.filter(inLoc).filter(i=>filter==='all'||(filter==='needtag'?i.status==='stock'&&i.needs_tag:filter==='unseen'?i.status==='stock'&&!seen(i):i.status===filter))
    .filter(i=>!s||(i.item_code||'').toLowerCase().includes(s)||(i.description||'').toLowerCase().includes(s)||(i.category||'').toLowerCase().includes(s))
    .sort((a,b)=>b.item_no-a.item_no);
  $('#grid').innerHTML=list.map(i=>`<button class="card${seen(i)?' seen':''}" data-id="${esc(i.id)}">${thumb(i,'ph')}<div class="tx"><div class="id"><span>${esc(i.item_code)}</span><span class="badge ${esc(i.status)}">${qtyOf(i)>1&&i.status==='stock'?leftOf(i)+' of '+qtyOf(i)+' left':stLabel[i.status]||''}</span></div><div>${esc(i.description)}</div>${curLoc==='all'&&stores.length>1?`<div class="lc">${esc(shortOf(L(locOf(i))))}</div>`:''}<div class="pr">${money(i.price)}</div></div></button>`).join('');
  $('#empty').hidden=list.length>0;
  $('#empty').textContent=items.length?'Nothing matches.':'No items yet. Use Add item to photograph your first piece.';
  const stock=items.filter(i=>i.status==='stock'&&inLoc(i));
  $('#auditbar').innerHTML=audit
    ?`<b>Booth check in progress.</b> Tap each item you can see in the booth. ${stock.filter(seen).length} of ${stock.length} checked.<div class="bar" style="margin:10px 0 0"><button id="a-miss" class="warn">Mark ${stock.filter(i=>!seen(i)).length} unchecked as missing</button><button id="a-end">End check</button></div>`
    :`<div class="bar" style="margin:0;justify-content:space-between"><span class="hint">Walk the booth with your phone and tick off what's there to catch theft.</span><button id="a-start">Start booth check</button></div>`;
}

function renderTags(){
  $$('#v-tags .chip').forEach(b=>b.classList.toggle('on',b.dataset.t===tagType));
  $('#skipwrap').hidden=tagType!=='sticker';
  const list=items.filter(i=>i.status==='stock'&&inLoc(i)&&L(locOf(i)).prints_tags&&i.needs_tag&&(tagType==='hang'||(i.tag_type||'sticker')===tagType)).sort((a,b)=>a.item_no-b.item_no);
  $('#taglist').innerHTML=list.length?list.map(i=>`<label><input type="checkbox" checked value="${esc(i.id)}">${thumb(i,'ph')}<span style="flex:1">${esc(i.item_code)} · ${esc(i.description)}${leftOf(i)>1?` <b>×${leftOf(i)}</b>`:''}</span><b>${money(i.price)}</b></label>`).join('')
    :`<label class="hint">No ${tagType==='sticker'?'sticker':'hang'} tags waiting.</label>`;
  $('#mkpdf').disabled=!list.length;
  drawPreview();
}

function flagFor(i,s){if(s==null||!P(i))return'';return Number(s)<P(i)*0.9-0.005?`<span class="flag">Below the 10% discount. Possible tag swap.</span>`:''}
function renderSales(){
  const m=$('#month').value||today().slice(0,7);
  const sold=salesIn(m).sort((a,b)=>(a.s.date||'').localeCompare(b.s.date||''));
  const sp=r=>Number(r.s.price??P(r.i));
  const tot=sold.reduce((a,r)=>a+sp(r),0);
  const paid=sold.reduce((a,r)=>a+(costOf(r.i)||0),0),xm=curLoc==='all'?expFor(m):0,RENT=rentNow();
  const comm=sold.reduce((a,r)=>a+commOf(r.i,sp(r)),0);
  const pc=r=>{const c=costOf(r.i);return `<td class="n" data-l="Paid">${c==null?'':money(c)}</td><td class="n" data-l="Profit">${c==null?'':money(sp(r)-c-commOf(r.i,sp(r)))}</td>`};
  $('#soldtbl').innerHTML=`<thead><tr><th>Item</th><th>Description</th><th class="n">Tag</th><th class="n">Sold</th><th class="n">Paid</th><th class="n">Profit</th><th>Date</th><th>Check</th></tr></thead><tbody>`+
    (sold.map(r=>`<tr><td data-l="Item">${esc(r.i.item_code)}</td><td data-l="Description">${esc(r.i.description)}${curLoc==='all'&&stores.length>1?` <span class="hint">· ${esc(shortOf(L(locOf(r.i))))}</span>`:''}</td><td class="n" data-l="Tag">${money(r.i.price)}</td><td class="n" data-l="Sold">${money(sp(r))}</td>${pc(r)}<td data-l="Date">${esc(r.s.date)}</td><td data-l="Check">${flagFor(r.i,r.s.price)}</td></tr>`).join('')||`<tr><td colspan="8" class="hint">No sales recorded for this month.</td></tr>`)+
    `</tbody><tfoot><tr><th colspan="3">Total, ${sold.length} items</th><th class="n" data-l="Sold">${money(tot)}</th><th class="n" data-l="Paid">${money(paid)}</th><th class="n" data-l="Profit">${money(tot-paid)}</th><th colspan="2" data-l="Net">${money(tot-comm-paid-xm-RENT)} after items${comm?', commission':''}${xm?', expenses':''}${RENT?' and rent':''}</th></tr></tfoot>`;
}

function renderStores(){
  const editingNow=document.activeElement?.closest?.('#sttbl');
  if(!editingNow){
    $('#sttbl').innerHTML=stores.length?'<thead><tr><th>Store</th><th>Short name</th><th>Booth</th><th>Prefix</th><th class="n">Rent a month</th><th class="n">Commission %</th><th>Tags</th><th></th></tr></thead><tbody>'+
      stores.map(s=>{const n=items.filter(i=>i.store_id===s.id).length;return `<tr>
        <td data-l="Store"><input data-s="${esc(s.id)}" data-f="name" value="${esc(s.name)}" maxlength="80"></td>
        <td data-l="Short name"><input data-s="${esc(s.id)}" data-f="short_name" value="${esc(s.short_name)}" maxlength="24"></td>
        <td data-l="Booth"><input data-s="${esc(s.id)}" data-f="booth" value="${esc(s.booth)}" maxlength="10"></td>
        <td data-l="Prefix"><input data-s="${esc(s.id)}" data-f="prefix" value="${esc(s.prefix)}" maxlength="8"></td>
        <td class="n" data-l="Rent"><input data-s="${esc(s.id)}" data-f="rent" type="number" step="0.01" min="0" inputmode="decimal" value="${esc(s.rent)}"></td>
        <td class="n" data-l="Commission %"><input data-s="${esc(s.id)}" data-f="commission" type="number" step="0.1" min="0" max="100" inputmode="decimal" value="${esc(s.commission)}"></td>
        <td class="tg" data-l="Prints tags"><input type="checkbox" data-s="${esc(s.id)}" data-f="prints_tags" ${s.prints_tags?'checked':''} aria-label="Prints tags"></td>
        <td><button class="warn chip" data-rm="${esc(s.id)}" ${n?`title="${n} items"`:''}>${stArmed===s.id?'Tap again':'Remove'}</button></td></tr>`}).join('')+'</tbody>'
      :'<tbody><tr><td class="hint">No stores yet. Add your first one below.</td></tr></tbody>';
  }
  $('#stsavebar').hidden=!stores.length;
  $('#addsthead').textContent=stores.length?'Add another store':'Add a store';
  $('#setupdone').disabled=!stores.length;
}

function fillLocSelect(){
  const sel=$('#f-loc'),v=sel.value;
  sel.innerHTML=stores.map(s=>`<option value="${esc(s.id)}">${esc(s.name)}</option>`).join('');
  sel.value=S(v)?v:(curLoc!=='all'?curLoc:(stores[0]?.id||''));
}

function render(){
  if(!$('#s-app').hidden){renderStats();renderItems();renderTags();renderSales();renderExpenses()}
  renderStores();fillNumForm();
  if(!editing)fillLocSelect();
  setTimeout(fillUrls,0);
}

/* ---------- auth ---------- */
function setAuthMode(m){
  authMode=m;
  $$('#authtabs .chip').forEach(b=>b.classList.toggle('on',b.dataset.a===m));
  $('#a-go').textContent=m==='in'?'Sign in':'Create account';
  $('#a-pw').autocomplete=m==='in'?'current-password':'new-password';
  $('#a-pwhint').hidden=m==='in';$('#a-uphint').hidden=m==='in';$('#a-forgot').hidden=m!=='in';$('#a-err').hidden=true;
}
function authErr(el,e){
  const m=errMsg(e);let t=m;
  if(/database error saving new user|not_on_tester_list/i.test(m))t='That email isn\'t on the tester list yet. Ask whoever invited you to add it.';
  else if(/invalid login credentials/i.test(m))t='That email and password don\'t match. Check for typos, or reset your password.';
  else if(/already registered|already exists/i.test(m))t='There\'s already an account for that email. Use Sign in instead.';
  else if(/email not confirmed/i.test(m))t='This account still needs its email confirmed. Turn off "Confirm email" in Supabase or confirm from the email.';
  else if(/signups not allowed/i.test(m))t='New accounts are switched off in Supabase. Turn "Allow new users to sign up" back on.';
  else if(/rate limit/i.test(m))t='Too many tries. Wait a few minutes and try again.';
  el.hidden=false;el.textContent=t;
}
$('#authtabs').addEventListener('click',e=>{const b=e.target.closest('[data-a]');if(b)setAuthMode(b.dataset.a)});
$('#authform').addEventListener('submit',async e=>{
  e.preventDefault();const err=$('#a-err');err.hidden=true;
  const email=$('#a-email').value.trim().toLowerCase(),password=$('#a-pw').value;
  if(!email||!password){err.hidden=false;err.textContent='Enter your email and a password.';return}
  if(authMode==='up'&&password.length<8){err.hidden=false;err.textContent='Use at least 8 characters for the password.';return}
  $('#a-go').disabled=true;
  try{
    const r=authMode==='in'?await sb.auth.signInWithPassword({email,password}):await sb.auth.signUp({email,password});
    if(r.error)throw r.error;
    if(!r.data.session){err.hidden=false;err.textContent='Account made. Check your email to confirm it, then sign in.';}
  }catch(x){authErr(err,x)}
  $('#a-go').disabled=false;
});
$('#a-forgot').addEventListener('click',()=>{$('#authform').hidden=true;$('#authtabs').hidden=true;$('#resetform').hidden=false;$('#r-email').value=$('#a-email').value;$('#r-err').hidden=true});
$('#r-back').addEventListener('click',()=>{$('#authform').hidden=false;$('#authtabs').hidden=false;$('#resetform').hidden=true});
$('#r-send').addEventListener('click',async()=>{
  const err=$('#r-err'),email=$('#r-email').value.trim().toLowerCase();err.hidden=true;
  if(!email){err.hidden=false;err.textContent='Enter your email first.';return}
  $('#r-send').disabled=true;
  const {error}=await sb.auth.signInWithOtp({email,options:{shouldCreateUser:false}});
  $('#r-send').disabled=false;
  if(error)authErr(err,error);else{toast('Code sent. Check your email.');$('#r-code').focus()}
});
$('#resetform').addEventListener('submit',async e=>{
  e.preventDefault();const err=$('#r-err');err.hidden=true;
  const email=$('#r-email').value.trim().toLowerCase(),token=$('#r-code').value.trim(),pw=$('#r-pw').value;
  if(!email||!token){err.hidden=false;err.textContent='Enter your email and the code from the email.';return}
  if(pw.length<8){err.hidden=false;err.textContent='Use at least 8 characters for the new password.';return}
  $('#r-go').disabled=true;
  try{
    const v=await sb.auth.verifyOtp({email,token,type:'email'});if(v.error)throw v.error;
    const u=await sb.auth.updateUser({password:pw});if(u.error)throw u.error;
    toast('Password updated');$('#resetform').hidden=true;$('#authform').hidden=false;$('#authtabs').hidden=false;
  }catch(x){authErr(err,x)}
  $('#r-go').disabled=false;
});
$('#signout').addEventListener('click',async()=>{await sb.auth.signOut()});

async function enter(session){
  user=session?.user||null;
  if(!user){stores=[];items=[];expenses=[];screen('auth');setAuthMode('in');return}
  screen('load');
  try{await loadAll()}catch(x){
    screen('auth');const err=$('#a-err');err.hidden=false;
    err.textContent=/permission|row-level|denied/i.test(errMsg(x))?'Your account is no longer on the tester list.':'Could not load your inventory: '+errMsg(x);
    return;
  }
  $('#whoami').textContent='Signed in as '+(user.email||'');
  fillTagForm();
  resetForm();
  if(!stores.length){$('#setupslot').appendChild($('#storeed'));screen('setup');render();return}
  screen('app');show();render();
}
$('#setupdone').addEventListener('click',()=>{if(!stores.length)return;screen('app');location.hash='add';show();resetForm();render()});

/* ---------- stores ---------- */
$('#stform').addEventListener('submit',async e=>{
  e.preventDefault();
  const name=$('#n-name').value.trim();if(!name){toast('Give the store a name');return}
  const booth=$('#n-booth').value.trim();
  const row={name,short_name:$('#n-short').value.trim()||name.split(',')[0].slice(0,24),booth,
    prefix:($('#n-prefix').value.trim()||booth||name.replace(/[^A-Za-z]/g,'').slice(0,1).toUpperCase()),
    rent:num($('#n-rent').value)||0,commission:num($('#n-comm').value)||0,prints_tags:$('#n-tags').checked};
  await addStore(row);
});
$('#n-mkt').addEventListener('click',()=>addStore({name:'Facebook Marketplace',short_name:'Marketplace',booth:'',prefix:'M',rent:0,commission:0,prints_tags:false}));
async function addStore(row){
  $('#n-add').disabled=true;
  const {data,error}=await sb.from('stores').insert(row).select().single();
  $('#n-add').disabled=false;
  if(error){toast('Could not add: '+errMsg(error));return}
  stores.push(data);$('#stform').reset();$('#n-tags').checked=true;toast('Added '+shortOf(data));render();
}
$('#stsave').addEventListener('click',async()=>{
  const next={};
  $$('#sttbl [data-s]').forEach(x=>{const id=x.dataset.s,f=x.dataset.f;(next[id]||(next[id]={}));next[id][f]=f==='prints_tags'?x.checked:(f==='rent'||f==='commission')?(num(x.value)||0):x.value.trim()});
  $('#stsave').disabled=true;
  try{
    for(const [id,p] of Object.entries(next)){
      if(!p.name){toast('Every store needs a name');continue}
      const s=S(id);if(!s)continue;
      if(Object.keys(p).every(k=>String(p[k])===String(s[k])))continue;
      const {data,error}=await sb.from('stores').update(p).eq('id',id).select().single();
      if(error)throw error;Object.assign(s,data);
    }
    toast('Stores saved');document.activeElement?.blur?.();render();
  }catch(x){toast('Could not save: '+errMsg(x))}
  $('#stsave').disabled=false;
});
$('#sttbl').addEventListener('click',async e=>{
  const b=e.target.closest('[data-rm]');if(!b)return;const id=b.dataset.rm;
  const n=items.filter(i=>i.store_id===id).length;
  if(n){toast(`Move or delete its ${n} item${n>1?'s':''} first`);return}
  if(stArmed!==id){stArmed=id;renderStores();return}
  stArmed=null;
  const {error}=await sb.from('stores').delete().eq('id',id);
  if(error){toast('Could not remove: '+errMsg(error));return}
  stores=stores.filter(s=>s.id!==id);if(curLoc===id)curLoc='all';toast('Store removed');render();
});

/* ---------- expenses ---------- */
$('#x-date').value=today();
$('#xform').addEventListener('submit',async e=>{
  e.preventDefault();const amount=num($('#x-amt').value),description=$('#x-desc').value.trim();
  if(amount==null||!description)return;
  $('#x-save').disabled=true;
  const {data,error}=await sb.from('expenses').insert({date:$('#x-date').value||today(),description,category:$('#x-cat').value,amount}).select().single();
  if(error)toast('Could not save: '+errMsg(error));else{expenses.push(data);$('#x-amt').value='';$('#x-desc').value='';toast('Expense added');render()}
  $('#x-save').disabled=false;
});
$('#xtbl').addEventListener('click',async e=>{
  const b=e.target.closest('[data-x]');if(!b)return;const id=b.dataset.x;
  if(xArmed!==id){xArmed=id;renderExpenses();return}
  xArmed=null;
  const {error}=await sb.from('expenses').delete().eq('id',id);
  if(error)toast('Could not remove: '+errMsg(error));else{expenses=expenses.filter(x=>x.id!==id);toast('Removed');render()}
});

/* ---------- add / edit form ---------- */
function resetForm(){
  editing=null;photoBlob=null;priceTouched=false;delArmed=false;$('#form').reset();$('#f-need').checked=true;$('#f-round').checked=roundUp();$('#codewrap').hidden=true;
  fillLocSelect();$('#f-loc').value=curLoc!=='all'&&S(curLoc)?curLoc:(stores[0]?.id||'');
  $('#prev').outerHTML='<div class="ph" id="prev">No photo</div>';
  $('#formtitle').textContent='Add an item';$('#statusbox').hidden=true;$('#del').hidden=true;$('#del').textContent='Delete';$('#ferr').hidden=true;$('#cancel').textContent='Clear';$('#disc').textContent='';
}
function editItem(id){
  const i=byId(id);if(!i)return;resetForm();editing=id;priceTouched=true;
  $('#formtitle').textContent='Edit '+i.item_code;$('#codewrap').hidden=false;$('#f-code').value=i.item_code||'';
  $('#f-desc').value=i.description||'';$('#f-cat').value=i.category||'Vintage';$('#f-tagtype').value=i.tag_type||'sticker';
  $('#f-cost').value=i.cost??'';$('#f-floor').value=i.floor??'';$('#f-price').value=i.price??'';$('#f-spot').value=i.spot||'';$('#f-notes').value=i.notes||'';
  $('#f-qty').value=qtyOf(i);$('#f-loc').value=locOf(i);
  $('#soldcount').textContent=qtyOf(i)>1?`${salesOf(i).length} of ${qtyOf(i)} sold. Record sales on the Sales tab.`:'';
  $('#f-need').checked=!!i.needs_tag;$('#f-status').value=i.status||'stock';$('#f-sold').value=i.sold_price??'';$('#f-solddate').value=i.sold_date||'';
  $('#statusbox').hidden=false;$('#del').hidden=false;$('#cancel').textContent='Cancel';
  if(i.photo_path){$('#prev').outerHTML=thumb(i,'ph').replace('class="ph"','class="ph" id="prev"');setTimeout(fillUrls,0)}
  updDisc();location.hash='add';
}
function updDisc(){const p=num($('#f-price').value);$('#disc').textContent=p?`Lowest after a 10% mall discount: ${money(Math.round(p*0.9*100)/100)}`:''}

async function shrink(file){
  const url=URL.createObjectURL(file);
  try{
    const img=await new Promise((res,rej)=>{const im=new Image();im.onload=()=>res(im);im.onerror=rej;im.src=url});
    const k=Math.min(1,1000/Math.max(img.naturalWidth,img.naturalHeight));
    const c=document.createElement('canvas');c.width=Math.round(img.naturalWidth*k);c.height=Math.round(img.naturalHeight*k);
    c.getContext('2d').drawImage(img,0,0,c.width,c.height);
    return await new Promise(r=>c.toBlob(r,'image/jpeg',0.82));
  }finally{URL.revokeObjectURL(url)}
}
const uuid=()=>crypto.randomUUID?crypto.randomUUID():Date.now().toString(36)+Math.random().toString(36).slice(2);

async function takePhoto(e){
  const f=e.target.files[0];e.target.value='';if(!f)return;
  try{photoBlob=await shrink(f);$('#prev').outerHTML=`<img id="prev" src="${URL.createObjectURL(photoBlob)}" alt="">`}catch{toast('Could not read that photo')}
}
$('#file').addEventListener('change',takePhoto);
$('#file-cam').addEventListener('change',takePhoto);
$('#pick-cam').addEventListener('click',()=>$('#file-cam').click());
$('#pick-file').addEventListener('click',()=>$('#file').click());
function fillPrice(){if(priceTouched)return;const f=num($('#f-floor').value);$('#f-price').value=f?(roundUp()?Math.ceil(f/0.9):Math.ceil(f/0.9*100-1e-6)/100):'';updDisc()}
$('#f-floor').addEventListener('input',fillPrice);
$('#f-round').addEventListener('change',async()=>{const on=$('#f-round').checked;fillPrice();try{await saveSettings({roundUp:on})}catch(x){toast(/tag_settings/.test(errMsg(x))?'Run the tag layout SQL in Supabase first':'Could not save: '+errMsg(x))}});
$('#f-price').addEventListener('input',()=>{priceTouched=true;updDisc()});
$('#cancel').addEventListener('click',()=>{const was=editing;resetForm();if(was)location.hash='items'});
$('#del').addEventListener('click',async()=>{
  if(!delArmed){delArmed=true;$('#del').textContent='Tap again to delete';return}
  const i=byId(editing);if(!i)return;
  const {error}=await sb.from('items').delete().eq('id',i.id);
  if(error){toast('Delete failed: '+errMsg(error));return}
  if(i.photo_path)sb.storage.from('photos').remove([i.photo_path]).catch(()=>{});
  items=items.filter(x=>x.id!==i.id);toast('Deleted '+i.item_code);resetForm();location.hash='items';render();
});
$('#form').addEventListener('submit',async e=>{
  e.preventDefault();const err=$('#ferr');err.hidden=true;
  const desc=$('#f-desc').value.trim(),price=num($('#f-price').value),loc=$('#f-loc').value;
  if(!desc||price==null||isNaN(price)){err.hidden=false;err.textContent='Add a description and a tag price first.';return}
  if(!S(loc)){err.hidden=false;err.textContent='Pick a store first. Add one on the Stores tab.';return}
  $('#save').disabled=true;
  let uploaded=null;
  try{
    const old=editing?byId(editing):null;
    let photo=old?.photo_path||null;
    if(photoBlob){
      uploaded=`${user.id}/${uuid()}.jpg`;
      const up=await sb.storage.from('photos').upload(uploaded,photoBlob,{contentType:'image/jpeg',upsert:false});
      if(up.error)throw up.error;photo=uploaded;
    }
    const qty=Math.max(1,parseInt($('#f-qty').value)||1);
    const data={store_id:loc,qty,description:desc,category:$('#f-cat').value,tag_type:$('#f-tagtype').value,cost:num($('#f-cost').value),floor:num($('#f-floor').value),price,spot:$('#f-spot').value.trim(),notes:$('#f-notes').value.trim(),needs_tag:$('#f-need').checked,photo_path:photo};
    if(old){
      const st=$('#f-status').value;
      if(locOf(old)!==loc&&L(loc).prints_tags)data.needs_tag=true;
      if(qty===1){
        const sd=$('#f-solddate').value||today(),spr=num($('#f-sold').value);
        Object.assign(data,{status:st,sold_price:st==='sold'?spr:null,sold_date:st==='sold'?sd:null,sales:st==='sold'?[{date:sd,price:spr??price}]:[]});
      }else{
        const n=salesOf(old).length;
        Object.assign(data,{status:st==='sold'&&n<qty?'stock':(st==='stock'&&n>=qty?'sold':st)});
      }
      const code=$('#f-code').value.trim();
      if(code&&code!==old.item_code){
        const d=code.match(/(\d+)(?!.*\d)/);if(!d)throw new Error('The item number needs a number in it, like 78-0062.');
        const n=parseInt(d[1],10),clash=items.find(x=>x.id!==old.id&&(x.item_no===n||x.item_code.toLowerCase()===code.toLowerCase()));
        if(clash)throw new Error(`${clash.item_code} already uses that number. Pick a different one.`);
        data.item_code=code;data.item_no=n;
      }
      await updItem(old.id,data);
      if(photoBlob&&old.photo_path&&old.photo_path!==photo)sb.storage.from('photos').remove([old.photo_path]).catch(()=>{});
      toast('Saved '+(data.item_code||old.item_code));resetForm();location.hash='items';
    }else{
      const r=await sb.rpc('next_item_no');if(r.error)throw r.error;
      const n=Number(r.data),code=fmtCode(prefixFor(loc),n);
      const ins=await sb.from('items').insert({...data,item_no:n,item_code:code,status:'stock',added:today(),sold_price:null,sold_date:null,sales:[],last_seen:0}).select().single();
      if(ins.error)throw ins.error;items.push(ins.data);
      toast('Saved as '+code+'. Ready for the next one.');resetForm();$('#f-desc').focus();
    }
    render();
  }catch(x){
    if(uploaded)sb.storage.from('photos').remove([uploaded]).catch(()=>{});
    err.hidden=false;err.textContent='Could not save: '+errMsg(x);
  }
  $('#save').disabled=false;
});

/* ---------- items view ---------- */
$('#q').addEventListener('input',e=>{q=e.target.value;renderItems();setTimeout(fillUrls,0)});
$('#chips').addEventListener('click',e=>{const b=e.target.closest('[data-f]');if(b){filter=b.dataset.f;renderItems();setTimeout(fillUrls,0)}});
$('#grid').addEventListener('click',async e=>{
  const c=e.target.closest('.card');if(!c)return;const i=byId(c.dataset.id);if(!i)return;
  if(vstate.audit_active&&i.status==='stock'){
    try{await updItem(i.id,{last_seen:seen(i)?0:Date.now()});renderItems();renderStats();setTimeout(fillUrls,0)}catch(x){toast('Could not update: '+errMsg(x))}
    return;
  }
  editItem(i.id);
});
$('#auditbar').addEventListener('click',async e=>{
  const t=e.target.id;if(!t)return;
  try{
    if(t==='a-start'){await setState({audit_active:true,audit_started_at:Date.now()});filter='unseen';toast('Booth check started')}
    if(t==='a-end'){await setState({audit_active:false})}
    if(t==='a-miss'){
      const miss=items.filter(i=>i.status==='stock'&&inLoc(i)&&!seen(i));
      await updItems(miss.map(i=>i.id),{status:'missing'});
      await setState({audit_active:false});
      toast(miss.length+' marked missing');filter='missing';
    }
    render();
  }catch(x){toast('Could not update: '+errMsg(x))}
});

/* ---------- files out (PDF, CSV) ---------- */
async function saveFile(blob,name){
  const file=typeof File==='function'?new File([blob],name,{type:blob.type}):null;
  if(file&&matchMedia('(pointer:coarse)').matches&&navigator.canShare&&navigator.canShare({files:[file]})){
    try{await navigator.share({files:[file],title:name});return true}catch(x){if(x.name==='AbortError')return false}
  }
  const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=name;document.body.appendChild(a);a.click();a.remove();
  setTimeout(()=>URL.revokeObjectURL(a.href),60000);return true;
}

/* ---------- tags ---------- */
$('#v-tags').addEventListener('click',e=>{const b=e.target.closest('[data-t]');if(b){tagType=b.dataset.t;$('#marktagged').hidden=true;renderTags();setTimeout(fillUrls,0)}});
/* tag layout: one set of drawing steps feeds both the preview and the PDF */
const TAGDEF={header:'booth',custom:'',footer:'',font:'default',price:'regular',code:true,desc:true,cents:false,side:'left'};
const tagSet=()=>({...TAGDEF,...(vstate.tag_settings||{})});
const settings=()=>vstate.tag_settings||{};
const numSet=()=>({digits:4,sep:'-',...(settings().num||{})});
const roundUp=()=>settings().roundUp!==false;
const fmtCode=(pre,n,ns=numSet())=>(pre?pre+ns.sep:'')+(+ns.digits?String(n).padStart(+ns.digits,'0'):String(n));
const maxNo=()=>items.reduce((m,i)=>Math.max(m,i.item_no||0),0);
const nextNo=()=>Math.max(Number(vstate.next_item_no)||1,maxNo()+1);
async function saveSettings(patch,extra={}){await setState({tag_settings:{...settings(),...patch},...extra})}
function tagOps(i,stick,t){
  const w=stick?2.625:2.5,h=stick?1:1.4,pad=stick?0.12:0.48,r=0.12,ops=[];
  const std=t.font==='default',F=std?'helvetica':t.font,HF=std?(stick?'helvetica':'courier'):t.font;
  const b=boothOf(i),sn=shortOf(L(locOf(i)));
  let hdr='';
  if(t.header==='booth')hdr=b?(stick?'BOOTH ':'No. ')+b:(stick?sn.toUpperCase():sn);
  else if(t.header==='number')hdr=b||sn;
  else if(t.header==='store')hdr=sn;
  else if(t.header==='custom')hdr=t.custom||'';
  const code=t.code?'#'+i.item_code:'';
  if(!stick){ops.push({k:'rect',x:0,y:0,w,h});ops.push({k:'circle',x:0.24,y:h/2,r:0.125})}
  const R=t.side==='right',hx=R?w-r:pad,cx=R?pad:w-r,ha=R?'right':undefined,ca=R?undefined:'right';
  if(stick){
    if(hdr)ops.push({k:'text',s:hdr,x:hx,y:0.2,f:HF,st:'bold',sz:8,al:ha,wrap:w-pad-r-(code?0.85:0),max:1});
    if(code)ops.push({k:'text',s:code,x:cx,y:0.2,f:HF,st:'bold',sz:8,al:ca});
  }else{
    if(hdr)ops.push({k:'text',s:hdr,x:hx,y:0.26,f:HF,st:'bold',sz:12,al:ha,wrap:w-pad-r-(code?0.7:0),max:1});
    if(code)ops.push({k:'text',s:code,x:cx,y:0.25,f:HF,st:'normal',sz:7,al:ca});
    if(hdr||code)ops.push({k:'line',x1:pad,y1:0.33,x2:w-r,y2:0.33});
  }
  const top=!!(hdr||code);
  if(t.desc&&i.description)ops.push({k:'text',s:i.description,x:pad,y:stick?(top?0.4:0.24):(top?0.48:0.3),f:F,st:'normal',sz:8.5,wrap:w-pad-r,max:(stick?2:3)+(top?0:1)});
  const big=t.price==='big',psz=stick?(big?19:15):(big?21:17);
  ops.push({k:'text',s:t.cents?'$'+(Number(i.price)||0).toFixed(2):money(i.price),x:w-r,y:h-(stick?0.12:0.13),f:std&&!stick?'courier':F,st:'bold',sz:psz,al:'right'});
  if(t.footer)ops.push({k:'text',s:t.footer,x:pad,y:h-(stick?0.12:0.14),f:F,st:'normal',sz:7,wrap:(w-pad-r)*0.55,max:1});
  return {w,h,ops};
}
function drawPdf(doc,tag,ox,oy){
  doc.setTextColor(30);
  for(const o of tag.ops){
    if(o.k==='rect'){doc.setDrawColor(170);doc.setLineWidth(0.01);doc.setLineDashPattern([0.04,0.04],0);doc.rect(ox,oy,o.w,o.h);doc.setLineDashPattern([],0)}
    else if(o.k==='circle'){doc.setDrawColor(170);doc.setLineWidth(0.01);doc.circle(ox+o.x,oy+o.y,o.r)}
    else if(o.k==='line'){doc.setDrawColor(60);doc.setLineWidth(0.008);doc.line(ox+o.x1,oy+o.y1,ox+o.x2,oy+o.y2)}
    else{doc.setFont(o.f,o.st);doc.setFontSize(o.sz);const txt=o.wrap?doc.splitTextToSize(o.s,o.wrap).slice(0,o.max):o.s;doc.text(txt,ox+o.x,oy+o.y,o.al?{align:o.al}:undefined)}
  }
}
const CFONT={helvetica:'Helvetica, Arial, sans-serif',times:'"Times New Roman", Times, serif',courier:'"Courier New", Courier, monospace'};
function drawPreview(){
  const cv=$('#t-prev');if(!cv||$('#tagdesign').hidden)return;
  const stick=tagType==='sticker',t=readTagForm();
  const first=$$('#taglist input:checked').map(x=>byId(x.value)).find(Boolean);
  const st=stores.find(x=>x.prints_tags)||stores[0];
  const sample=first||{item_code:(st?prefixFor(st.id)+'-':'')+'0001',description:'Green Depression glass sherbet, set of 2',price:20,store_id:st?.id};
  const tag=tagOps(sample,stick,t),S=120,dpr=window.devicePixelRatio||1,m=0.08;
  cv.style.width=((tag.w+m*2)*S)+'px';cv.style.height=((tag.h+m*2)*S)+'px';
  cv.width=Math.round((tag.w+m*2)*S*dpr);cv.height=Math.round((tag.h+m*2)*S*dpr);
  const c=cv.getContext('2d');c.setTransform(dpr*S,0,0,dpr*S,m*S*dpr,m*S*dpr);
  c.fillStyle='#fff';c.fillRect(-m,-m,tag.w+m*2,tag.h+m*2);
  if(stick){c.strokeStyle='#ddd';c.lineWidth=0.01;c.beginPath();c.roundRect?c.roundRect(0,0,tag.w,tag.h,0.06):c.rect(0,0,tag.w,tag.h);c.stroke()}
  for(const o of tag.ops){
    if(o.k==='rect'){c.strokeStyle='#aaa';c.lineWidth=0.01;c.setLineDash([0.04,0.04]);c.strokeRect(0,0,o.w,o.h);c.setLineDash([])}
    else if(o.k==='circle'){c.strokeStyle='#aaa';c.lineWidth=0.01;c.beginPath();c.arc(o.x,o.y,o.r,0,Math.PI*2);c.stroke()}
    else if(o.k==='line'){c.strokeStyle='#3c3c3c';c.lineWidth=0.008;c.beginPath();c.moveTo(o.x1,o.y1);c.lineTo(o.x2,o.y2);c.stroke()}
    else{
      c.fillStyle='#1e1e1e';c.font=`${o.st==='bold'?'bold ':''}${o.sz/72}px ${CFONT[o.f]}`;c.textAlign=o.al||'left';c.textBaseline='alphabetic';
      let lines=[o.s];
      if(o.wrap){lines=[];let cur='';for(const word of String(o.s).split(/\s+/)){const tr=cur?cur+' '+word:word;if(c.measureText(tr).width>o.wrap&&cur){lines.push(cur);cur=word}else cur=tr}if(cur)lines.push(cur);lines=lines.slice(0,o.max)}
      lines.forEach((ln,k)=>c.fillText(ln,o.x,o.y+k*o.sz*1.15/72));
    }
  }
}
function readTagForm(){
  return {header:$('#t-header').value,custom:$('#t-custom').value.trim(),footer:$('#t-footer').value.trim(),font:$('#t-font').value,price:$('#t-price').value,code:$('#t-code').checked,desc:$('#t-desc').checked,cents:$('#t-cents').checked,side:$('#t-side').value};
}
function fillTagForm(){
  const t=tagSet();
  $('#t-header').value=t.header;$('#t-custom').value=t.custom;$('#t-footer').value=t.footer;$('#t-font').value=t.font;$('#t-price').value=t.price;$('#t-code').checked=t.code;$('#t-desc').checked=t.desc;$('#t-cents').checked=t.cents;$('#t-side').value=t.side;
  tagFormUi();
}
function tagFormUi(){const none=$('#t-header').value==='none';$('#t-customwrap').hidden=$('#t-header').value!=='custom';$('#t-side').closest('label').hidden=none;$('#t-codewarn').hidden=$('#t-code').checked;drawPreview()}
let tagSaveT=null;
$('#tagdesign').addEventListener('input',()=>{
  tagFormUi();clearTimeout(tagSaveT);
  tagSaveT=setTimeout(async()=>{
    try{await saveSettings(readTagForm());toast('Tag layout saved')}
    catch(x){toast(/tag_settings/.test(errMsg(x))?'Run the tag layout SQL in Supabase first':'Could not save layout: '+errMsg(x))}
  },700);
});
$('#tagdesign').addEventListener('toggle',drawPreview);
$('#taglist').addEventListener('change',drawPreview);

$('#mkpdf').addEventListener('click',async()=>{
  const ids=$$('#taglist input:checked').map(x=>x.value);const list=ids.map(byId).filter(Boolean);
  if(!list.length){toast('Tick at least one item');return}
  if(!window.jspdf){toast('The PDF maker did not load. Check your connection and reload.');return}
  const doc=new window.jspdf.jsPDF({unit:'in',format:'letter'});
  const stick=tagType==='sticker',per=stick?30:21,t=readTagForm();let idx=stick?Math.max(0,Math.min(29,parseInt($('#skip').value)||0)):0;
  const copies=list.flatMap(i=>Array(Math.max(1,leftOf(i))).fill(i));
  for(const i of copies){
    if(idx>=per){doc.addPage();idx=0}
    const c=idx%3,r=Math.floor(idx/3);
    const x=stick?0.1875+c*2.75:0.5+c*2.5,y=stick?0.5+r:0.5+r*1.4;
    drawPdf(doc,tagOps(i,stick,t),x,y);
    idx++;
  }
  const name=`${curLoc==='all'?'all-stores':shortOf(L(curLoc)).toLowerCase().replace(/[^a-z0-9]+/g,'-')}-${stick?'stickers':'cardstock-tags'}-${today()}.pdf`;
  if(await saveFile(doc.output('blob'),name)){lastPrinted=ids;$('#marktagged').hidden=false;$('#marktagged').textContent=`Mark these ${ids.length} as tagged`}
});
$('#marktagged').addEventListener('click',async()=>{
  try{await updItems(lastPrinted,{needs_tag:false});toast(lastPrinted.length+' marked as tagged');$('#marktagged').hidden=true;render()}catch(x){toast('Could not update: '+errMsg(x))}
});

/* ---------- sales ---------- */
$('#month').value=today().slice(0,7);
$('#month').addEventListener('change',renderSales);
$('#marksold').addEventListener('click',async()=>{
  const out=[],pend={};$('#marksold').disabled=true;
  for(const line of $('#paste').value.split('\n').map(l=>l.trim()).filter(Boolean)){
    const tok=line.replace(/^#/,'').split(/[\s,]+/).filter(Boolean),raw=tok[0]||'',pm=(tok[1]||'').replace(/^\$/,'');
    const sp=/^\d+(\.\d{1,2})?$/.test(pm)?Number(pm):null,d=raw.match(/(\d+)(?!.*\d)/);
    if(!d){out.push(`<li class="flag">Couldn't read "${esc(line)}"</li>`);continue}
    const i=items.find(x=>(x.item_code||'').toLowerCase()===raw.toLowerCase())||items.find(x=>x.item_no===parseInt(d[1],10)),label=i?i.item_code:raw;
    if(!i){out.push(`<li class="flag">${esc(label)} isn't in your inventory</li>`);continue}
    const cur=pend[i.id]||(pend[i.id]=[...salesOf(i)]),qty=qtyOf(i);
    if(cur.length>=qty){out.push(`<li class="flag">${esc(label)} ${esc(i.description)} is already marked sold${qty>1?' out':''}. Check the item number.</li>`);continue}
    try{
      const price=sp??P(i);cur.push({date:today(),price});
      const done=cur.length>=qty;
      await updItem(i.id,{sales:cur,status:done?'sold':'stock',sold_price:price,sold_date:today(),...(done?{needs_tag:false}:{})});
      const f=sp!=null&&sp<P(i)*0.9-0.005;
      out.push(`<li>${esc(label)} ${esc(i.description)} sold for ${money(price)}${qty>1?` (${qty-cur.length} of ${qty} left)`:''}${f?` <span class="flag">tagged at ${money(i.price)}, below the 10% limit. Check for a swapped tag.</span>`:''}</li>`);
    }catch(x){cur.pop();out.push(`<li class="flag">${esc(label)}: ${esc(errMsg(x))}</li>`)}
  }
  $('#pasteout').innerHTML=out.length?`<ul>${out.join('')}</ul>`:'';$('#paste').value='';$('#marksold').disabled=false;render();
});
$('#csv').addEventListener('click',async()=>{
  const cols=[['item_code','item'],['store','store'],['description','description'],['category','category'],['status','status'],['qty','qty'],['sold','sold'],['tag_type','tag type'],['cost','cost'],['floor','lowest'],['price','price'],['sold_price','sold price'],['sold_date','sold date'],['added','added'],['spot','spot'],['notes','notes']];
  const cell=v=>{const s=String(v??'');return /[",\n]/.test(s)?'"'+s.replace(/"/g,'""')+'"':s};
  const csv=[cols.map(c=>c[1]).join(','),...[...items].sort((a,b)=>a.item_no-b.item_no).map(i=>cols.map(([c])=>cell(c==='store'?L(locOf(i)).name:c==='qty'?qtyOf(i):c==='sold'?salesOf(i).length:i[c])).join(','))].join('\n');
  await saveFile(new Blob([csv],{type:'text/csv'}),`inventory-${today()}.csv`);
});

$('#locs').addEventListener('click',e=>{const b=e.target.closest('[data-loc]');if(!b)return;curLoc=b.dataset.loc;if(!editing)$('#f-loc').value=curLoc==='all'?(stores[0]?.id||''):curLoc;render()});

/* ---------- item numbering ---------- */
function fillNumForm(){
  if(document.activeElement?.closest?.('#numform'))return;
  const ns=numSet();$('#u-next').value=nextNo();$('#u-digits').value=String(ns.digits);$('#u-sep').value=ns.sep;numPreview();
}
function numPreview(){
  const n=parseInt($('#u-next').value,10)||nextNo(),ns={digits:+$('#u-digits').value,sep:$('#u-sep').value};
  const st=stores.find(x=>x.prints_tags)||stores[0];
  $('#u-preview').textContent='Next item will be '+fmtCode(st?prefixFor(st.id):'',Math.max(n,maxNo()+1),ns)+(st&&stores.length>1?' at '+shortOf(st):'')+'.';
  $('#u-nexthint').textContent=maxNo()?`Your highest number so far is ${maxNo()}, so this can't go lower than ${maxNo()+1}.`:'Start anywhere, like 500 to follow your old tags.';
}
$('#numform').addEventListener('input',numPreview);
$('#numform').addEventListener('submit',async e=>{
  e.preventDefault();const n=parseInt($('#u-next').value,10);
  if(!n||n<1){toast('Enter a starting number');return}
  if(n<=maxNo()){toast(`That's already used. Use ${maxNo()+1} or higher.`);return}
  $('#u-save').disabled=true;
  try{await saveSettings({num:{digits:+$('#u-digits').value,sep:$('#u-sep').value}},{next_item_no:n});document.activeElement?.blur?.();toast('Numbering saved');fillNumForm()}
  catch(x){toast(/tag_settings/.test(errMsg(x))?'Run the tag layout SQL in Supabase first':'Could not save: '+errMsg(x))}
  $('#u-save').disabled=false;
});

/* ---------- start ---------- */
window.addEventListener('hashchange',show);
document.addEventListener('visibilitychange',async()=>{
  if(document.visibilityState!=='visible'||!user||$('#s-app').hidden||Date.now()-lastLoad<30000)return;
  try{await loadAll();render()}catch{}
});
sb.auth.onAuthStateChange((ev,session)=>{
  if(ev==='SIGNED_IN'||ev==='SIGNED_OUT'||ev==='INITIAL_SESSION'){
    if(ev==='SIGNED_IN'&&user&&session?.user?.id===user.id)return;
    setTimeout(()=>enter(session),0);
  }
});
if(CFG.pwa!==false&&'serviceWorker' in navigator&&location.protocol==='https:'){
  window.addEventListener('load',()=>navigator.serviceWorker.register(CFG.swPath||'sw.js').catch(()=>{}));
}
})();
