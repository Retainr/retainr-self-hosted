import http from 'node:http';
import { mkdirSync,readFileSync,writeFileSync,linkSync,unlinkSync } from 'node:fs';
import { resolve,join } from 'node:path';
import { timingSafeEqual } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { openStore,token,digest } from './store.mjs';
import { page,login,home,engagement,clientAccess } from './views.mjs';

export function initialize(directory) {
  process.umask(0o077);
  mkdirSync(directory,{recursive:true,mode:0o700});
  const file=join(directory,'owner.key');
  const temp=file+'.'+token();
  writeFileSync(temp,token(),{mode:0o600,flag:'wx'});
  try {linkSync(temp,file);} catch(e){if(e.code!=='EEXIST') throw e;} finally {unlinkSync(temp);}
  const owner=readFileSync(file,'utf8').trim();
  if(!/^[a-f0-9]{64}$/.test(owner)) throw Error('Invalid owner.key');
  return {store:openStore(join(directory,'portal.sqlite')),owner};
}

export function server({store,owner},origin){
  const sessions=new Map(), attempts=new Map();
  const secure=origin.startsWith('https://')?'; Secure':'';
  const timer=setInterval(()=>{
    for(const map of [sessions,attempts]) for(const [key,item] of map)
      if(item.until<=Date.now()) map.delete(key);
  },60000).unref();
  const app=http.createServer(async(req,res)=>{
    function send(status,body='',type='text/html; charset=utf-8'){
      res.writeHead(status,{'Content-Type':type,'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer',
        'Content-Security-Policy':"default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'"});res.end(body);
    }
    function redirect(path){res.setHeader('Location',path);send(303);}
    const path=req.url.split('?')[0];
    try{
      if(req.method==='GET' && path==='/health') {store.db.prepare('SELECT 1').get();return send(200,'ok','text/plain');}
      let data={};
      if(req.method==='POST'){
        if(req.headers.origin!==origin || req.headers['content-type']?.split(';')[0]!=='application/x-www-form-urlencoded') return send(403);
        const chunks=[];let size=0;
        for await(const chunk of req){size+=chunk.length;if(size>65536)return send(413);chunks.push(chunk);}
        data=Object.fromEntries(new URLSearchParams(Buffer.concat(chunks).toString()));
      }else if(req.method!=='GET')return send(405);
      if(path==='/login' && req.method==='POST'){
        const address=req.socket.remoteAddress;
        let count=attempts.get(address);
        if(!count || count.until<=Date.now()){count={n:0,until:Date.now()+60000};attempts.set(address,count);}
        if(count.n>=30){res.setHeader('Retry-After',String(Math.ceil((count.until-Date.now())/1000)));return send(429,login('Too many sign-in attempts. Wait one minute before trying again.'));}
        const key=(data.key || '').trim();
        const isOwner=timingSafeEqual(Buffer.from(digest(key)),Buffer.from(digest(owner)));
        const id=isOwner?null:store.client(key);
        if(!isOwner && !id){count.n++;return send(401,login('That access key didn’t work. Check that you copied your current key in full and try again.'));}
        const sid=token();sessions.set(digest(sid),{isOwner,id,until:Date.now()+8*3600000});
        res.setHeader('Set-Cookie','retainr='+sid+'; Path=/; HttpOnly; SameSite=Strict'+secure);return redirect('/');
      }
      const sid=digest(req.headers.cookie?.match(/(?:^|;\s*)retainr=([a-f0-9]{64})(?:;|$)/)?.[1] || '');
      const session=sessions.get(sid);
      if(!session || session.until<=Date.now())return send(path==='/'?200:401,login());
      const {id,isOwner}=session;
      if(path==='/logout' && req.method==='POST'){sessions.delete(sid);return redirect('/');}
      if(path==='/' && req.method==='GET')return isOwner?send(200,home(store.list(),store.ownerRequests())):redirect('/e/'+id);
      if(path==='/export' && isOwner && req.method==='GET')return send(200,JSON.stringify(store.exportEngagements()),'application/json');
      if(['/create','/import'].includes(path) && isOwner && req.method==='POST'){
        if(path==='/import'){data=JSON.parse(data.blueprint);if(data.version!==1) return send(400);}
        const result=store.create(data);
        return send(201,clientAccess('Handover created',origin,result.id,result.key));
      }
      const match=path.match(/^\/e\/(\d+)(?:\/([a-z]+))?$/);
      if(!match || (!isOwner && Number(match[1])!==id))return send(404);
      if(match[2]==='rekey' && isOwner && req.method==='POST'){
        const engagementId=Number(match[1]);
        const key=store.replaceClientKey(engagementId);
        for(const [sessionKey,active] of sessions) if(active.id===engagementId) sessions.delete(sessionKey);
        return send(200,clientAccess('Client key replaced',origin,engagementId,key));
      }
      if(match[2]==='evidence' && isOwner && req.method==='GET'){
        res.setHeader('Content-Disposition','attachment; filename="retainr-engagement-'+match[1]+'.json"');
        return send(200,JSON.stringify(store.reportInput(Number(match[1]))),'application/json');
      }
      if(match[2]==='blueprint' && isOwner && req.method==='GET'){
        const {title,scope}=store.load(Number(match[1]));
        res.setHeader('Content-Disposition','attachment; filename="scope-blueprint.json"');
        return send(200,JSON.stringify({version:1,title,scope}),'application/json');
      }
      if(!match[2] && req.method==='GET')return send(200,engagement(store.load(Number(match[1])),isOwner));
      if(match[2] && req.method==='POST'){
        const requestId=store.apply(Number(match[1]),isOwner?'owner':'client',match[2],data);
        const request = requestId ? '#request-'+requestId : '';
        return redirect('/e/'+match[1]+request);
      }
      send(404);
    }catch{send(400,page('Request unavailable','Check the fields and refresh the handover before trying again.'));}
  });
  app.on('close',()=>clearInterval(timer));
  return app;
}
if(process.argv[1] && import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
  const port=Number(process.env.PORT || 8184),host=process.env.HOST || '127.0.0.1';
  if(!Number.isInteger(port)||port<1||port>65535)throw Error('Invalid PORT');
  const origin=new URL(process.env.PUBLIC_ORIGIN || 'http://127.0.0.1:'+port).origin;
  if(!/^https:\/\//.test(origin) && !/^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/.test(origin))throw Error('Set PUBLIC_ORIGIN to the external HTTPS origin');
  const directory=resolve(process.env.RETAINR_STATE || 'state');
  server(initialize(directory),origin).listen(port,host,()=>console.log('Retainr listening. Owner key in '+join(directory,'owner.key')));
}
