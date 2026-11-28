import {test} from 'node:test';
import {randomBytes} from 'node:crypto';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {createServer} from 'node:net';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {once} from 'node:events';
test('HTTP login, origin, access control and invalid session input',async()=>{
  const temp=await mkdtemp(join(tmpdir(),'vo-web-test-'));
  const server=createServer();server.listen(0,'127.0.0.1');await once(server,'listening');const port=server.address().port;await new Promise(r=>server.close(r));
  const password='test-password-long-enough-for-login',origin=`http://127.0.0.1:${port}`;
  const child=spawn(process.execPath,['web/server.js'],{env:{...process.env,PORT:String(port),DATA_DIR:temp,DASHBOARD_PASSWORD:password,SESSION_SECRET:randomBytes(32).toString('hex'),NODE_ENV:'test'},stdio:['ignore','pipe','pipe']});
  try {
    await new Promise((resolve,reject)=>{const timer=setTimeout(()=>reject(new Error('server startup timeout')),10000);child.stdout.on('data',d=>{if(String(d).includes('siap di port')){clearTimeout(timer);resolve();}});child.on('exit',code=>{clearTimeout(timer);reject(new Error('server exited '+code));});});
    let r=await fetch(origin+'/health');assert.equal(r.status,200);
    r=await fetch(origin+'/api/sessions');assert.equal(r.status,401);
    r=await fetch(origin+'/api/login',{method:'POST',headers:{'Content-Type':'application/json',Origin:'https://evil.test'},body:JSON.stringify({password})});assert.equal(r.status,403);
    r=await fetch(origin+'/api/login',{method:'POST',headers:{'Content-Type':'application/json',Origin:origin},body:JSON.stringify({password})});assert.equal(r.status,200);const cookie=r.headers.get('set-cookie').split(';')[0];
    r=await fetch(origin+'/api/sessions',{headers:{cookie}});assert.equal(r.status,200);assert.deepEqual((await r.json()).sessions,[]);
    r=await fetch(origin+'/api/sessions',{method:'POST',headers:{'Content-Type':'application/json',Origin:origin,cookie},body:JSON.stringify({phone:'bad'})});assert.equal(r.status,400);
    r=await fetch(origin+'/api/logout',{method:'POST',headers:{Origin:origin,cookie}});assert.equal(r.status,200);
  } finally {child.kill('SIGTERM');await once(child,'exit').catch(()=>{});await rm(temp,{recursive:true,force:true});}
});
