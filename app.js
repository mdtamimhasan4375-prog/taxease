/* TaxEase Pro — front-end system. Accounts, bookings, documents and estimates
   live only in this browser (localStorage). Passwords are stored as salted
   SHA-256 hashes, never in plain text and never sent anywhere. */
const $=s=>document.querySelector(s),$$=s=>[...document.querySelectorAll(s)];
const LS={get(k,d){try{const v=localStorage.getItem('taxease_'+k);return v?JSON.parse(v):d}catch(e){return d}},set(k,v){localStorage.setItem('taxease_'+k,JSON.stringify(v))}};
const fmt=n=>'৳'+Math.round(n).toLocaleString('en-IN');
function toast(msg){let t=$('#toast');if(!t){t=document.createElement('div');t.id='toast';t.className='toast';document.body.appendChild(t)}t.textContent=msg;t.classList.add('show');clearTimeout(t._h);t._h=setTimeout(()=>t.classList.remove('show'),3400)}
async function hashPw(pw,salt){const s=salt+':'+pw;if(window.crypto&&crypto.subtle){const b=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s));return[...new Uint8Array(b)].map(x=>x.toString(16).padStart(2,'0')).join('')}let h=0;for(let i=0;i<s.length;i++){h=(h<<5)-h+s.charCodeAt(i);h|=0}return 'h'+Math.abs(h)}
const users=()=>LS.get('users',[]),session=()=>LS.get('session',null);
const me=()=>{const s=session();return s?users().find(u=>u.email===s):null};

/* ---------- shared chrome ---------- */
function initChrome(){
  if(LS.get('theme','light')==='dark')document.documentElement.dataset.theme='dark';
  const tb=$('#themeBtn');if(tb)tb.onclick=()=>{const d=document.documentElement.dataset.theme==='dark';document.documentElement.dataset.theme=d?'':'dark';LS.set('theme',d?'light':'dark');tb.textContent=d?'🌙 Dark':'☀️ Light'};
  if(tb&&document.documentElement.dataset.theme==='dark')tb.textContent='☀️ Light';
  const bg=$('#burger');if(bg)bg.onclick=()=>$('#mainnav').classList.toggle('open');
  const aa=$('#authArea'),u=me();
  if(aa)aa.innerHTML=u?`<a class="btn small" href="dashboard.html">👤 ${u.name.split(' ')[0]}</a> <button class="iconbtn" id="logoutBtn">Log out</button>`:`<a class="btn small ghost" href="login.html">Log in</a> <a class="btn small" href="signup.html">Sign up</a>`;
  const lo=$('#logoutBtn');if(lo)lo.onclick=()=>{LS.set('session',null);toast('You have been logged out. See you soon!');setTimeout(()=>location.href='index.html',700)};
  const yr=$('#year');if(yr)yr.textContent=new Date().getFullYear();
  const nf=$('#newsForm');if(nf)nf.onsubmit=e=>{e.preventDefault();const em=$('#newsEmail').value.trim();if(!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(em))return toast('Please enter a valid email address.');const list=LS.get('newsletter',[]);if(list.includes(em))return toast('You are already subscribed — thank you!');list.push(em);LS.set('newsletter',list);nf.reset();toast('Subscribed! Tax deadline reminders will land in your inbox.')};
  startCountdown();
}
function filingDeadline(){const now=new Date();let d=new Date(now.getFullYear(),10,30,23,59,59);if(d<now)d=new Date(now.getFullYear()+1,10,30,23,59,59);return d}
function startCountdown(){
  const els=$$('[data-countdown]');if(!els.length)return;
  const tick=()=>{let ms=filingDeadline()-new Date();const days=Math.floor(ms/864e5),hrs=Math.floor(ms/36e5)%24,min=Math.floor(ms/6e4)%60,sec=Math.floor(ms/1e3)%60;
    els.forEach(el=>{el.innerHTML=`<div><b>${days}</b>days</div><div><b>${hrs}</b>hours</div><div><b>${min}</b>minutes</div><div><b>${sec}</b>seconds</div>`});
    $$('[data-daysleft]').forEach(el=>el.textContent=days)};
  tick();setInterval(tick,1000);
}

