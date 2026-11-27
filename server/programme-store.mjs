import {readFileSync} from 'node:fs';
import {localProgrammes} from './local-programmes.mjs';

export function programmeStore(db,configPath,local) {
  db.exec(`CREATE TABLE IF NOT EXISTS programme (
    grp TEXT NOT NULL, id TEXT NOT NULL, payload TEXT NOT NULL, available INTEGER NOT NULL,
    position INTEGER NOT NULL, PRIMARY KEY(grp,id))`);
  const save=db.prepare(`INSERT INTO programme VALUES(?,?,?,1,?) ON CONFLICT(grp,id) DO UPDATE SET
    payload=excluded.payload,available=1,position=excluded.position`);
  const rows=db.prepare('SELECT grp,payload,available FROM programme ORDER BY position');
  let previous;
  const defaults=JSON.stringify(local ? localProgrammes : {society:[],arena:[]});
  function read() {
    const source=configPath ? readFileSync(configPath,'utf8') : defaults;
    if(previous!==source) {
      const catalog=JSON.parse(source);
      db.exec('BEGIN IMMEDIATE');
      try {
        db.exec('UPDATE programme SET available=0');
        for(const group of ['society','arena']){
          catalog[group].forEach((item,index)=>{
            if(!item.id||!item.name)throw Error('Each programme needs an ID and a name.');
            save.run(group,item.id,JSON.stringify(item),index);
          });
        }
        db.exec('COMMIT');previous=source;
      }catch(error){db.exec('ROLLBACK');throw error;}
    }
    const result={society:[],arena:[]};
    for(const row of rows.all()){
      const item=JSON.parse(row.payload);
      if(!row.available)item.open=false;
      result[row.grp].push(item);
    }
    return result;
  }
  read();
  return read;
}
