// La copia a la planilla de cobros: qué filas manda, que un error nunca frene el guardado,
// que un socio no la dispare, y que el Apps Script escriba la hoja como se espera.
// No necesita navegador: saca las funciones de la app y del script y las corre sueltas.
const fs=require('fs'), path=require('path'), vm=require('vm');
const ROOT=path.join(__dirname,'..');
const html=fs.readFileSync(path.join(ROOT,'index.html'),'utf8');
let fallas=0; const espera=()=>new Promise(r=>setTimeout(r,30));
const ok=(c,m)=>{console.log((c?'  OK ':'  FALLA ')+m); if(!c)fallas++;};

function extraer(src,nombre){ // "function nombre(" completa, contando llaves
  const ini=src.search(new RegExp('\\n(async )?function '+nombre+'\\(')); if(ini<0)throw new Error('falta '+nombre);
  let i=src.indexOf('{',ini),p=0; for(;i<src.length;i++){if(src[i]==='{')p++;else if(src[i]==='}'&&--p===0)break;}
  return src.slice(ini+1,i+1);
}
const FN=['ymd','cPagadoBase','cDescuento','cRestante','cuotasAcuerdo','etiquetaCuota','socioNombre',
  'planillaUrl','planillaEstado','planillaGuardarEstado','planillaFilas','planillaProgramar','planillaEnviar'];

function armar({socio=false,url='https://script.google.com/macros/s/ABC/exec',fetchImpl}={}){
  const store=new Map(url?[['prestacontrol-v1-planilla',url]]:[]);
  const ctx={console,Date,JSON,Math,String,Number,Set,Promise,
    localStorage:{getItem:k=>store.has(k)?store.get(k):null,setItem:(k,v)=>store.set(k,String(v)),removeItem:k=>store.delete(k)},
    timers:[],fetch:fetchImpl||(async()=>({status:200,json:async()=>({ok:true})}))};
  ctx.setTimeout=(f,ms)=>{ctx.timers.push(f);return ctx.timers.length;}; ctx.clearTimeout=()=>{ctx.timers.length=0;};
  vm.createContext(ctx);
  vm.runInContext(`const LS='prestacontrol-v1', APP_VER=0;
    let PLA={timer:null,enviando:false,pendiente:false,estado:null};
    const todayStr=()=>'2026-12-11';
    const esSocio=()=>${socio};
    let S={settings:{purgados:['PURG'],socios:[{id:'s1',nombre:'Debora'}]},clients:[],loans:[]};
    const client=id=>S.clients.find(c=>c.id===id);
    ${FN.map(n=>extraer(html,n)).join('\n')}
    this.api={get S(){return S},set S(v){S=v},planillaFilas,planillaProgramar,planillaEnviar,planillaEstado};`,ctx);
  return ctx;
}
const datos={settings:{purgados:['PURG'],socios:[{id:'s1',nombre:'Debora'}]},
  clients:[{id:'C1',nombre:'Ana'},{id:'C2',nombre:'Beto'},{id:'C3',nombre:'Borrado',deleted:true}],
  loans:[
    {id:'L1',clientId:'C1',status:'activo',cuotas:[
      {n:1,vence:'2026-12-10',monto:10000,pagos:[{monto:10000}]},        // pagada → no va
      {n:2,vence:'2026-12-11',monto:10000,pagos:[{monto:4000}]},         // parcial → 6000
      {n:3,vence:'2026-12-12',monto:10000,pagos:[]}]},
    {id:'L2',clientId:'C2',status:'activo',gestorId:'s1',cuotas:[{n:1,vence:'2026-12-11',monto:5000,pagos:[]}]},
    {id:'L3',clientId:'C1',status:'pagado',cuotas:[{n:1,vence:'2026-12-11',monto:1,pagos:[]}]},
    {id:'L4',clientId:'C3',status:'activo',cuotas:[{n:1,vence:'2026-12-11',monto:1,pagos:[]}]},
    {id:'PURG',clientId:'C1',status:'activo',cuotas:[{n:1,vence:'2026-12-11',monto:1,pagos:[]}]},
    {id:'L5',clientId:'C2',status:'activo',cuotas:[
      {n:1,vence:'2026-12-01',monto:9000,pagos:[]},
      {n:2,vence:'2026-12-11',monto:7000,pagos:[],esAcuerdo:true}]}]};

