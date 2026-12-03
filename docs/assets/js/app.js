
const q=document.getElementById('q'),f=document.getElementById('f'),tb=document.querySelector('tbody'),cnt=document.getElementById('cnt');
let rows=[...document.querySelectorAll('tbody tr')],sortAsc=false;
function render(){let n=0;const kw=(q?.value||'').trim().toLowerCase(),cat=f?.value||'';
 rows.forEach(r=>{const ok=(!kw||r.dataset.text.includes(kw))&&(!cat||r.dataset.cat===cat);r.style.display=ok?'':'none';if(ok)n++});
 if(cnt)cnt.textContent=n}
q?.addEventListener('input',render);f?.addEventListener('change',render);
document.querySelectorAll('th[data-sort]').forEach(th=>th.addEventListener('click',()=>{const k=th.dataset.sort;
 rows.sort((a,b)=>{const x=parseFloat(a.dataset[k]),y=parseFloat(b.dataset[k]);return sortAsc?x-y:y-x});sortAsc=!sortAsc;
 rows.forEach(r=>tb.appendChild(r));render()}));render();
