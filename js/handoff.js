'use strict';
// A deliberately small handover language. Treat all user lines as plain text.
(function(scope){
  const schema='hank.handoff/1';
  const maxBytes=64*1024;
  function parse(text) {
    if (typeof text!=='string' || new TextEncoder().encode(text).length>maxBytes)
      throw Error('请使用 64 KiB 以内的 UTF-8 文本。');
    const steps=[];
    const fail=(line,reason)=>{throw Object.assign(Error('第 '+line+' 行：'+reason),{line});};
    let title='',goal='',step=null,lang='zh-CN';
    for(const [index,raw] of text.replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n').split('\n').entries()){
      const line=index+1;
      const item=raw.trim();
      if (!item) continue;
      if (item.length>420) fail(line,'请把长句拆成几条，每行不超过 420 字符。');
      if (/[\x00-\x08\x0b-\x1f\u202a-\u202e\u2066-\u2069]/.test(item)) fail(line,'请移除控制字符。');
      if (item.startsWith('# ')){
        if (title) fail(line,'只需要一个 # 主标题。');
        title=item.slice(2).trim();
      } else if (!title) fail(line,'请先写 # 手册标题。');
      else if (/^>\s*(?:目标|Goal)[：:]/.test(item)){
        if (step || goal) fail(line,'目标只写一次，放在主标题之后、步骤之前。');
        if (/^>\s*Goal[：:]/.test(item)) lang='en';
        goal=item.replace(/^>\s*(?:目标|Goal)[：:]\s*/,'');
        if (!goal) fail(line,'写明接手人要完成什么。');
      } else if(item.startsWith('## ')){
        const name=item.slice(3).trim();
        if(steps.length>=24) fail(line,'最多 24 步，请拆成两份手册。');
        if(steps.some(s=>s.name===name)) fail(line,'步骤名重复，换成可以定位的动作。');
        step={name, actions:[], check:'', hint:'', line};
        steps.push(step);
      } else if(!step) fail(line,'请用 ## 开始第一步。');
      else if(/^(?:[-*]|\d+[.、])\s+/.test(item)){
        if(step.actions.length>=12) fail(line,'单步最多 12 条操作，请新增步骤。');
        step.actions.push(item.replace(/^(?:[-*]|\d+[.、])\s+/,''));
      } else if(/^>\s*(验收|卡住|Check|Hint)[：:]/.test(item)){
        const [,label,value]=item.match(/^>\s*(验收|卡住|Check|Hint)[：:]\s*(.*)$/);
        const key=['验收','Check'].includes(label)?'check':'hint';
        if(!value || step[key]) fail(line,'“'+label+'”每步写一条，不能为空或重复。');
        step[key]=value;
      } else fail(line,'操作用 - 开头，其余说明用 > 验收：或 > 卡住：。');
    }
    if(!title) fail(1,'先用 # 写标题。');
    if(!goal) fail(1,'在步骤前添加 > 目标：说明预期结果。');
    if(!steps.length) fail(1,'至少用 ## 写一步。');
    for(const s of steps){
      if(!s.actions.length) fail(s.line,'“'+s.name+'”缺操作。用 - 写第一条。');
      if(!s.check) fail(s.line,'“'+s.name+'”缺 > 验收：如何判断完成？');
      if(!s.hint) fail(s.line,'“'+s.name+'”缺 > 卡住：遇到问题怎么办？');
    }
    return {title,goal,steps,lang};
  }

  async function hash(text) {
    if(!globalThis.crypto?.subtle) throw Error('本浏览器不支持版本校验，请在新版浏览器本地打开或用 HTTPS。');
    const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(text));
    return new Uint8Array(digest);
  }
  async function version(manual) {
    const steps=manual.steps.map(({name,actions,check,hint})=>({name,actions,check,hint}));
    return Array.from(await hash(JSON.stringify([schema,manual.lang,manual.title,manual.goal,steps])),
      b=>b.toString(16).padStart(2,'0')).join('');
  }

  const keys=['solo','aided','unclear','access','mismatch'];
  function summarize(receipts,revision,count) {
    if(!Array.isArray(receipts)|| !receipts.length || receipts.length>150)
      throw Error('请选择 1–150 份试读回条。');
    if(!Number.isInteger(count)||count<1||count>24||!/^[0-9a-f]{64}$/.test(revision))
      throw Error('当前手册版本无效。');
    const rows=Array.from({length:count},(_,i)=>({i,entered:0,solo:0,aided:0,unclear:0,access:0,mismatch:0,stops:0}));
    const sessions=new Set();
    for(const item of receipts) {
      if(!item || Object.keys(item).sort().join()!=='revision,schema,session,trail' || item.schema!==schema ||
          typeof item.session!=='string' || !/^[a-f0-9]{32}$/.test(item.session) ||
          !Array.isArray(item.trail) || !item.trail.length || item.trail.length>count)
        throw Error('回条格式或步数不正确，请重新选择整批。');
      if(item.revision!==revision) throw Error('混入其他版本，请打开对应的 Markdown，或只选当前版本回条。');
      if(sessions.has(item.session)) throw Error('发现重复试读号，请从这批文件中去掉副本。');
      sessions.add(item.session);
      for(const [i,status] of item.trail.entries()){
        const end=i===item.trail.length-1;
        const stopped=['unclear','access','mismatch'].includes(status);
        if(!keys.includes(status) || (stopped && !end) || (!stopped && end && i!==count-1))
          throw Error('回条步骤不完整，或中止后仍有操作。');
        const row=rows[i];
        row.entered++;
        row[status]++;
        if(stopped) row.stops++;
      }
    }
    // Rank only the evidence observed. Unreached steps have no denominator.
    const rank=rows.filter(r=>r.entered && (r.stops || r.aided))
      .sort((a,b)=>b.stops-a.stops || b.aided-a.aided || a.i-b.i);
    return {trials:sessions.size,rows,focus:rank.length?rank[0].i:null};
  }

  function escape(text){
    const map={'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'};
    return text.replace(/[&<>"']/g,ch=>map[ch]);
  }

  // Self-contained reader. Values from the author's input never enter JS source.
  function reader(){
    'use strict';
    const $=id=>document.getElementById(id);
    const steps=[...document.querySelectorAll('article')];
    const english=document.documentElement.lang==='en';
    const labels=english
      ? {solo:'Done without help',aided:'Done with a hint',unclear:'Unclear step',access:'Missing resources',mismatch:'Different result'}
      : {solo:'独立完成',aided:'提示后完成',unclear:'步骤不清',access:'缺少条件',mismatch:'结果不符'};
    const trail=[];
    const session=Array.from(crypto.getRandomValues(new Uint8Array(16)),v=>v.toString(16).padStart(2,'0')).join('');
    function show(){
      const index=trail.length;
      $('meter').textContent=english?'Step '+(index+1)+' of '+steps.length:'第 '+(index+1)+' 步 / 共 '+steps.length+' 步';
      steps.forEach((node,i)=>{node.hidden=i!==index;});
      steps[index].querySelector('h2').focus();
      $('hint').hidden=false;
      $('done').textContent=labels.solo;
      $('stop').open=false;
      window.scrollTo(0,0);
    }
    function mark(value){
      if($('actions').hidden)return;
      trail.push(value);
      if(['solo','aided'].includes(value) && trail.length<steps.length) return show();
      $('actions').hidden=true;
      $('finish').hidden=false;
      $('meter').textContent=['solo','aided'].includes(value)
        ? (english?'Trial complete':'试读结束')
        : (english?'Stopped at step '+trail.length:'停在第 '+trail.length+' 步');
      trail.forEach((status,i)=>{
        const item=document.createElement('li');
        item.textContent=steps[i].querySelector('h2').textContent+' · '+labels[status];
        $('results').append(item);
      });
      $('finish-title').focus();
    }
    $('hint').onclick=()=>{
      steps[trail.length].querySelector('aside').hidden=false;
      $('hint').hidden=true;
      $('done').textContent=labels.aided;
    };
    $('done').onclick=()=>mark($('hint').hidden?'aided':'solo');
    document.querySelectorAll('button[data-stop]').forEach(btn=>btn.onclick=()=>mark(btn.dataset.stop));
    $('save').onclick=()=>{
      const record={schema:document.body.dataset.schema,revision:document.body.dataset.revision,session,trail};
      const url=URL.createObjectURL(new Blob([JSON.stringify(record)],{type:'application/json'}));
      const target=document.createElement('a');
      target.href=url;
      target.download='trial-'+record.revision.slice(0,8)+'-'+session.slice(0,8)+'.json';
      target.click();
      setTimeout(()=>URL.revokeObjectURL(url),3000);
    };
    show();
  }

  async function exportPage(manual) {
    const english=manual.lang==='en';
    const choose=(zh,en)=>english?en:zh;
    const rev=await version(manual);
    const js='('+reader.toString().replace(/\r\n?/g,'\n')+')();';
    const digest=btoa(String.fromCharCode(...await hash(js)));
    const items=manual.steps.map((s,i)=>
      '<article><h2 tabindex="-1">'+(i+1)+' · '+escape(s.name)+'</h2><ol>'+
      s.actions.map(line=>'<li>'+escape(line)+'</li>').join('')+'</ol>'+
      '<p class="check"><b>'+choose('验收','Check')+'</b>　'+escape(s.check)+'</p>'+
      '<aside hidden><b>'+choose('提示','Hint')+'</b>　'+escape(s.hint)+'</aside></article>').join('');
    return `<!doctype html>
<html lang="${english?'en':'zh-CN'}">
<meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'sha256-${digest}'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${escape(manual.title)} · ${choose('交接试读','Handoff trial')}</title>
<style>
body{font:17px/1.7 system-ui,sans-serif;max-width:670px;padding:3vw 5vw;margin:auto;background:#fffcf5;color:#171713;overflow-wrap:anywhere}
h1,h2{line-height:1.3}h1{font-size:clamp(25px,5vw,40px)}h2{font-size:22px}
main{border-block:3px solid;padding-block:.8em}li{margin-block:.65em}
#meter{color:#1548bd;font-weight:bold}
aside,.check{background:#ffe572;padding:1em}.check{background:#e9efff}
button{cursor:pointer;min-height:44px;font:inherit;font-weight:bold;border:2px solid #171713;padding:.5rem .8rem;background:white;color:#171713;margin:4px 4px 4px 0}
button:focus-visible,summary:focus-visible{outline:3px solid #b42c22;outline-offset:3px}
#save,#done{background:#1548bd;color:white}summary{padding:.7rem 0;cursor:pointer}
footer{border-top:2px solid;padding-top:1rem;margin-top:2rem;font-size:.85em}
@media print{article[hidden],aside[hidden]{display:block}#actions,#meter,#finish{display:none}article{break-inside:avoid}}
</style>
<body data-schema="${schema}" data-revision="${rev}">
<header><small>${choose('交接试读　/　版本','Handoff trial / version')} ${rev.slice(0,8)}</small><h1>${escape(manual.title)}</h1>
<p>${escape(manual.goal)}</p><p id="meter" role="status"></p></header>
<main>${items}</main>
<noscript>${choose('此浏览器未启用脚本，可阅读全部步骤，无法记录选择。','Scripts are off. You can read all steps but cannot record decisions.')}</noscript>
<section id="actions"><p>${choose('先按手册操作，再判断是否达到上面的验收条件。遇到问题可以看提示或停止。','Try the step first. Check the result, ask for a hint or stop.')}</p>
<button id="done">${choose('独立完成','Done without help')}</button><button id="hint">${choose('看提示','Show hint')}</button>
<details id="stop"><summary>${choose('这一步做不下去，停止试读','I cannot continue. Stop the trial.')}</summary>
<button data-stop="unclear">${choose('步骤不清','Unclear step')}</button><button data-stop="access">${choose('缺少条件','Missing resources')}</button><button data-stop="mismatch">${choose('结果不符','Different result')}</button></details></section>
<section id="finish" hidden><h2 tabindex="-1" id="finish-title">${choose('这次走到了哪里？','How far did you get?')}</h2>
<ol id="results"></ol><button id="save">${choose('下载试读回条','Download feedback')}</button>
<p>${choose('回条只含格式和内容版本号、随机试读号、各步选择代码。没有正文和姓名。由你决定是否交还作者，不会自动发送。','The feedback file contains version identifiers, a random trial ID and your choices. No names or manual text. You decide whether to send it to the author.')}</p></section>
<footer>HANK · ai-weapon / ${choose('非商用教学模板 · 只试读可信内容。刷新会从头开始；打印可看全文和提示。','Non-commercial teaching template. Use trusted materials. Reload to restart. Print to see all steps and hints.')}</footer>
<script>${js}</script></body></html>`;
  }
  const api={parse,version,summarize,exportPage,schema,maxBytes};
  if(typeof module==='object') module.exports=api;
  else scope.Handoff=api;
})(globalThis);
