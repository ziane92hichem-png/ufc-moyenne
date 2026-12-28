'use strict';
/* حاسبة معدل UFC — منطق الحساب + الواجهة. بلا مكتبات. */

const WEIGHTS = {
  // [وزن النشاطات, وزن الامتحان] حسب النظام ونوع الوحدة
  new:     { basic:[0.4,0.6], exploratory:[0.6,0.4], methodological:[0.6,0.4], horizontal:[0,1] },
  unified: { basic:[0.4,0.6], exploratory:[0.4,0.6], methodological:[0.4,0.6], horizontal:[0,1] },
  old:     { basic:[0.5,0.5], exploratory:[0.5,0.5], methodological:[0.5,0.5], horizontal:[0,1] },
};
const TYPE_LABEL = { basic:'أساسية', exploratory:'استكشافية', methodological:'منهجية', horizontal:'أفقية' };
const MODE_LABEL = {
  new:'الجديد 60/40 حسب نوع الوحدة',
  unified:'60/40 موحّد',
  old:'القديم 50/50',
};

function validGrade(v){ return v!=='' && v!==null && v!==undefined && isFinite(+v) && +v>=0 && +v<=20; }
function validCoeff(v){ return isFinite(+v) && +v>0 && +v<=10; }

/* معدل مقياس واحد، أو null إذا ناقص/غير صالح */
function moduleAverage(mode, m){
  const w = (WEIGHTS[mode]||WEIGHTS.new)[m.type] || WEIGHTS.new.basic;
  if(!validGrade(m.exam)) return null;
  if(w[0]===0) return +m.exam;
  if(!validGrade(m.activities)) return null;
  return (+m.activities)*w[0] + (+m.exam)*w[1];
}

/* شحال لازم في الامتحان باش يوصل المقياس 10، انطلاقاً من علامة النشاطات */
function neededExam(mode, m, target){
  target = target===undefined ? 10 : target;
  const w = (WEIGHTS[mode]||WEIGHTS.new)[m.type] || WEIGHTS.new.basic;
  if(w[0]===0) return { kind:'value', value: target };
  if(!validGrade(m.activities)) return null;
  const need = (target - (+m.activities)*w[0]) / w[1];
  if(need <= 0) return { kind:'guaranteed', value: 0 };
  if(need > 20) return { kind:'impossible', value: need };
  return { kind:'value', value: need };
}

/* المعدل العام المرجح بالمعاملات، المقاييس الكاملة فقط */
function semesterAverage(mode, modules){
  let sum=0, coeffSum=0, counted=0;
  for(const m of modules){
    const avg = moduleAverage(mode,m);
    if(avg===null || !validCoeff(m.coeff)) continue;
    sum += avg*(+m.coeff); coeffSum += +m.coeff; counted++;
  }
  return { average: coeffSum? sum/coeffSum : null, coeffSum, counted, total: modules.length };
}

function mention(avg){
  if(avg===null || avg===undefined) return '—';
  if(avg < 10) return 'دون المعدل';
  if(avg < 12) return 'مقبول';
  if(avg < 14) return 'قريب من الحسن';
  if(avg < 16) return 'حسن';
  if(avg < 17) return 'جيد';
  if(avg < 18) return 'جيد جداً';
  return 'ممتاز';
}

if(typeof module!=='undefined' && module.exports){
  module.exports = { WEIGHTS, moduleAverage, neededExam, semesterAverage, mention, validGrade };
}