/* ---------- Bangladesh income-tax engine (FY 2025–26 slabs) ---------- */
const THRESHOLDS={general:375000,women:425000,senior:425000,disabled:500000,fighter:525000};
const SLABS=[[300000,.05],[400000,.10],[500000,.15],[2000000,.20],[Infinity,.25]];
function computeTax(income,category,investment,tds){
  const free=THRESHOLDS[category]||375000;
  let rest=Math.max(0,income-free),tax=0;const rows=[];
  if(income>0)rows.push({band:'First '+fmt(free)+' (tax-free threshold)',amount:Math.min(income,free),rate:0,tax:0});
  for(const[width,rate]of SLABS){if(rest<=0)break;const amt=Math.min(rest,width);rows.push({band:'Next '+fmt(amt)+' @ '+(rate*100)+'%',amount:amt,rate,tax:amt*rate});tax+=amt*rate;rest-=amt}
  const rebate=Math.min(investment*.15,income*.03,1000000);
  let payable=Math.max(0,tax-rebate);
  if(income>free&&payable<5000)payable=5000; /* minimum tax */
  const due=payable-(tds||0);
  return{free,rows,grossTax:tax,rebate,payable,due,effective:income?payable/income*100:0,marginal:rows.length?rows[rows.length-1].rate*100:0};
}

/* ---------- home mini estimator ---------- */
function initHome(){
  const rng=$('#miniIncome'),out=$('#miniOut'),lbl=$('#miniLbl');if(!rng)return;
  const upd=()=>{const inc=+rng.value;lbl.textContent=fmt(inc)+' / year';const r=computeTax(inc,'general',0,0);
    out.innerHTML=inc<=375000?`<b style="color:var(--green)">No income tax due</b> — your income is within the ৳3,75,000 tax-free threshold. You may still need to file a return.`:`Estimated tax <b style="color:var(--green)">${fmt(r.payable)}</b> for the year (${r.effective.toFixed(1)}% effective rate), before investment rebate and TDS credit.`};
  rng.oninput=upd;upd();
}

/* ---------- calculator page ---------- */
function initCalculator(){
  const form=$('#calcForm');if(!form)return;
  const fields=['salary','business','rent','other','investment','tds'];
  const run=()=>{
    const v=id=>Math.max(0,+$('#c_'+id).value||0);
    const income=v('salary')+v('business')+v('rent')+v('other');
    const cat=$('#c_category').value,r=computeTax(income,cat,v('investment'),v('tds'));
    $('#r_income').textContent=fmt(income);
    $('#r_payable').textContent=fmt(r.payable);
    $('#r_due').innerHTML=r.due>0?`Still to pay after TDS: <b>${fmt(r.due)}</b>`:r.due<0?`Refund due to you: <b style="color:var(--green)">${fmt(-r.due)}</b>`:'Fully covered by TDS — nothing more to pay.';
    $('#r_meta').textContent=`Effective rate ${r.effective.toFixed(2)}% · Top slab ${r.marginal}% · Investment rebate ${fmt(r.rebate)}`;
    $('#r_rows').innerHTML=r.rows.map(x=>`<tr><td>${x.band}</td><td>${fmt(x.amount)}</td><td>${x.rate?fmt(x.tax):'—'}</td></tr>`).join('')+`<tr><td><b>Gross tax</b></td><td></td><td><b>${fmt(r.grossTax)}</b></td></tr><tr><td>Less: investment rebate</td><td></td><td>− ${fmt(r.rebate)}</td></tr><tr><td><b>Net tax payable</b></td><td></td><td><b>${fmt(r.payable)}</b></td></tr>`;
    return{income,cat,investment:v('investment'),tds:v('tds'),payable:r.payable,due:r.due,date:new Date().toISOString()};
  };
  form.addEventListener('input',run);run();
  $('#saveEstimate').onclick=()=>{const est=run();const list=LS.get('estimates',[]);list.unshift(est);LS.set('estimates',list.slice(0,12));toast('Estimate saved to your dashboard.')};
  $('#printEstimate').onclick=()=>window.print();
  $('#resetCalc').onclick=()=>{form.reset();run();toast('Calculator cleared.')};
}

