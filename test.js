const {test}=require('node:test');
const assert=require('node:assert/strict');
const http=require('node:http');
test('Página pública, API, sinal do jogo e isolamento',async t=>{
  const probe=http.createServer((req,res)=>{
    assert.equal(req.url,'/v1/join');
    res.end(JSON.stringify({protocol:2259,players:4,maxPlayers:10}));
  });
  const bind=server=>new Promise(resolve=>{
    server.listen(0,'127.0.0.1',()=>resolve(server.address().port));
    t.after(()=>server.close());
  });
  process.env.MC_HOST='127.0.0.1';
  process.env.MC_PORT=String(await bind(probe));
  process.env.HEARTBEAT_SECRET='fixture';
  const root='http://127.0.0.1:'+await bind(require('./server'));
  const get=async url=>fetch(root+url);
  const status=async()=> (await get('/api/status')).json();
  const html=await (await get('/')).text();
  assert.ok(html.includes('minecraft://?addExternalServer=ReloadMine|127.0.0.1:'+process.env.MC_PORT));
  assert.match(html,/<link rel="icon"[^>]+href="\/reload.png"/);
  assert.equal((await get('/favicon.ico')).headers.get('content-type'),'image/png');
  for(const file of ['/site.js','/site.css','/reload.png','/coroa.svg','/healthz'])assert.equal((await get(file)).status,200);
  for(const file of ['/admin','/api/chat','/server.js','/monitor-config.json'])assert.equal((await get(file)).status,404);
  assert.equal((await status()).playersOnline,4);
  const send=(value,secret='fixture')=>fetch(root+'/api/heartbeat',{method:'POST',headers:{'x-heartbeat-secret':secret},body:JSON.stringify(value)});
  assert.equal((await send({},'invalid')).status,401);
  assert.equal((await send({state:'bad'})).status,400);
  assert.equal((await send({state:'online',playersOnline:1,playerNames:['Teste'],inventory:['x'],chat:'private'})).status,200);
  const data=await status();
  assert.equal(data.source,'heartbeat');
  assert.deepEqual(data.playerNames,['Teste']);
  assert.equal(data.chat,undefined);
  assert.equal(data.inventory,undefined);
  await send({state:'offline',playerNames:['Teste']});
  assert.deepEqual((await status()).playerNames,[]);
});
