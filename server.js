/* Server ringan: hanya penerus pesan. Tidak ada simulasi, tidak parse/ubah pesan game. */
const http=require('http'),fs=require('fs'),path=require('path'),zlib=require('zlib'),{WebSocketServer}=require('ws');
const PORT=process.env.PORT||3000;
let html=null,gz=null,etag='';
try{html=fs.readFileSync(path.join(__dirname,'index.html'));gz=zlib.gzipSync(html,{level:9});etag='"'+html.length+'-'+gz.length+'"'}catch(e){console.error('index.html tidak ditemukan')}
const srv=http.createServer((q,r)=>{if(!html){r.writeHead(500);return r.end('index.html tidak ditemukan')}
 if(q.headers['if-none-match']===etag){r.writeHead(304);return r.end()}
 const z=/\bgzip\b/.test(q.headers['accept-encoding']||'');
 r.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'public, max-age=3600',ETag:etag,Vary:'Accept-Encoding',...(z?{'Content-Encoding':'gzip'}:{})});
 r.end(z?gz:html)});
const wss=new WebSocketServer({server:srv,maxPayload:65536,perMessageDeflate:false});
const rooms=new Map(),codes=new Map();let nid=1,nroom=1;
const mkCode=()=>{let c;do{c=Array.from({length:4},()=>'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[Math.random()*32|0]).join('')}while(codes.has(c));return c};
const send=(c,s)=>c.readyState==1&&c.send(typeof s=='string'?s:JSON.stringify(s));
const lobby=()=>{if(![...wss.clients].some(c=>!c.room))return;const s=JSON.stringify({t:'rooms',rooms:[...rooms.values()].map(r=>({id:r.id,name:r.name,n:r.m.size,started:r.started,code:r.code}))});wss.clients.forEach(c=>{if(!c.room)send(c,s)})};
const plist=r=>{const s=JSON.stringify({t:'players',list:[...r.m.values()].map(c=>({id:c.id,name:c.name,host:c===r.host}))});r.m.forEach(c=>send(c,s))};
function leave(c){const r=c.room;if(!r)return;c.room=null;r.m.delete(c.id);
 if(c===r.host){r.m.forEach(o=>{o.room=null;send(o,'{"t":"end"}')});rooms.delete(r.id);codes.delete(r.code)}else plist(r);lobby()}
wss.on('connection',ws=>{ws.id=String(nid++);ws.name='Pemain '+ws.id;send(ws,{t:'hi',id:ws.id});lobby();
 ws.on('message',d=>{const s=d.toString(),c=s[0];
  if(c=='*'){const r=ws.room;if(r)r.m.forEach(o=>{if(o!==ws)send(o,s.slice(1))});return}      /* siarkan ke teman */
  if(c=='>'){const r=ws.room,i=s.indexOf('|');if(r){const o=r.m.get(s.slice(1,i));if(o)send(o,s.slice(i+1))}return} /* kirim ke satu pemain */
  let m;try{m=JSON.parse(s)}catch{return}
  if(m.t=='create'&&!ws.room){const r={id:nroom++,name:ws.name,host:ws,m:new Map(),started:false,code:mkCode()};r.m.set(ws.id,ws);ws.room=r;rooms.set(r.id,r);codes.set(r.code,r);send(ws,{t:'joined',host:true,code:r.code});plist(r);lobby()}
  else if(m.t=='join'&&!ws.room){const r=m.code?codes.get(String(m.code).toUpperCase()):rooms.get(m.room);
   if(!r)return send(ws,{t:'err',msg:'Kode room tidak ditemukan'});if(r.started||r.m.size>=4)return send(ws,{t:'err',msg:'Room penuh atau sudah dimulai'});
   r.m.set(ws.id,ws);ws.room=r;send(ws,{t:'joined',host:false,code:r.code});plist(r);lobby()}
  else if(m.t=='leave')leave(ws);
  else if(m.t=='start'&&ws.room&&ws===ws.room.host){ws.room.started=true;lobby()}});
 ws.on('close',()=>leave(ws));ws.on('error',()=>{})});
srv.listen(PORT,()=>console.log('Server jalan di port '+PORT));