/* ---------- services ---------- */
const SERVICES=[
 {id:'salary',icon:'💼',cat:'Individual',name:'Salary Earner Return',price:1499,old:2499,time:'24–48 hours',desc:'Complete e-return for job holders — salary certificate, house rent, provident fund and investment rebate handled end to end.',points:['e-Return filing + acknowledgement','Investment rebate maximised','TIN & PSR guidance']},
 {id:'freelancer',icon:'🌍',cat:'Individual',name:'Freelancer & Remittance Return',price:1999,old:2999,time:'2–3 days',desc:'For freelancers and remote workers receiving foreign income — bank certificates, encashment proof and exemption claims done right.',points:['Foreign income documentation','Bank certificate collection guide','Zero-tax return where eligible']},
 {id:'business',icon:'🏪',cat:'Business',name:'Proprietorship & SME Return',price:4999,old:7999,time:'3–5 days',desc:'Trade licence based business returns with profit & loss, balance sheet and asset statement prepared by a senior consultant.',points:['P&L + balance sheet','Asset & liability statement','Advance tax calculation']},
 {id:'company',icon:'🏢',cat:'Business',name:'Limited Company Compliance',price:14999,old:21999,time:'5–7 days',desc:'Company return, withholding (TDS/VDS) returns, RJSC annual filing coordination and audit support for private limited companies.',points:['Company tax return','Monthly TDS/VDS returns','Audit & assessment support']},
 {id:'tin',icon:'🪪',cat:'Individual',name:'e-TIN Registration & Correction',price:499,old:999,time:'Same day',desc:'New e-TIN registration, name/address correction and TIN certificate reissue with proper documentation.',points:['Same-day e-TIN','Correction & reissue','Guidance on PSR use']},
 {id:'vat',icon:'🧾',cat:'Business',name:'VAT (BIN) Registration & Mushak',price:3999,old:5999,time:'3–4 days',desc:'BIN registration, monthly Mushak 9.1 VAT return, Mushak 6.1/6.2 registers setup and VAT audit preparation.',points:['BIN registration','Monthly Mushak 9.1 filing','Register setup & training']},
 {id:'notice',icon:'⚖️',cat:'Advisory',name:'Tax Notice & Appeal Support',price:5999,old:8999,time:'Case based',desc:'Received a notice from the tax office? Our consultants draft replies, attend hearings and file appeals within deadline.',points:['Notice reply drafting','Hearing representation','Appeal & tribunal guidance']},
 {id:'planning',icon:'📈',cat:'Advisory',name:'Year-Round Tax Planning',price:9999,old:14999,time:'12 months',desc:'Quarterly reviews, investment planning for maximum rebate, advance tax scheduling and a dedicated consultant on call.',points:['Dedicated consultant','Quarterly planning calls','Deadline reminders all year']}];
function initServices(){
  const grid=$('#serviceGrid');if(!grid)return;
  const render=()=>{
    const q=($('#svcSearch').value||'').toLowerCase(),cat=$('#svcCat').value,sort=$('#svcSort').value;
    let list=SERVICES.filter(s=>(cat==='All'||s.cat===cat)&&(s.name+' '+s.desc).toLowerCase().includes(q));
    if(sort==='low')list.sort((a,b)=>a.price-b.price);if(sort==='high')list.sort((a,b)=>b.price-a.price);
    grid.innerHTML=list.length?list.map(s=>`<div class="card"><div class="icon">${s.icon}</div><span class="pill">${s.cat}</span> <span class="pill">⏱ ${s.time}</span><h3 style="margin-top:10px">${s.name}</h3><p class="muted">${s.desc}</p><ul>${s.points.map(p=>`<li>${p}</li>`).join('')}</ul><p><span class="price">${fmt(s.price)}</span> <s class="muted">${fmt(s.old)}</s></p><a class="btn" href="book.html?service=${s.id}">Book this service</a></div>`).join(''):'<p class="muted">No services match your search. Try another keyword.</p>';
    $('#svcCount').textContent=list.length+' of '+SERVICES.length+' services';
  };
  ['svcSearch','svcCat','svcSort'].forEach(id=>$('#'+id).addEventListener('input',render));render();
  $$('[data-plan]').forEach(b=>b.onclick=()=>{LS.set('chosenPlan',b.dataset.plan);toast(b.dataset.plan+' plan selected — complete your booking next.');setTimeout(()=>location.href='book.html?plan='+encodeURIComponent(b.dataset.plan),800)});
}

