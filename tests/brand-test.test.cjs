const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const path=require('node:path'),root=path.join(__dirname,'..');
const data=JSON.parse(fs.readFileSync(path.join(root,'brand-test-data.json'),'utf8'));
class Element{constructor(){this.children=[];this.events={};this.hidden=true;this.disabled=false;this.textContent='';this.checked=false;}addEventListener(n,f){this.events[n]=f;}append(...es){this.children.push(...es);}replaceChildren(){this.children=[];}focus(){}}
async function run(answers,mode){
 const ids=new Map();const get=id=>{if(!ids.has(id))ids.set(id,new Element());return ids.get(id);};let sent;
 const context={window:{BRAND_TEST_CONFIG:{endpoint:'http://localhost/mock-only'}},document:{getElementById:get,createElement:()=>new Element(),createTextNode:t=>({textContent:t})},location:{search:'?utm_source=local-test'},URLSearchParams,URL,Date,Math,Array,Object,Error,TypeError,AbortSignal,crypto:require('node:crypto').webcrypto,FormData:class{get(k){return {name:'Тестовый',surname:'Участник',phone:'+7 999 123-45-67',email:'preview@example.invalid',website:'',consent:'on'}[k];}},fetch:async(url,options)=>{
 if(url==='brand-test-data.json')return {ok:true,json:async()=>data};
 assert.equal(url,'http://localhost/mock-only');sent=JSON.parse(options.body);
 if(mode==='network')throw new TypeError('Network failure');
 return {ok:mode!=='failure',json:async()=>{if(mode==='invalid-json')throw new SyntaxError('invalid');return {ok:mode!=='failure'};}};
 }};
 vm.runInNewContext(fs.readFileSync(path.join(root,'brand-test.js'),'utf8'),context);
 await new Promise(setImmediate);get('start').events.click();
 assert.equal(get('next').disabled,true);
 for(let i=0;i<8;i++){get('options').children[answers[i]].children[0].events.change();get('next').events.click();}
 assert.equal(get('registration').hidden,false);assert.equal(get('results').hidden,true);
 const form={reportValidity:()=>true,reset:()=>{}};
 await get('registrationForm').events.submit({preventDefault(){},target:form});
 return {get,sent};
}
(async()=>{
 let r=await run(Array(8).fill(0),'success');assert.equal(r.get('results').hidden,false);assert.equal(r.get('resultCards').children.length,1);assert.equal(r.get('resultCards').children[0].children[0].textContent,data.results[0].title);assert.match(r.sent['Вопрос 1'],/Ответ:/);assert.equal(r.sent.name,'Тестовый');assert.equal(r.sent.surname,'Участник');assert.equal(r.sent.phone,'+7 999 123-45-67');assert.equal(r.sent.email,'preview@example.invalid');assert.equal('telegram' in r.sent,false);assert.equal(r.sent._subject,'Результат теста — Будь брендом');assert.match(r.sent['Согласие на обработку данных'],/2026-12-13-v2/);
 r=await run([0,1,2,3,0,1,2,3],'success');assert.equal(r.get('resultCards').children.length,4);
 for(const mode of ['failure','network','invalid-json']){r=await run(Array(8).fill(2),mode);assert.equal(r.get('results').hidden,true);assert.ok(r.get('formError').textContent);assert.equal(r.get('submit').disabled,false);}
 console.log('PASS: result gate, single priority, all ties, notification payload, HTTP/network/JSON failures. No network or email used.');
})().catch(e=>{console.error(e);process.exit(1);});
