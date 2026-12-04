// Filtro por socio en la lista de Préstamos: Todos / Míos / cada socio. Solo el dueño lo ve.
const { chromium } = require('playwright-core');
const http=require('http'), fs=require('fs'), path=require('path');
const ROOT=path.join(__dirname,'..');
const server=http.createServer((req,res)=>{let f=path.join(ROOT,req.url==='/'?'index.html':req.url.split('?')[0]);
  if(!fs.existsSync(f)){res.writeHead(404);res.end();return;}
  res.writeHead(200,{'Content-Type':{'.html':'text/html','.js':'text/javascript'}[path.extname(f)]||'text/plain'});res.end(fs.readFileSync(f));});
const datos=`(async()=>{
  S.settings.socios=[{id:'s1',nombre:'Debora',pct:50},{id:'s2',nombre:'Monica',pct:40}];
  await setCuentaSocio('s1','debora','debo1234');
  S.clients=[{id:'C1',nombre:'Cliente Mio'},{id:'C2',nombre:'De Debora',gestorId:'s1'},{id:'C3',nombre:'De Monica',gestorId:'s2'}];
  const t=todayStr(), d=n=>ymd(new Date(pd(t).getTime()+n*86400000));
  const mk=(id,cid,g,monto,st)=>({id,clientId:cid,tipo:'personal',monto,interes:100,total:monto*2,frecuencia:'semanal',
    inicio:d(-7),createdAt:Date.now(),status:st||'activo',gestorId:g,gestorPct:g?50:undefined,
    cuotas:[{n:1,vence:d(7),monto:monto*2,pagos:st==='pagado'?[{t:Date.now(),monto:monto*2,mora:0,cobrador:0}]:[]}]});
  S.loans=[mk('M1','C1',null,100000),mk('M2','C1',null,50000,'pagado'),mk('D1','C2','s1',200000),mk('O1','C3','s2',300000)];
  S.loans.forEach(l=>saveLoan(l));
})()`;
(async()=>{
  await new Promise(r=>server.listen(9067,r));
  const browser=await chromium.launch({executablePath:'/opt/pw-browsers/chromium'});
  const errores=[];
  const page=await (await browser.newContext({viewport:{width:430,height:950}})).newPage();
  page.on('pageerror',e=>errores.push(e.message)); page.on('dialog',d=>d.accept());
  await page.goto('http://localhost:9067/');
  await page.fill('#lk-user','lautaro');await page.fill('#lk-pass','clave1234');await page.fill('#lk-pass2','clave1234');
  await page.click('#lk-create');await page.waitForTimeout(600);
  await page.evaluate(datos);await page.waitForTimeout(600);
  await page.click('.tabs button[data-v="prestamos"]');await page.waitForTimeout(600);
  const ver=()=>page.evaluate(()=>({ids:$$('#view [data-loan],#view [data-selcierre]').map(e=>e.dataset.loan||e.dataset.selcierre),
    prestado:($('#view .balgrid .bn')||{}).textContent,chips:$$('[data-pg]').map(b=>b.textContent.trim()),
    aviso:/Mostrando solo/.test($('#view').textContent)}));
  let v=await ver();
  console.log('1) Todos:',JSON.stringify(v));
  if(v.chips.length!==4)throw new Error('Deberian estar Todos, Míos, Débora y Mónica');
  if(v.ids.sort().join()!=='D1,M1,O1')throw new Error('Activos de todos: '+v.ids);
  await page.click('[data-pg="mios"]');await page.waitForTimeout(400);
  v=await ver(); console.log('2) Míos:',JSON.stringify(v));
  if(v.ids.join()!=='M1'||v.prestado!=='$ 100.000'||!v.aviso)throw new Error('Solo lo mío, con sus totales');
  await page.click('[data-lf="todos"]');await page.waitForTimeout(400);
  v=await ver(); if(v.ids.sort().join()!=='M1,M2')throw new Error('Con "Todos los estados" sigue siendo solo lo mío: '+v.ids);
  console.log('3) Míos + todos los estados:',JSON.stringify(v.ids),'OK');
  await page.click('[data-pg="s1"]');await page.waitForTimeout(400);
  v=await ver(); console.log('4) Débora:',JSON.stringify(v.ids));
  if(v.ids.join()!=='D1')throw new Error('Solo lo de Débora');
  // cerrar varios respeta el filtro
  await page.click('[data-lf="activos"]');await page.waitForTimeout(300);
  await page.click('#cie-modo');await page.waitForTimeout(300);await page.click('#cie-todos');await page.waitForTimeout(300);
  const sel=await page.evaluate(()=>[...cierreSel]);
  console.log('5) "Seleccionar todos" con Débora filtrada:',JSON.stringify(sel));
  if(sel.join()!=='D1')throw new Error('Solo deberia seleccionar los de la vista');
  await page.click('#cie-salir');
  // otras pantallas no se tocan
  await page.click('.tabs button[data-v="clientes"]');await page.waitForTimeout(400);
  const cli=await page.evaluate(()=>$$('[data-cli]').length);
  if(cli!==3)throw new Error('Clientes no deberia filtrarse: '+cli);
  await page.click('.tabs button[data-v="prestamos"]');await page.waitForTimeout(400);
  v=await ver(); if(v.ids.join()!=='D1')throw new Error('El filtro se mantiene al volver');
  console.log('6) OK Independiente de las otras pantallas y se mantiene al volver');
  // el socio no ve el filtro
  await page.evaluate(()=>sessionStorage.clear());await page.reload();await page.waitForTimeout(900);
  await page.fill('#lk-user','debora');await page.fill('#lk-pass','debo1234');await page.click('#lk-go');await page.waitForTimeout(900);
  await page.click('.tabs button[data-v="prestamos"]');await page.waitForTimeout(500);
  v=await ver(); console.log('7) Como Débora:',JSON.stringify({chips:v.chips.length,ids:v.ids}));
  if(v.chips.length||v.ids.join()!=='D1')throw new Error('El socio ve solo lo suyo y sin filtro');
  if(errores.length)throw new Error(errores.join('\n'));
  console.log('\nTODO OK: FILTRO POR SOCIO EN PRÉSTAMOS');
  await browser.close();server.close();process.exit(0);
})().catch(e=>{console.error('FALLO:',e.message);process.exit(1);});
