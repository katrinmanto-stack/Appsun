// ورود گروهی محصولات از PDF کاتالوگ؛ تمام رکوردها قبل از ایجاد در ووکامرس قابل بازبینی‌اند.
import { h } from './dom.js';
import { autoSeo } from './seo.js';

let pdfjsPromise;
async function pdfjs() {
  if (!pdfjsPromise) pdfjsPromise = import('https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/build/pdf.min.mjs').then((m) => {
    m.GlobalWorkerOptions.workerSrc = 'https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/build/pdf.worker.min.mjs'; return m;
  });
  return pdfjsPromise;
}
const digits = (s) => String(s || '').replace(/[۰-۹]/g, d => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d)).replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d));
const money = (s) => {
  const n = digits(s).replace(/[٬,،\s]/g, '').replace(/[^0-9]/g, '');
  return n && Number.isSafeInteger(Number(n)) ? Number(n) : null;
};
function pageLines(items) {
  const rows = new Map();
  for (const it of items) {
    const t = String(it.str || '').trim(); if (!t) continue;
    const y = Math.round(it.transform?.[5] || 0);
    if (!rows.has(y)) rows.set(y, []);
    rows.get(y).push({ x: it.transform?.[4] || 0, t });
  }
  return [...rows.entries()].sort((a,b)=>b[0]-a[0]).map(([,parts])=>parts.sort((a,b)=>a.x-b.x).map(x=>x.t).join(' ').replace(/\s+/g,' ').trim()).filter(Boolean);
}
function extractCandidates(lines, pageNo) {
  const skuRe = /\b[A-Z]{1,8}[-_]?[A-Z0-9]{3,}(?:[-_][A-Z0-9]+)*\b/;
  const starts = [];
  lines.forEach((line,i) => { const m = line.match(skuRe); if (m) starts.push({i, sku:m[0]}); });
  if (!starts.length) return [{ name:'', sku:'', wholesale:'', raw:lines.join('\n'), page:pageNo, warning:'کد SKU خودکار پیدا نشد؛ اطلاعات را دستی تکمیل کنید.' }];
  return starts.map((s,idx) => {
    const from = Math.max(0, s.i - 3), to = Math.min(lines.length, (starts[idx+1]?.i ?? lines.length));
    const block = lines.slice(from,to).join('\n');
    const nameLine = lines.slice(from,s.i).filter(x=>x.length>3).slice(-2).join(' ');
    const amounts = [...block.matchAll(/(?:\$|€|£)?\s*[0-9۰-۹٠-٩][0-9۰-۹٠-٩,٬،.\s]{2,}/g)].map(m=>money(m[0])).filter(n=>n!==null&&n>0);
    const price = amounts.length ? amounts[amounts.length-1] : null;
    return { name:nameLine.replace(skuRe,'').trim(), sku:s.sku, wholesale:price ?? '', raw:block, page:pageNo, warning:price===null?'قیمت قابل تشخیص نیست.':'' };
  });
}
const input = (value, label, onInput, type='text') => {
  const el=h('input',{class:'in',type,value:String(value??''),'aria-label':label}); el.addEventListener('input',()=>onInput(el.value)); return el;
};
export function mountPdfImporter(host, ctx, onBack) {
  let rows=[], busy=false, fileName='', threshold=10000000, low=22, high=8, message='';
  const shell=h('section',{class:'card'},h('h2',{},'ورود هوشمند از PDF'),h('p',{class:'help'},'کاتالوگ را انتخاب کنید. اطلاعات استخراج‌شده و قیمت‌ها پیش از ثبت، قابل ویرایش خواهند بود.'));
  const file=h('input',{class:'in',type:'file',accept:'application/pdf,.pdf','aria-label':'فایل کاتالوگ PDF'});
  const settings=h('div',{class:'import-settings'});
  const preview=h('div',{class:'import-preview'});
  const status=h('div',{class:'msg',hidden:true});
  const back=h('button',{class:'btn ghost',type:'button',onclick:onBack},'بازگشت به محصولات');
  const parse=h('button',{class:'btn primary',type:'button'},'استخراج محصولات');
  const create=h('button',{class:'btn primary',type:'button',disabled:true},'ثبت انتخاب‌شده‌ها به‌صورت پیش‌نویس');
  const showStatus=(s,bad=false)=>{status.hidden=!s;status.className='msg '+(bad?'bad':'');status.textContent=s;};
  function priceFor(n){if(n===''||n===null||!Number.isFinite(Number(n)))return '';return Math.round(Number(n)*(Number(n)<=threshold?1+low/100:1+high/100));}
  function renderSettings(){settings.replaceChildren(
    h('div',{class:'field'},h('span',{class:'lbl'},'آستانه قیمت (تومان)'),input(threshold,'آستانه قیمت',v=>{threshold=money(v)||0;renderRows();})),
    h('div',{class:'field'},h('span',{class:'lbl'},'درصد افزایش تا آستانه'),input(low,'درصد افزایش پایین',v=>{low=Number(v)||0;renderRows();},'number')),
    h('div',{class:'field'},h('span',{class:'lbl'},'درصد افزایش بالای آستانه'),input(high,'درصد افزایش بالا',v=>{high=Number(v)||0;renderRows();},'number'))
  );}
  function renderRows(){
    preview.replaceChildren();
    if(!rows.length){preview.append(h('p',{class:'help'},'هنوز محصولی استخراج نشده است.'));create.disabled=true;return;}
    const list=rows.map((r,i)=>{
      const checked=h('input',{type:'checkbox',checked:!r.duplicate,'aria-label':'انتخاب محصول'});
      checked.addEventListener('change',()=>r.selected=checked.checked); r.selected=checked.checked;
      const field=(key,label,type='text')=>h('label',{class:'field'},h('span',{class:'lbl'},label),input(r[key],label,v=>{r[key]=type==='number'?(v===''?'':Number(v)):v;if(key==='wholesale')calc.textContent=priceFor(r.wholesale)?.toLocaleString('fa-IR')||'—';} ,type));
      const calc=h('b',{},priceFor(r.wholesale)?.toLocaleString('fa-IR')||'—');
      return h('article',{class:'card import-row'},h('div',{class:'prow'},checked,h('b',{},`محصول ${i+1} · صفحه ${r.page}`),r.duplicate?h('span',{class:'tag warn'},'SKU تکراری'):null),
        field('name','نام محصول'),field('sku','SKU'),field('wholesale','قیمت عمده (تومان)','number'),
        h('div',{class:'pprice'},'قیمت فروش محاسبه‌شده: ',calc,' تومان'),
        field('description','توضیحات استخراج‌شده'),r.warning?h('p',{class:'help'},r.warning):null,
        h('details',{},h('summary',{},'متن خام PDF'),h('pre',{class:'help'},r.raw)));
    });
    preview.replaceChildren(h('p',{class:'help'},`${rows.length} رکورد شناسایی شد. موارد دارای هشدار را قبل از ثبت اصلاح کنید.`),...list);
    create.disabled=busy||!rows.some(r=>r.selected&&r.name.trim()&&r.sku.trim()&&r.wholesale!==''&&Number.isFinite(Number(r.wholesale)));
  }
  parse.addEventListener('click',async()=>{
    const f=file.files?.[0]; if(!f)return showStatus('ابتدا فایل PDF را انتخاب کنید.',true);
    if(f.size>35*1024*1024)return showStatus('حجم PDF نباید بیشتر از ۳۵ مگابایت باشد.',true);
    parse.disabled=true;showStatus('در حال خواندن صفحات PDF…');
    try{
      const pdf=await (await pdfjs()).getDocument({data:await f.arrayBuffer()}).promise; let found=[];
      for(let p=1;p<=pdf.numPages;p++){const page=await pdf.getPage(p);const tc=await page.getTextContent();found.push(...extractCandidates(pageLines(tc.items),p));}
      rows=found;fileName=f.name;
      const seen=new Set(); for(const r of rows){if(!r.sku)continue;const key=r.sku.toLowerCase();if(seen.has(key)){r.duplicate=true;r.warning=(r.warning?' · ':'')+'این SKU در همین PDF هم تکرار شده است.';}seen.add(key);}
      // بررسی تکراری بودن بر اساس SKU در ووکامرس
      for(const r of rows){if(!r.sku)continue;try{const q=await ctx.call('/bazar/v1/products/sku/'+encodeURIComponent(r.sku));r.duplicate=!!q.exists;}catch{r.duplicate=false;r.warning=(r.warning?' · ':'')+'بررسی تکراری بودن SKU انجام نشد.';}}
      renderRows();showStatus(`استخراج از «${fileName}» تمام شد. لطفاً نام، SKU و قیمت هر ردیف را بررسی کنید.`);
    }catch(e){showStatus('خواندن PDF ناموفق بود. فایل باید PDF متنی باشد؛ فایل اسکن‌شده نیاز به OCR دارد. جزئیات: '+(e.message||'خطای نامشخص'),true);}
    finally{parse.disabled=false;}
  });
  create.addEventListener('click',async()=>{
    const selected=rows.filter(r=>r.selected&&r.name.trim()&&r.sku.trim()&&r.wholesale!==''&&Number.isFinite(Number(r.wholesale)));
    if(!selected.length)return showStatus('هیچ ردیف کامل و معتبری انتخاب نشده است.',true);
    if(!confirm(`${selected.length} محصول به‌صورت پیش‌نویس در ووکامرس ساخته شود؟ هیچ محصولی منتشر نمی‌شود.`))return;
    busy=true;create.disabled=true;let done=0,failed=[];
    for(const r of selected){
      try{
        const sell=priceFor(r.wholesale);const seo=autoSeo({name:r.name,kw:r.name,short_description:r.description,description:r.description},{siteName:ctx.siteName});
        await ctx.call('/bazar/v1/products',{method:'POST',body:{name:r.name,sku:r.sku,regular_price:String(sell),status:'draft',short_description:r.description,description:r.description,slug:seo.slug,seo:{title:seo.title,desc:seo.desc,kw:seo.kw}}});done++;
      }catch(e){failed.push(`${r.sku}: ${e.message}`);}
      showStatus(`ثبت ${done+failed.length} از ${selected.length} · موفق ${done} · ناموفق ${failed.length}`);
    }
    busy=false;renderRows();showStatus(`پایان ورود: ${done} موفق، ${failed.length} ناموفق. همه پیش‌نویس هستند.`+(failed.length?'\n'+failed.slice(0,5).join('\n'):''),failed.length>0);
  });
  renderSettings();renderRows();
  shell.append(h('label',{class:'field'},h('span',{class:'lbl'},'فایل کاتالوگ PDF'),file),settings,h('div',{class:'row-actions'},parse,back),status,preview,create);
  host.replaceChildren(shell);
}
