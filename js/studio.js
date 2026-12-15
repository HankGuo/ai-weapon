'use strict';
(() => {
  const $ = id => document.getElementById(id);
  const make = (tag, text) => {
    const node = document.createElement(tag);
    node.textContent = text;
    return node;
  };
  const source = $('source');
  const {parse,version,summarize,exportPage,maxBytes} = Handoff;
  let serial = 0, revision = '', draft = null, errorLine = null;
  let lastBatch = null, saved = source.value;
  const notice = text => { $('notice').textContent = text; };

  function locate(number) {
    const lines=source.value.split('\n');
    const offset=lines.slice(0,number-1).reduce((n,line)=>n+line.length+1,0);
    source.focus();
    source.setSelectionRange(offset,offset+(lines[number-1]||'').length);
    const height=Number.parseFloat(getComputedStyle(source).lineHeight);
    source.scrollTop=Math.max(0,(number-2)*height);
  }

  function showTab(reading) {
    $('write').setAttribute('aria-pressed',String(!reading));
    $('measure').setAttribute('aria-pressed',String(reading));
    $('editor').hidden=reading;
    $('results').hidden=!reading;
    notice('');
    if(reading) renderResults();
  }
  $('write').onclick=()=>showTab(false);
  $('measure').onclick=()=>showTab(true);

  function renderResults() {
    const container=$('report');
    container.replaceChildren();
    $('version-label').textContent=revision?'当前版本：'+revision.slice(0,8):'请先完成手册校验。';
    $('trials').disabled=!revision;
    if(!lastBatch || !revision) return;
    if(revision!==lastBatch.revision) {
      container.append(make('p','之前的结果来自版本 '+lastBatch.revision.slice(0,8)+'，不适用于当前稿。请收集新版试读回条。'));
      return;
    }
    const {rows,trials,focus}=lastBatch.result;
    container.append(make('h3',trials+' 份试读 · 蓝色独立完成，黄色看过提示后完成，红色停止'));
    if(focus!==null) {
      const button=make('button','先改第 '+(focus+1)+' 步：“'+draft.steps[focus].name+'” →');
      button.className='action';
      button.onclick=()=>{showTab(false);locate(draft.steps[focus].line);};
      container.append(button,make('p','先看停止数，再看提示后完成数；并列时优先前面的步骤。'));
    } else {
      container.append(make('p','本批未观察到中止或依赖提示。仍需确认是否真的完成了任务。'));
    }
    for(const row of rows) {
      const item=make('article','');
      item.append(make('h3',(row.i+1)+' · '+draft.steps[row.i].name));
      if(!row.entered){
        item.append(make('p','无人走到此处，暂无证据。'));
      } else {
        const bar=make('div','');bar.className='bar';bar.setAttribute('aria-hidden','true');
        for(const n of [row.solo,row.aided,row.stops]){
          const segment=make('i','');segment.style.width=(n*100/row.entered)+'%';bar.append(segment);
        }
        item.append(make('p','走到这里 '+row.entered+' / '+trials+'　独立 '+row.solo+'　提示后 '+row.aided+'　停止 '+row.stops),bar);
        if(row.stops) item.append(make('p','停止原因：步骤不清 '+row.unclear+'　缺少条件 '+row.access+'　结果不符 '+row.mismatch));
      }
      container.append(item);
    }
  }

  function preview(manual) {
    const box=$('preview');
    box.replaceChildren(make('h3',manual.title),make('p',manual.goal));
    for(const [i,step] of manual.steps.entries()){
      const article=make('article','');
      article.append(make('h4',(i+1)+' · '+step.name));
      const list=make('ul','');
      step.actions.forEach(line=>list.append(make('li',line)));
      const hint=make('details','');
      hint.append(make('summary','试读者主动展开才会看到提示'),make('div',step.hint));
      article.append(list,make('p','验收：'+step.check),hint);
      box.append(article);
    }
  }

  function canExport() {
    $('export').disabled=!revision || !$('approve').checked;
  }
  async function refresh() {
    const token=++serial;
    revision='';draft=null;
    notice('');
    $('approve').checked=false;
    $('approve').disabled=true;
    $('problem').hidden=true;
    $('count').textContent='';
    $('version').textContent='';
    $('preview').replaceChildren();
    canExport();
    try {
      const parsed=parse(source.value);
      preview(parsed);
      const id=await version(parsed);
      if(serial!==token)return;
      revision=id;draft=parsed;
      $('approve').disabled=false;
      $('count').textContent=draft.steps.length+' 步 · '+(draft.lang==='en'?'英文版':'中文版');
      $('version').textContent='版本 '+revision.slice(0,8);
    }catch(err){
      if(serial!==token)return;
      $('problem').hidden=false;
      $('diagnosis').textContent=err.message;
      errorLine=err.line;
      $('goto').hidden=!errorLine;
    }
    renderResults();
  }
  $('goto').onclick=()=>locate(errorLine);
  $('approve').onchange=canExport;
  source.oninput=refresh;
  function download(text,type,name) {
    const url=URL.createObjectURL(new Blob([text],{type}));
    const link=make('a','');
    link.href=url;link.download=name;link.click();
    setTimeout(()=>URL.revokeObjectURL(url),3000);
  }
  $('save').onclick=()=>{
    download(source.value,'text/markdown;charset=utf-8','manual-'+(revision.slice(0,8)||'draft')+'.md');
    saved=source.value;
  };
  $('open').onclick=()=>$('file').click();
  $('file').onchange=async event=>{
    const file=event.target.files[0];
    event.target.value='';
    if(!file)return;
    const token=serial;
    try{
      if(file.size>maxBytes)throw Error('源稿不能超过 64 KiB。');
      const text=new TextDecoder('utf-8',{fatal:true}).decode(await file.arrayBuffer());
      if(token!==serial)return;
      if(source.value!==saved && !confirm('将替换还没下载的改动。确定打开另一份源稿吗？'))return;
      source.value=text;
      saved=source.value;
      await refresh();
    }catch(err){notice(err instanceof TypeError?'无法读取，请使用 UTF-8 格式的 .md。':err.message);}
  };
  $('export').onclick=async()=>{
    if(!revision||!$('approve').checked)return;
    const token=serial;
    $('export').disabled=true;
    try{
      const text=await exportPage(draft);
      if(token===serial && $('approve').checked){
        download(text,'text/html;charset=utf-8','trial-'+revision.slice(0,8)+'.html');
        notice('已请求下载。请先试开文件，再交给同事，别忘了另存 .md 源稿。');
      }
    }catch(err){notice(err.message);}finally{canExport();}
  };
  $('trials').onchange=async event=>{
    const files=Array.from(event.target.files);
    event.target.value='';
    if(!files.length||!revision)return;
    const token=serial;
    $('trials').disabled=true;
    lastBatch=null;
    $('report').replaceChildren();
    notice('');
    try{
      if(files.length>150||files.some(file=>file.size>4096))throw Error('最多 150 份回条，每份不能超过 4 KiB。');
      const records=await Promise.all(files.map(async file=>JSON.parse(await file.text())));
      if(token!==serial)return;
      lastBatch={revision,result:summarize(records,revision,draft.steps.length)};
      renderResults();
    }catch(err){
      notice(err instanceof SyntaxError?'不是有效的 JSON 回条，本次未汇总。':err.message);
    }finally{$('trials').disabled=!revision;}
  };
  window.addEventListener('beforeunload',event=>{
    if(source.value!==saved){
      event.preventDefault();
      event.returnValue=true;
    }
  });
  refresh();
})();
