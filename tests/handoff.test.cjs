'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {createHash}=require('node:crypto');
const {readFileSync}=require('node:fs');
const path=require('node:path');
const {parse,version,summarize,exportPage,schema}=require('../js/handoff');
const demo=readFileSync(path.join(__dirname,'../studio.html'),'utf8').match(/<textarea[^>]*>([\s\S]*?)<\/textarea>/)[1];

test('missing acceptance and malformed input point to the cause',()=>{
  assert.throws(()=>parse('正文'),e=>e.line===1);
  assert.throws(()=>parse(demo.replace(/^> 验收：.*$/m,'')),e=>e.line===4&&e.message.includes('验收'));
  assert.throws(()=>parse(demo+'\n## 布置两条队伍'),/重复/);
  assert.throws(()=>parse(demo+'\n> 目标：改变'),/目标/);
  assert.throws(()=>parse('字'.repeat(24000)),/64 KiB/);
  assert.throws(()=>parse(demo+'\n- '+ 'a'.repeat(425)),/拆成/);
});

test('canonical identity ignores empty lines, bullet syntax and CRLF but not a changed hint',async()=>{
  const expected=await version(parse(demo));
  assert.equal(await version(parse('\uFEFF'+demo.replaceAll('- ','1. ').replaceAll('\n','\r\n\r\n'))),expected);
  assert.notEqual(await version(parse(demo.replace('白纸','黄纸'))),expected);
});

test('reader exports text not interpreted markup; embedded program hash matches its bytes',async()=>{
  const html=await exportPage(parse(demo.replace('两个指示牌','<b>两个</b>指示牌 & 新人')));
  assert.match(html,/&lt;b&gt;两个&lt;\/b&gt;指示牌 &amp; 新人/);
  assert.ok(!html.includes('<b>两个</b>'));
  const js=html.match(/<script>([\s\S]*?)<\/script>/)[1];
  assert.ok(!js.includes('指示牌'));
  assert.ok(html.includes('sha256-'+createHash('sha256').update(js).digest('base64')));
});

const revision='1'.repeat(64);
const record=(n,trail)=>({schema,session:n.toString(16).padStart(32,'0'),revision,trail});
test('a trial can stop at any step, but cannot skip one or continue after a stop',()=>{
  const input=[record(1,['solo','access']),record(2,['aided','solo','unclear']),record(3,['mismatch'])];
  const result=summarize(input,revision,3);
  assert.deepEqual(result.rows.map(r=>r.entered),[3,2,1]);
  assert.equal(result.focus,0);
  assert.equal(summarize([input[0]],revision,3).rows[2].entered,0);
  assert.equal(summarize([record(4,['solo','solo','solo'])],revision,3).focus,null);
  for(const list of [['solo'],[],['access','solo'],['other'],['unclear','access']])
    assert.throws(()=>summarize([record(5,list)],revision,3));
});

test('duplicate, extra fields, oversized and mixed-revision inputs reject whole submission',()=>{
  const good=record(1,['unclear']);
  for(const bad of [good,{...good,location:'private'},{...good,revision:'2'.repeat(64)}])
    assert.throws(()=>summarize([good,bad],revision,3));
  assert.throws(()=>summarize(Array(151).fill(good),revision,3));
});

test('integration: shipped lesson to versioned trial HTML, 150 trials to the right source step',async()=>{
  const lesson=parse(demo);
  const html=await exportPage(lesson);
  const pin=html.match(/data-revision="([a-f0-9]{64})"/)[1];
  assert.equal(pin,await version(lesson));
  const records=Array.from({length:150},(_,i)=>({...record(i,i<80?['solo','mismatch']:['solo','solo','aided']),revision:pin}));
  const result=summarize(JSON.parse(JSON.stringify(records)),pin,lesson.steps.length);
  assert.equal(result.focus,1);
  assert.equal(result.rows[2].entered,70);
  assert.equal(result.rows[1].stops,80);
  assert.equal(lesson.steps[result.focus].name,'演练正常签到');
  assert.equal(demo.split('\n')[lesson.steps[result.focus].line-1],'## 演练正常签到');
});

test('English labels choose a distinct handoff locale without translating source content',async()=>{
  const translated=demo.replace('目标：','Goal:').replaceAll('验收：','Check:').replaceAll('卡住：','Hint:');
  const en=parse(translated);
  assert.equal(en.lang,'en');
  assert.notEqual(await version(parse(demo)),await version(en));
  const html=await exportPage(en);
  assert.match(html,/<html lang="en">/);
  assert.match(html,/Download feedback/);
  assert.ok(html.includes('练习 07'));
});