(async()=>{
  console.log('1) Filas que arma la app');
  let c=armar(); c.api.S=JSON.parse(JSON.stringify(datos));
  const f=c.api.planillaFilas();
  console.log('   '+JSON.stringify(f));
  ok(f.length===5,'5 cuotas con saldo (sin pagadas, terminados, borrados ni purgados)');
  ok(JSON.stringify(f[0])===JSON.stringify(['2026-12-01','Beto',9000,'Cuota 1/2','Mío','SI','L5']),'ordenadas por fecha, la vencida primero');
  ok(f.some(x=>x[1]==='Ana'&&x[2]===6000&&x[0]==='2026-12-11'&&x[5]==='SI'),'cuota parcial con lo que falta');
  ok(f.some(x=>x[6]==='L2'&&x[4]==='Debora'&&x[5]==='NO'),'la del socio va marcada como NO mía, con su nombre');
  ok(f.some(x=>x[3]==='Acuerdo 1/1'),'las de un acuerdo con su etiqueta');

  console.log('2) Envío: se programa al guardar y manda todo junto');
  let enviado=null;
  c=armar({fetchImpl:async(u,o)=>{enviado={u,o};return {status:200,json:async()=>({ok:true,filas:5})};}});
  c.api.S=JSON.parse(JSON.stringify(datos));
  c.api.planillaProgramar(); ok(c.timers.length===1,'queda programado (no manda en el momento del guardado)');
  c.timers[0](); await espera();
  const cuerpo=JSON.parse(enviado.o.body);
  ok(enviado.o.method==='POST'&&/text\/plain/.test(enviado.o.headers['Content-Type']),'POST en texto plano');
  ok(cuerpo.filas.length===5&&cuerpo.hoy==='2026-12-11'&&/^\d{4}-\d\d-\d\d \d\d:\d\d$/.test(cuerpo.actualizado),'cuerpo con filas, hoy y hora');
  ok(c.api.planillaEstado().ok===true,'estado: copiado');

  console.log('3) Si la planilla falla, nada explota');
  c=armar({fetchImpl:async()=>{throw new TypeError('Failed to fetch');}});
  c.api.S=JSON.parse(JSON.stringify(datos));
  let tiro=null; try{c.api.planillaProgramar(); c.timers[0](); await espera();}catch(e){tiro=e;}
  ok(!tiro,'sin conexión: no tira error');
  ok(c.api.planillaEstado().ok===false,'queda anotado que falló: '+c.api.planillaEstado().msg);
  c=armar({fetchImpl:async()=>({status:200,json:async()=>({ok:false,error:'formato inesperado'})})});
  c.api.S=JSON.parse(JSON.stringify(datos)); await c.api.planillaEnviar();
  ok(/formato inesperado/.test(c.api.planillaEstado().msg),'muestra lo que contestó la planilla');

  console.log('4) Ni socio ni sin dirección');
  c=armar({socio:true}); c.api.planillaProgramar(); ok(c.timers.length===0,'un socio no dispara la copia');
  c=armar({url:''}); c.api.planillaProgramar(); ok(c.timers.length===0,'sin dirección no hace nada');

  console.log('5) El persist de la app llama a la copia dentro de un try');
  const persist=extraer(html,'persist');
  ok(/planillaProgramar\(\)/.test(persist),'persist() programa la copia');
  ok(/try\{\s*\/\/ nunca puede frenar/.test(extraer(html,'planillaProgramar')),'planillaProgramar no puede tirar error');

  console.log('6) El Apps Script escribe la hoja');
  const gs=fs.readFileSync(path.join(ROOT,'planilla','Codigo.gs'),'utf8');
  const hojas=[]; const nueva=n=>{const h={n,filas:[],last:0,getName:()=>h.n,setName:x=>{h.n=x},getLastRow:()=>h.filas.length,
    clearContents:()=>{h.filas=[]},setFrozenRows:()=>{},
    getRange:(a,b,cnt,cols)=>({setNumberFormat:()=>({}),setFontWeight:()=>({}),
      setValues:v=>{h.filas.splice(a-1,v.length,...v);return {setFontWeight:()=>({})};},getDisplayValue:()=>h.filas[a-1][b-1]})};return h;};
  hojas.push(nueva('Hoja 1'));
  const ss={getSheetByName:n=>hojas.find(h=>h.n===n)||null,getSheets:()=>hojas,insertSheet:(n,i)=>{const h=nueva(n);hojas.splice(i,0,h);return h;},
    setActiveSheet:()=>{},moveActiveSheet:()=>{}};
  const g={SpreadsheetApp:{getActiveSpreadsheet:()=>ss},LockService:{getScriptLock:()=>({tryLock:()=>true,releaseLock:()=>{}})},
    ContentService:{MimeType:{JSON:'json'},createTextOutput:t=>({setMimeType:()=>({t})})},String,Number,JSON,Math};
  vm.createContext(g); vm.runInContext(gs,g);
  const filas=[...f,['2026-12-11','=HACK()',100,'Cuota 1/1','Mío','SI','X']];
  const r=JSON.parse(g.doPost({postData:{contents:JSON.stringify({actualizado:'2026-12-11 08:30',filas})}}).t);
  ok(r.ok&&r.filas===6,'contesta ok con la cantidad');
  ok(hojas[0].n==='Cuotas','usa la hoja vacía y la llama "Cuotas"');
  ok(hojas[0].filas[0].join()==='vence,cliente,monto_pendiente,cuota,de_quien,es_mio,prestamo_id,actualizado','encabezados');
  ok(hojas[0].filas[1][7]==='2026-12-11 08:30'&&hojas[0].filas.length===7,'una fila por cuota, con la hora de la copia');
  ok(hojas[0].filas[6][1]==="'=HACK()",'un nombre que empieza con = no se vuelve fórmula');
  const r2=JSON.parse(g.doPost({postData:{contents:JSON.stringify({actualizado:'x',filas:[filas[0]]})}}).t);
  ok(r2.ok&&hojas[0].filas.length===2,'la copia siguiente reemplaza todo (no se acumulan filas viejas)');
  const r3=JSON.parse(g.doPost({postData:{contents:'basura'}}).t);
  ok(!r3.ok,'un pedido roto contesta error y no toca la hoja: '+r3.error);

  console.log(fallas?`\n${fallas} falla(s)`:'\nTodo OK'); process.exit(fallas?1:0);
})();