/* ---------- الواجهة ---------- */
if(typeof document!=='undefined'){
  const KEY='ufc-moyenne-v1';
  const $=s=>document.querySelector(s);
  let state = load() || { mode:'new', specialtyId:'lic-law-private', semester:1, data:{} };
  function specKey(){ return state.specialtyId+'|'+state.semester; }
  function syncModules(){
    if(!state.data[specKey()]) state.data[specKey()]=templateModules();
    state.modules=state.data[specKey()];
  }
  syncModules();

  function load(){ try{ const s=JSON.parse(localStorage.getItem(KEY));
    if(!s) return null;
    if(s.data) return Object.assign({mode:'new',specialtyId:'lic-law-private',semester:1,data:{}},s);
    if(s.modules) return {mode:s.mode||'new',specialtyId:'lic-law-private',semester:1,
      data:{'lic-law-private|1':s.modules}};
    return null; }catch(e){ return null; } }
  function save(){ state.data[specKey()]=state.modules;
    try{ localStorage.setItem(KEY, JSON.stringify(state)); }catch(e){} }

  /* كتالوج تخصصات UFC */
  function specOptions(filter){
    const f=(filter||'').trim(), groups={};
    UFC_SPECIALTIES.forEach(sp=>{
      if(f && !(sp.name.includes(f)||UFC_FIELDS[sp.field].includes(f)||sp.degree.includes(f))) return;
      const g=sp.degree+' — '+UFC_FIELDS[sp.field];
      (groups[g]=groups[g]||[]).push(sp);
    });
    const html=Object.entries(groups).map(([g,list])=>
      '<optgroup label="'+escapeHtml(g)+'">'+list.map(sp=>
        '<option value="'+sp.id+'"'+(sp.id===state.specialtyId?' selected':'')+'>'+escapeHtml(sp.name)+'</option>').join('')+'</optgroup>').join('');
    return html||'<option value="">ما كاش تخصص يطابق البحث</option>';
  }
  function renderSpecControls(){
    $('#specSel').innerHTML=specOptions($('#specSearch').value);
    const n=semesterCount(specialtyById(state.specialtyId));
    $('#semSel').innerHTML=Array.from({length:n},(_,i)=>i+1)
      .map(x=>'<option value="'+x+'"'+(x===state.semester?' selected':'')+'>السداسي '+x+'</option>').join('');
  }
  $('#specSearch').addEventListener('input',renderSpecControls);
  $('#specSel').addEventListener('change',e=>{
    if(!e.target.value) return;
    save(); state.specialtyId=e.target.value;
    if(state.semester>semesterCount(specialtyById(state.specialtyId))) state.semester=1;
    syncModules(); save(); renderSpecControls(); render();
  });
  $('#semSel').addEventListener('change',e=>{
    save(); state.semester=+e.target.value; syncModules(); save(); render();
  });
  renderSpecControls();
  const fmt = v => v===null||v===undefined ? '—' : v.toFixed(2);

  function render(){
    document.querySelectorAll('input[name=mode]').forEach(r=>{ r.checked = r.value===state.mode; });
    const box=$('#modules'); box.innerHTML='';
    state.modules.forEach((m,i)=>{
      const w=WEIGHTS[state.mode][m.type];
      const avg=moduleAverage(state.mode,m);
      const card=document.createElement('article'); card.className='module';
      const actDisabled = w[0]===0;
      let hint='';
      if(avg===null && !validGrade(m.exam)){
        const need=neededExam(state.mode,m);
        if(need){
          if(need.kind==='guaranteed') hint='✅ المعدل 10 مضمون في هذا المقياس حتى لو جبت 0 في الامتحان';
          else if(need.kind==='impossible') hint='⚠️ حتى بـ20 في الامتحان ما توصلش 10 في هذا المقياس ('+fmt(need.value)+' لازمة)';
          else hint='🎯 لازمك <b class="num">'+fmt(need.value)+'</b> في الامتحان باش توصل 10 في هذا المقياس';
        }
      }
      card.innerHTML =
        '<div class="m-head"><span class="m-num num">'+(i+1)+'</span>'+
        '<input class="m-name" data-k="name" placeholder="اسم المقياس (اختياري)" value="'+escapeHtml(m.name)+'" aria-label="اسم المقياس">'+
        '<button class="del" data-del aria-label="حذف المقياس" title="حذف">✕</button></div>'+
        '<div class="m-grid">'+
          '<label>نوع الوحدة<select data-k="type">'+
            Object.keys(TYPE_LABEL).map(t=>'<option value="'+t+'"'+(t===m.type?' selected':'')+'>'+TYPE_LABEL[t]+'</option>').join('')+
          '</select></label>'+
          '<label>المعامل<input class="num" data-k="coeff" type="number" inputmode="decimal" min="0.5" max="10" step="0.5" value="'+m.coeff+'"></label>'+
          '<label>النشاطات /20'+(actDisabled?' <small>(ما تتحسبش)</small>':' <small class="num">'+Math.round(w[0]*100)+'%</small>')+
            '<input class="num'+(m.activities!==''&&!validGrade(m.activities)?' bad':'')+'" data-k="activities" type="number" inputmode="decimal" min="0" max="20" step="0.25" placeholder="—" value="'+m.activities+'"'+(actDisabled?' disabled':'')+'></label>'+
          '<label>الامتحان /20 <small class="num">'+Math.round(w[1]*100)+'%</small>'+
            '<input class="num'+(m.exam!==''&&!validGrade(m.exam)?' bad':'')+'" data-k="exam" type="number" inputmode="decimal" min="0" max="20" step="0.25" placeholder="—" value="'+m.exam+'"></label>'+
        '</div>'+
        '<div class="m-foot"><span>معدل المقياس</span><b class="num '+(avg===null?'':avg>=10?'ok':'ko')+'">'+fmt(avg)+'</b></div>'+
        (hint?'<p class="hint">'+hint+'</p>':'');
      card.querySelectorAll('[data-k]').forEach(el=>{
        el.addEventListener('input',()=>{
          state.modules[i][el.dataset.k]=el.value;
          if(el.dataset.k==='type') render(); else { save(); renderResults(); renderModuleFoot(card,i); }
        });
        el.addEventListener('change',()=>{ save(); render(); });
      });
      card.querySelector('[data-del]').addEventListener('click',()=>{
        state.modules.splice(i,1); save(); render();
      });
      box.appendChild(card);
    });
    renderResults();
  }

  /* تحديث خفيف أثناء الكتابة بلا ما نفقد التركيز */
  function renderModuleFoot(card,i){
    const m=state.modules[i], avg=moduleAverage(state.mode,m);
    const b=card.querySelector('.m-foot b');
    b.textContent=fmt(avg); b.className='num '+(avg===null?'':avg>=10?'ok':'ko');
  }

  function renderResults(){
    const r=semesterAverage(state.mode,state.modules);
    $('#avg').textContent=fmt(r.average);
    $('#avg').className='num '+(r.average===null?'':r.average>=10?'ok':'ko');
    $('#mention').textContent = r.average===null ? 'دخّل علامات مقياس واحد على الأقل' :
      mention(r.average)+' — '+(r.average>=10?'ناجح ✅':'راسب، تحت 10');
    $('#coeffSum').textContent=r.coeffSum||'—';
    $('#counted').textContent=r.counted+' / '+r.total;
    const bar=$('#bar'); bar.style.width=(r.average? Math.min(100,r.average/20*100):0)+'%';
    bar.className=r.average!==null&&r.average<10?'ko':'';
  }

  function escapeHtml(s){ return String(s||'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); }

  document.querySelectorAll('input[name=mode]').forEach(r=>{
    r.addEventListener('change',()=>{ state.mode=r.value; save(); render(); });
  });
  $('#add').addEventListener('click',()=>{
    state.modules.push({name:'',type:'basic',coeff:1,activities:'',exam:''}); save(); render();
    const names=document.querySelectorAll('.m-name'); names[names.length-1].focus();
  });
  $('#example').addEventListener('click',()=>{
    state.modules=[
      {name:'مقياس أساسي (مثال)',type:'basic',coeff:2,activities:15,exam:10},
      {name:'مقياس استكشافي',type:'exploratory',coeff:1,activities:15,exam:10},
      {name:'مقياس منهجي',type:'methodological',coeff:1,activities:12,exam:''},
      {name:'لغة أجنبية (أفقية)',type:'horizontal',coeff:1,activities:'',exam:11},
    ]; save(); render();
  });
  $('#clear').addEventListener('click',()=>{
    state.modules=[{name:'',type:'basic',coeff:2,activities:'',exam:''}]; save(); render();
  });
  $('#copy').addEventListener('click',async()=>{
    const r=semesterAverage(state.mode,state.modules);
    const lines=['🎓 معدلي في UFC — نظام: '+MODE_LABEL[state.mode]];
    state.modules.forEach((m,i)=>{
      const avg=moduleAverage(state.mode,m);
      lines.push((i+1)+'. '+(m.name||'مقياس '+(i+1))+' ('+TYPE_LABEL[m.type]+'، معامل '+m.coeff+'): '+(avg===null?'ناقص':fmt(avg)+'/20'));
    });
    lines.push('المعدل العام: '+(r.average===null?'—':fmt(r.average)+'/20 ('+mention(r.average)+')'));
    lines.push('تحسب بـ: '+location.href);
    try{ await navigator.clipboard.writeText(lines.join('\n')); $('#copy').textContent='تنسخت ✅'; }
    catch(e){ $('#copy').textContent='ما قدرتش ننسخ'; }
    setTimeout(()=>{$('#copy').textContent='📋 نسخ النتيجة';},2000);
  });
  $('#print').addEventListener('click',()=>window.print());

  let deferred=null;
  window.addEventListener('beforeinstallprompt',e=>{ e.preventDefault(); deferred=e; $('#install').hidden=false; });
  $('#install').addEventListener('click',async()=>{ if(deferred){ deferred.prompt(); deferred=null; $('#install').hidden=true; } });

  render();
  if('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(()=>{});
}
