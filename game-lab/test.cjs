const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const js=fs.readFileSync(__dirname+'/demo.html','utf8').split('<script>')[1].split('</script>')[0];
const store=new Map(),el=()=>({append(){},replaceChildren(){}});
function boot(){const c=vm.createContext({assert,panel:el(),gallery:el(),document:{createElement:el},alert:assert.fail,localStorage:{setItem:(k,v)=>store.set(k,v),getItem:k=>store.get(k)}});vm.runInContext(js,c);return x=>vm.runInContext(x,c)}
const run=boot();run(`assert.equal([29,30,59,60,84,85].map(stage).join(),'0,1,1,2,2,3');assert.equal(migrate({heroines:{lin:{trust:42}}}).heroines.lin.lust,10)`);
for(const id of ['lin','yu']){
 const ends=new Set();for(let mask=0;mask<128;mask++)ends.add(run(`reset();s.route='${id}';enter();for(let j=0;j<7;j++)choose((${mask}>>j)&1);assert.equal(s.cg.length,4);assert.ok(s.endingId);s.endingId`));assert.equal(ends.size,3);
}
const before=run('JSON.stringify(s)');assert.equal(boot()('load();choose(0);JSON.stringify(s)'),before);console.log('PASS: gates, migration, 256 paths, 6 route endings, gallery, reload, idempotence');