/* ---------- experts ---------- */
const EXPERTS=[
 {id:'rahim',name:'CA Md. Abdur Rahim',role:'Chartered Accountant',spec:'Company & Audit',city:'Dhaka',exp:16,rating:4.9,reviews:412,fee:2500,lang:'Bangla · English'},
 {id:'farhana',name:'Farhana Yasmin, FCA',role:'Tax Consultant',spec:'Salary & Individual',city:'Dhaka',exp:11,rating:4.9,reviews:368,fee:1500,lang:'Bangla · English'},
 {id:'tanvir',name:'Tanvir Ahmed, ITP',role:'Income Tax Practitioner',spec:'Freelancer & Remittance',city:'Chattogram',exp:8,rating:4.8,reviews:294,fee:1200,lang:'Bangla · English'},
 {id:'sharmin',name:'Sharmin Akter, ACCA',role:'VAT Specialist',spec:'VAT & Mushak',city:'Dhaka',exp:9,rating:4.8,reviews:241,fee:1800,lang:'Bangla · English'},
 {id:'kamrul',name:'Kamrul Hasan, ITP',role:'Income Tax Practitioner',spec:'SME & Proprietorship',city:'Khulna',exp:12,rating:4.7,reviews:203,fee:1300,lang:'Bangla'},
 {id:'nusrat',name:'Nusrat Jahan, CA',role:'Chartered Accountant',spec:'Company & Audit',city:'Dhaka',exp:13,rating:5.0,reviews:327,fee:2800,lang:'Bangla · English'},
 {id:'arif',name:'Arif Chowdhury, ITP',role:'Income Tax Practitioner',spec:'Salary & Individual',city:'Sylhet',exp:7,rating:4.7,reviews:176,fee:1000,lang:'Bangla · English'},
 {id:'mariam',name:'Mariam Sultana, FCA',role:'Tax Consultant',spec:'Notice & Appeal',city:'Dhaka',exp:18,rating:4.9,reviews:389,fee:3000,lang:'Bangla · English'},
 {id:'hasan',name:'Hasan Mahmud, ACCA',role:'VAT Specialist',spec:'VAT & Mushak',city:'Rajshahi',exp:6,rating:4.6,reviews:132,fee:1100,lang:'Bangla'},
 {id:'rina',name:'Rina Das, ITP',role:'Income Tax Practitioner',spec:'Freelancer & Remittance',city:'Dhaka',exp:9,rating:4.8,reviews:258,fee:1400,lang:'Bangla · English'},
 {id:'imran',name:'Imran Hossain, CA',role:'Chartered Accountant',spec:'SME & Proprietorship',city:'Chattogram',exp:14,rating:4.8,reviews:301,fee:2200,lang:'Bangla · English'},
 {id:'sabina',name:'Sabina Rahman, ITP',role:'Income Tax Practitioner',spec:'Notice & Appeal',city:'Barishal',exp:10,rating:4.7,reviews:189,fee:1600,lang:'Bangla'}];
