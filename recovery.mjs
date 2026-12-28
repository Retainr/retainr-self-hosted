import { DatabaseSync,backup } from 'node:sqlite';
import { mkdtempSync,linkSync,rmSync,mkdirSync,chmodSync } from 'node:fs';
import { dirname,join,resolve } from 'node:path';
process.umask(0o077);
const [mode,src,dest]=process.argv.slice(2);
if(!src||!dest||!['backup','restore'].includes(mode))throw Error('Use backup STATE SNAPSHOT or restore SNAPSHOT NEW_STATE');
const db=new DatabaseSync(mode==='backup'?join(src,'portal.sqlite'):src,{readOnly:true});
try{
 if(db.prepare('PRAGMA integrity_check').get().integrity_check!=='ok')throw Error('Integrity check failed');
 db.prepare('SELECT id,title FROM engagements LIMIT 0').all();
 if(mode==='backup'){
   const tmp=mkdtempSync(join(dirname(resolve(dest)),'.snapshot-'));
   try{const file=join(tmp,'snapshot');await backup(db,file);linkSync(file,dest);}finally{rmSync(tmp,{recursive:true,force:true});}
 }else{
   mkdirSync(dest,{mode:0o700});
   try{await backup(db,join(dest,'portal.sqlite'));chmodSync(join(dest,'portal.sqlite'),0o600);}catch(e){rmSync(dest,{recursive:true,force:true});throw e;}
 }
}finally{db.close();}
