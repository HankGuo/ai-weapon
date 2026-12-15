'use strict';
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const fs=require('node:fs');
const {join}=require('node:path');
const {pathToFileURL}=require('node:url');
const assert=require('node:assert/strict');

async function run(){
  const folder=fs.mkdtempSync(join(require('node:os').tmpdir(),'handoff-'));
  const errors=[];
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined});
  async function page(width){
    const p=await browser.newPage({viewport:{width,height:840}});
    p.setDefaultTimeout(5000);
    p.on('pageerror',error=>errors.push(error.message));
    p.on('request',req=>{if(req.url().startsWith('http'))errors.push(req.url());});
    p.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
    return p;
  }
  async function save(p,button) {
    const [download]=await Promise.all([p.waitForEvent('download'),p.locator(button).click()]);
    const path=join(folder,download.suggestedFilename());
    await download.saveAs(path);
    return path;
  }
  async function reader(html,width,stop){
    const p=await page(width);
    await p.goto(pathToFileURL(html).href);
    assert.equal(await p.locator('article:visible').count(),1);
    assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
    await p.locator('#done').click();
    if(stop) {
      await p.locator('#stop summary').click();
      await p.locator('[data-stop="access"]').click();
      assert.match(await p.locator('#meter').innerText(),/停在第 2 步/);
    }else{
      await p.locator('#hint').click();
      assert.equal(await p.locator('#done').innerText(),'提示后完成');
      await p.locator('#done').click();
      await p.locator('#done').click();
      assert.equal(await p.locator('#results li').count(),3);
    }
    const path=await save(p,'#save');
    const record=fs.readFileSync(path,'utf8');
    assert.ok(!record.includes('签到'));
    assert.deepEqual(JSON.parse(record).trail,stop?['solo','access']:['solo','aided','solo']);
    await p.emulateMedia({media:'print'});
    assert.equal(await p.locator('article:visible').count(),3);
    await p.close();
    return path;
  }
  try{
    const author=await page(1250);
    const entry=pathToFileURL(join(__dirname,'../index.html')).href;
    await author.goto(entry);
    assert.equal(await author.locator('.page').count(),29);
    await author.keyboard.press('ArrowRight');
    assert.equal(await author.locator('.page-counter').textContent(),'2 / 29');
    await author.locator('.toc-toggle').click();
    await author.locator('nav .lab-link').click();
    await author.locator('#version:not(:empty)').waitFor();
    const input=author.locator('#source');
    const sample=await input.inputValue();
    await input.fill(sample.replace(/^> 验收：.*$/m,''));
    assert.ok(await author.locator('#problem').isVisible());
    assert.ok(await author.locator('#export').isDisabled());
    await author.locator('#goto').click();
    assert.match(await input.evaluate(t=>t.value.slice(t.selectionStart,t.selectionEnd)),/^## 布置/);
    await input.fill(sample);
    await author.locator('#approve').check();
    const md=await save(author,'#save');
    const html=await save(author,'#export');
    assert.equal(fs.readdirSync(folder).length,2);
    console.log('PASS author: index → lesson → source diagnostic → Markdown + standalone HTML');
    const one=await reader(html,375,true);
    const two=await reader(html,1280,false);
    console.log('PASS readers: mobile stops at 2, desktop asks for a hint then finishes, print all');
    const review=await page(380);
    await review.goto(entry);
    await review.locator('.active .lab-link').click();
    await review.locator('#file').setInputFiles(md);
    await review.locator('#version:not(:empty)').waitFor();
    await review.locator('#measure').click();
    const importFiles=files=>review.locator('#trials').setInputFiles(files);
    await importFiles([one,two]);
    await review.locator('#report button').waitFor();
    assert.match(await review.locator('#report article').nth(2).innerText(),/走到这里 1 \/ 2/);
    assert.ok(await review.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
    await review.locator('#report button').click();
    assert.equal(await review.locator('#source').evaluate(t=>t.value.slice(t.selectionStart,t.selectionEnd)),'## 演练正常签到');
    await review.locator('#source').fill(sample.replace('练习 07','练习 08'));
    await review.locator('#version:not(:empty)').waitFor();
    await review.locator('#measure').click();
    await review.getByText(/不适用于当前稿/).waitFor();
    await importFiles([one]);
    await review.getByText(/混入其他版本/).waitFor();
    await review.locator('#write').click();
    review.once('dialog',d=>d.accept());
    const original=await author.locator('#version').textContent();
    await review.locator('#file').setInputFiles(md);
    await review.getByText(original,{exact:true}).waitFor();
    await review.locator('#measure').click();
    await importFiles([one,one]);
    await review.getByText(/发现重复试读号/).waitFor();
    assert.equal(await review.locator('#report article').count(),0);
    await author.locator('#file').setInputFiles(join(__dirname,'../example.en.md'));
    await author.getByText('2 步 · 英文版').waitFor();
    await author.locator('#approve').check();
    const en=await page(390);
    await en.goto(pathToFileURL(await save(author,'#export')).href);
    await en.getByRole('button',{name:'Done without help'}).click();
    await en.getByRole('button',{name:'Show hint'}).click();
    await en.getByRole('button',{name:'Done with a hint'}).click();
    const path=await save(en,'#save');
    assert.deepEqual(JSON.parse(fs.readFileSync(path,'utf8')).trail,['solo','aided']);
    console.log('PASS English manual import, standalone reader, hint and receipt');
    assert.deepEqual(errors,[]);
    console.log('PASS author: cohort → target step → version change → old/duplicate refusal; zero HTTP');
  }finally{await browser.close();fs.rmSync(folder,{recursive:true,force:true});}
}
run().catch(error=>{console.error(error);process.exitCode=1;});