const initials=n=>n.replace(/^(CA|Md\.)\s+/,'').split(' ').slice(0,2).map(w=>w[0]).join('').toUpperCase();
function expertCard(e){return `<div class="card"><div class="flex"><div class="avatar">${initials(e.name)}</div><div><h3 style="margin:0">${e.name}</h3><span class="muted small">${e.role} · ${e.city}</span></div></div><p style="margin:12px 0 4px"><span class="pill">${e.spec}</span></p><p class="muted small">⭐ ${e.rating.toFixed(1)} (${e.reviews} reviews) · ${e.exp} yrs experience<br>🗣 ${e.lang}</p><div class="between"><b>${fmt(e.fee)}<span class="muted small"> / session</span></b><a class="btn small" href="book.html?expert=${e.id}">Book session</a></div></div>`}
function initExperts(){
  const grid=$('#expertGrid');if(!grid)return;
  const specs=['All',...new Set(EXPERTS.map(e=>e.spec))],cities=['All',...new Set(EXPERTS.map(e=>e.city))];
  $('#expSpec').innerHTML=specs.map(s=>`<option>${s}</option>`).join('');
  $('#expCity').innerHTML=cities.map(s=>`<option>${s}</option>`).join('');
  const render=()=>{
    const q=($('#expSearch').value||'').toLowerCase(),sp=$('#expSpec').value,ct=$('#expCity').value,sort=$('#expSort').value;
    let list=EXPERTS.filter(e=>(sp==='All'||e.spec===sp)&&(ct==='All'||e.city===ct)&&(e.name+' '+e.role+' '+e.spec).toLowerCase().includes(q));
    if(sort==='rating')list.sort((a,b)=>b.rating-a.rating);if(sort==='fee')list.sort((a,b)=>a.fee-b.fee);if(sort==='exp')list.sort((a,b)=>b.exp-a.exp);
    grid.innerHTML=list.length?list.map(expertCard).join(''):'<p class="muted">No consultants match those filters yet.</p>';
    $('#expCount').textContent=list.length+' of '+EXPERTS.length+' consultants';
  };
  ['expSearch','expSpec','expCity','expSort'].forEach(id=>$('#'+id).addEventListener('input',render));render();
}

/* ---------- booking ---------- */
function initBook(){
  const form=$('#bookForm');if(!form)return;
  const params=new URLSearchParams(location.search);
  $('#b_service').innerHTML=SERVICES.map(s=>`<option value="${s.id}">${s.name} — ${fmt(s.price)}</option>`).join('');
  $('#b_expert').innerHTML='<option value="any">First available consultant</option>'+EXPERTS.map(e=>`<option value="${e.id}">${e.name} (${e.spec}, ${e.city}) — ${fmt(e.fee)}</option>`).join('');
  if(params.get('service'))$('#b_service').value=params.get('service');
  if(params.get('expert'))$('#b_expert').value=params.get('expert');
  const plan=params.get('plan')||LS.get('chosenPlan','');
  if(plan)$('#planNote').innerHTML=`<span class="pill">Selected plan: ${plan}</span>`;
  const today=new Date(),dateIn=$('#b_date');
  dateIn.min=today.toISOString().slice(0,10);
  const max=new Date(today.getTime()+45*864e5);dateIn.max=max.toISOString().slice(0,10);
  let slot='';
  const renderSlots=()=>{
    const d=dateIn.value;slot='';
    if(!d){$('#slotGrid').innerHTML='<p class="muted small">Pick a date to see available times.</p>';return}
    const seed=[...d].reduce((a,c)=>a+c.charCodeAt(0),0);
    const times=['09:00 AM','10:00 AM','11:00 AM','12:00 PM','02:00 PM','03:00 PM','04:00 PM','05:00 PM','07:00 PM','08:00 PM'];
    $('#slotGrid').innerHTML=times.map((t,i)=>{const taken=(seed+i*3)%4===0;return `<button type="button" class="slot" data-slot="${t}" ${taken?'disabled':''}>${t}${taken?' · full':''}</button>`}).join('');
    $$('.slot:not(:disabled)').forEach(b=>b.onclick=()=>{$$('.slot').forEach(x=>x.classList.remove('sel'));b.classList.add('sel');slot=b.dataset.slot;summary()});
  };
  const summary=()=>{
    const s=SERVICES.find(x=>x.id===$('#b_service').value),e=EXPERTS.find(x=>x.id===$('#b_expert').value);
    const total=s.price+(e?e.fee:0);
    $('#bookSummary').innerHTML=`<div class="between"><span>${s.name}</span><b>${fmt(s.price)}</b></div><div class="between"><span>${e?e.name:'First available consultant'}</span><b>${e?fmt(e.fee):'Included'}</b></div><div class="between"><span>Date & time</span><b>${dateIn.value||'—'} ${slot||''}</b></div><hr><div class="between"><span><b>Total payable</b></span><span class="price">${fmt(total)}</span></div>`;
    return{s,e,total};
  };
  dateIn.onchange=()=>{renderSlots();summary()};
  $('#b_service').onchange=summary;$('#b_expert').onchange=summary;
  const u=me();if(u){$('#b_name').value=u.name;$('#b_email').value=u.email;$('#b_phone').value=u.phone||''}
  renderSlots();summary();
  let step=1;
  const show=n=>{step=n;[1,2,3].forEach(i=>{$('#step'+i).style.display=i===n?'block':'none';$('#stepTab'+i).classList.toggle('on',i===n)});window.scrollTo({top:0,behavior:'smooth'})};
  $('#toStep2').onclick=()=>{if(!dateIn.value)return toast('Please choose a consultation date.');if(!slot)return toast('Please pick an available time slot.');show(2)};
  $('#backStep1').onclick=()=>show(1);
  $('#toStep3').onclick=()=>{
    const name=$('#b_name').value.trim(),email=$('#b_email').value.trim(),phone=$('#b_phone').value.trim();
    if(name.length<3)return toast('Please enter your full name.');
    if(!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email))return toast('Please enter a valid email address.');
    if(!/^01[3-9]\d{8}$/.test(phone.replace(/[\s-]/g,'')))return toast('Please enter a valid Bangladeshi mobile number (01XXXXXXXXX).');
    summary();show(3)};
  $('#backStep2').onclick=()=>show(2);
  form.onsubmit=e=>{
    e.preventDefault();
    const pay=$('input[name=pay]:checked');if(!pay)return toast('Please choose a payment method.');
    if(!$('#b_agree').checked)return toast('Please confirm the terms to complete your booking.');
    const{s,e:exp,total}=summary();
    const ref='TE-'+Math.random().toString(36).slice(2,8).toUpperCase();
    const booking={ref,service:s.name,expert:exp?exp.name:'First available consultant',date:dateIn.value,slot,total,pay:pay.value,status:'Confirmed',name:$('#b_name').value.trim(),email:$('#b_email').value.trim(),phone:$('#b_phone').value.trim(),note:$('#b_note').value.trim(),created:new Date().toISOString()};
    const list=LS.get('bookings',[]);list.unshift(booking);LS.set('bookings',list);
    $('#successBody').innerHTML=`<p>Your consultation is confirmed. A confirmation has been noted for <b>${booking.email}</b> and SMS to <b>${booking.phone}</b>.</p><table><tr><td>Booking reference</td><td><b>${ref}</b></td></tr><tr><td>Service</td><td>${booking.service}</td></tr><tr><td>Consultant</td><td>${booking.expert}</td></tr><tr><td>When</td><td>${booking.date} · ${booking.slot}</td></tr><tr><td>Total (${booking.pay})</td><td><b>${fmt(total)}</b></td></tr></table><p class="muted small">Free rescheduling up to 6 hours before your session from your dashboard.</p>`;
    $('#successModal').classList.add('open');
  };
  $('#closeSuccess').onclick=()=>location.href='dashboard.html';
}

/* ---------- dashboard ---------- */
const CHECKLIST=['Collect salary certificate / income proof','Gather bank statements (July–June)','Investment documents (DPS, Sanchayapatra, shares)','House rent receipts & landlord TIN','Previous year return acknowledgement','Asset & liability details','e-TIN certificate copy','Review draft return with consultant','Submit e-return & save acknowledgement'];
function initDashboard(){
  if(!$('#dashRoot'))return;
  const u=me();
  $('#dashHello').textContent=u?('Welcome back, '+u.name.split(' ')[0]):'Your tax dashboard';
  $('#dashSub').textContent=u?('Signed in as '+u.email):'You are browsing as a guest — sign up free to keep everything in one place.';
  const checks=LS.get('checklist',CHECKLIST.map(()=>false));
  const renderChecks=()=>{
    $('#checkList').innerHTML=CHECKLIST.map((c,i)=>`<label class="checkrow"><input type="checkbox" data-check="${i}" ${checks[i]?'checked':''}><span>${c}</span></label>`).join('');
    const done=checks.filter(Boolean).length,pct=Math.round(done/CHECKLIST.length*100);
    $('#checkBar').style.width=pct+'%';$('#checkPct').textContent=pct+'% ready · '+done+' of '+CHECKLIST.length+' steps';
    $$('[data-check]').forEach(cb=>cb.onchange=()=>{checks[+cb.dataset.check]=cb.checked;LS.set('checklist',checks);renderChecks();if(cb.checked)toast('Step completed — nice progress!')});
  };renderChecks();
  const renderDocs=()=>{
    const docs=LS.get('documents',[{name:'Salary certificate 2025–26.pdf',size:'248 KB',date:'12 Nov 2026'},{name:'Bank statement (Jul–Jun).pdf',size:'1.1 MB',date:'18 Nov 2026'}]);
    LS.set('documents',docs);
    $('#docList').innerHTML=docs.length?docs.map((d,i)=>`<div class="between" style="padding:10px 0;border-bottom:1px solid var(--border)"><span>📄 <b>${d.name}</b><br><span class="muted small">${d.size} · added ${d.date}</span></span><button class="iconbtn" data-doc="${i}">Remove</button></div>`).join(''):'<p class="muted">No documents yet. Add your salary certificate to get started.</p>';
    $$('[data-doc]').forEach(b=>b.onclick=()=>{docs.splice(+b.dataset.doc,1);LS.set('documents',docs);renderDocs();toast('Document removed.')});
  };renderDocs();
  $('#docInput').onchange=e=>{
    const docs=LS.get('documents',[]);
    [...e.target.files].forEach(f=>docs.unshift({name:f.name,size:(f.size/1024).toFixed(0)+' KB',date:new Date().toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric'})}));
    LS.set('documents',docs);renderDocs();e.target.value='';toast('Document added to your vault.');
  };
  const renderBookings=()=>{
    const list=LS.get('bookings',[]);
    $('#bookingList').innerHTML=list.length?list.map((b,i)=>`<div class="card" style="margin-bottom:14px"><div class="between"><b>${b.service}</b><span class="pill">${b.status}</span></div><p class="muted small" style="margin:6px 0">Ref ${b.ref} · ${b.expert}<br>${b.date} · ${b.slot} · ${fmt(b.total)} via ${b.pay}</p>${b.status==='Confirmed'?`<button class="btn small danger" data-cancel="${i}">Cancel booking</button>`:''}</div>`).join(''):'<p class="muted">No consultations booked yet.</p><a class="btn small" href="book.html">Book a consultation</a>';
    $$('[data-cancel]').forEach(btn=>btn.onclick=()=>{list[+btn.dataset.cancel].status='Cancelled';LS.set('bookings',list);renderBookings();toast('Booking cancelled. Any payment will be refunded within 3 working days.')});
  };renderBookings();
  const est=LS.get('estimates',[]);
  $('#estimateList').innerHTML=est.length?est.slice(0,5).map(e=>`<div class="between" style="padding:9px 0;border-bottom:1px solid var(--border)"><span>${new Date(e.date).toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric'})}<br><span class="muted small">Income ${fmt(e.income)}</span></span><b>${fmt(e.payable)}</b></div>`).join(''):'<p class="muted">No saved estimates yet.</p><a class="btn small" href="calculator.html">Estimate my tax</a>';
}

/* ---------- auth ---------- */
function initAuth(){
  const su=$('#signupForm');
  if(su)su.onsubmit=async e=>{e.preventDefault();
    const name=$('#s_name').value.trim(),email=$('#s_email').value.trim().toLowerCase(),phone=$('#s_phone').value.trim(),pw=$('#s_pw').value,pw2=$('#s_pw2').value;
    if(name.length<3)return toast('Please enter your full name.');
    if(!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email))return toast('Please enter a valid email address.');
    if(phone&&!/^01[3-9]\d{8}$/.test(phone.replace(/[\s-]/g,'')))return toast('Please enter a valid Bangladeshi mobile number.');
    if(pw.length<8)return toast('Password must be at least 8 characters.');
    if(pw!==pw2)return toast('Passwords do not match.');
    if(users().some(u=>u.email===email))return toast('An account with this email already exists — please log in.');
    const salt=Math.random().toString(36).slice(2,12);
    const list=users();list.push({name,email,phone,salt,hash:await hashPw(pw,salt),created:new Date().toISOString()});LS.set('users',list);LS.set('session',email);
    toast('Welcome to TaxEase Pro, '+name.split(' ')[0]+'!');setTimeout(()=>location.href='dashboard.html',800)};
  const li=$('#loginForm');
  if(li)li.onsubmit=async e=>{e.preventDefault();
    const email=$('#l_email').value.trim().toLowerCase(),pw=$('#l_pw').value;
    const u=users().find(x=>x.email===email);
    if(!u)return toast('No account found for this email — please sign up first.');
    if(await hashPw(pw,u.salt)!==u.hash)return toast('Incorrect password. Please try again or reset it.');
    LS.set('session',email);toast('Welcome back, '+u.name.split(' ')[0]+'!');setTimeout(()=>location.href='dashboard.html',700)};
  const fg=$('#forgotForm');
  if(fg)fg.onsubmit=async e=>{e.preventDefault();
    const email=$('#f_email').value.trim().toLowerCase(),pw=$('#f_pw').value,pw2=$('#f_pw2').value;
    const list=users(),u=list.find(x=>x.email===email);
    if(!u)return toast('No account found for this email.');
    if(pw.length<8)return toast('New password must be at least 8 characters.');
    if(pw!==pw2)return toast('Passwords do not match.');
    u.salt=Math.random().toString(36).slice(2,12);u.hash=await hashPw(pw,u.salt);LS.set('users',list);
    toast('Password updated — please log in with your new password.');setTimeout(()=>location.href='login.html',900)};
}

/* ---------- contact & faq ---------- */
function initContact(){
  const f=$('#contactForm');if(!f)return;
  f.onsubmit=e=>{e.preventDefault();
    const name=$('#ct_name').value.trim(),email=$('#ct_email').value.trim(),msg=$('#ct_msg').value.trim();
    if(name.length<3)return toast('Please enter your name.');
    if(!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email))return toast('Please enter a valid email address.');
    if(msg.length<10)return toast('Please write a little more so we can help properly.');
    const list=LS.get('messages',[]);list.unshift({name,email,topic:$('#ct_topic').value,msg,date:new Date().toISOString()});LS.set('messages',list);
    f.reset();toast('Message sent! We reply within one working day.')};
}
function initFaq(){
  const s=$('#faqSearch');if(!s)return;
  s.oninput=()=>{const q=s.value.toLowerCase();let shown=0;$$('#faqList details').forEach(d=>{const hit=d.textContent.toLowerCase().includes(q);d.style.display=hit?'block':'none';if(hit)shown++});$('#faqCount').textContent=shown+' questions shown'};
}

document.addEventListener('DOMContentLoaded',()=>{initChrome();initHome();initCalculator();initServices();initExperts();initBook();initDashboard();initAuth();initContact();initFaq();
  const homeExp=$('#homeExperts');if(homeExp)homeExp.innerHTML=EXPERTS.slice(0,3).map(expertCard).join('');});
