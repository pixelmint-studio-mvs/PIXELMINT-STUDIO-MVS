import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const random = () => randomBytes(24).toString('base64url');
const digest = value => createHash('sha256').update(value).digest();
function fail(status, message) { throw Object.assign(new Error(message), {status}); }

export function reviewDesk({db, dir, local, origin, limit, uploads, finishExpired}) {
  let secret = process.env.COMMUNITY_STAFF_KEY;
  if (!secret && local) {
    const file = join(dir, 'staff-access.txt');
    try { writeFileSync(file, random(), {flag: 'wx', mode: 0o600}); }
    catch (error) { if (error.code !== 'EEXIST') throw error; }
    secret = readFileSync(file, 'utf8').trim();
  }
  db.exec(`CREATE TABLE IF NOT EXISTS staff_session(token TEXT PRIMARY KEY, expires INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS published_art(submission TEXT PRIMARY KEY, public_id TEXT UNIQUE NOT NULL);
    CREATE TABLE IF NOT EXISTS coursework(member TEXT PRIMARY KEY, link TEXT NOT NULL, note TEXT NOT NULL);`);
  function artwork(res, file, mime) {
    const bytes = readFileSync(join(uploads, file));
    res.writeHead(200, {'Content-Type': mime, 'Content-Length': bytes.length, 'X-Content-Type-Options': 'nosniff'});
    res.end(bytes);
  }
  function gallery(req, res, act, reply) {
    if (req.method !== 'GET') fail(405, 'Method unavailable.');
    if (act === 'gallery') {
      const rows = db.prepare('SELECT p.public_id, s.details FROM published_art p JOIN submission s ON s.id=p.submission ORDER BY p.rowid DESC').all();
      return reply(rows.map(row => {
        const {title, credit} = JSON.parse(row.details);
        return {id: row.public_id, title, credit};
      }));
    }
    const id = act.split('/')[1];
    const row = db.prepare('SELECT public_id FROM published_art WHERE public_id=?').get(id);
    if (!row) fail(404, 'Artwork unavailable.');
    return artwork(res, row.public_id + '.webp', 'image/webp');
  }
  async function staff(req, res, act, data, reply, programmes) {
    if (!secret) fail(503, 'Staff access has not been configured.');
    const cookie = (req.headers.cookie || '').split(';').map(s => s.trim()).find(s => s.startsWith('pm_staff='))?.slice(9) || '';
    const tokenHash = digest(cookie).toString('hex');
    const setSession = (token, age) => res.setHeader('Set-Cookie', 'pm_staff=' + token + '; HttpOnly; SameSite=Strict; Path=/api/community/staff; Max-Age=' + age + (origin.startsWith('https:') ? '; Secure' : ''));
    if (req.method === 'POST' && act === 'login') {
      limit((req.socket.remoteAddress || 'local') + ':staff-login', 12);
      if (typeof data.key !== 'string' || !timingSafeEqual(digest(data.key), digest(secret))) fail(401, 'The studio access key is incorrect.');
      const token = random();
      db.prepare('DELETE FROM staff_session WHERE expires<=? OR token=?').run(Date.now(),tokenHash);
      db.prepare('INSERT INTO staff_session VALUES(?,?)').run(digest(token).toString('hex'), Date.now()+4*3600000);
      setSession(token, 14400);
      return reply({signedIn:true});
    }
    if (!db.prepare('SELECT 1 FROM staff_session WHERE token=? AND expires>?').get(tokenHash, Date.now())) fail(401, 'Sign in to the studio review desk.');
    if (req.method === 'POST' && act === 'logout') {
      db.prepare('DELETE FROM staff_session WHERE token=?').run(tokenHash);
      setSession('',0);
      return reply({signedIn:false});
    }
    if (req.method === 'GET' && act === 'records') {
      finishExpired?.();
      const rows = db.prepare(`SELECT m.id,m.grp,m.name,m.email,m.details,m.programme,m.status,e.score,s.id AS entry,s.details AS entryDetails,
        p.public_id,w.link,w.note FROM member m LEFT JOIN exam e ON e.member=m.id LEFT JOIN submission s ON s.member=m.id
        LEFT JOIN published_art p ON p.submission=s.id LEFT JOIN coursework w ON w.member=m.id ORDER BY m.rowid DESC`).all();
      return reply(rows.map(row => {
        const {id,grp,name,email,status,score,entry,public_id,link,note} = row;
        const details = JSON.parse(row.details);
        const submission = row.entryDetails ? JSON.parse(row.entryDetails) : null;
        const programme = programmes[grp]?.find(p => p.id === row.programme);
        const certificate = db.prepare("SELECT reference FROM certificate WHERE member=? AND status='Valid' LIMIT 1").get(id)?.reference;
        return {id,group:grp,name,email,status,score,programme:programme?.name || row.programme,entry,submission,published:!!public_id,certificate,
          coursework:link ? {link,note} : null, paymentVerified:details.upiVerified===true, liveUrl:details.liveUrl || '', paymentReference:details.paymentReference || ''};
      }));
    }
    if (req.method === 'GET' && act.startsWith('art/')) {
      const row = db.prepare('SELECT file,details FROM submission WHERE id=?').get(act.slice(4));
      if (!row) fail(404, 'Entry unavailable.');
      return artwork(res, row.file, JSON.parse(row.details).type);
    }
    if (req.method !== 'POST' || act !== 'review' || typeof data.id !== 'string') fail(404, 'Action unavailable.');
    const m = db.prepare('SELECT * FROM member WHERE id=?').get(data.id);
    if (!m) fail(404, 'Application unavailable.');
    const programme = programmes[m.grp]?.find(p => p.id === m.programme);
    if (m.grp === 'society') {
      if (data.action === 'assign' && m.status === 'Application submitted' && programme?.exam?.questions?.length) {
        db.prepare("UPDATE member SET status='Examination pending' WHERE id=?").run(m.id);
      } else if (['select','decline'].includes(data.action) && ['Examination completed','Waitlisted'].includes(m.status)) {
        db.prepare('UPDATE member SET status=? WHERE id=?').run(data.action === 'select' ? 'Selected' : 'Waitlisted', m.id);
      } else if (data.action === 'issue' && m.status === 'Selected') {
        const work = db.prepare('SELECT 1 FROM coursework WHERE member=?').get(m.id);
        const done = new Set(db.prepare('SELECT module FROM progress WHERE member=?').all(m.id).map(row => row.module));
        if (!work || !programme?.modules?.length || !programme.modules.every(module => done.has(module))) fail(409, 'The learner must finish the modules and submit a capstone first.');
        if (!db.prepare("SELECT 1 FROM certificate WHERE member=? AND status='Valid'").get(m.id)) {
          db.prepare('INSERT INTO certificate VALUES(?,?,?,?,?,?)').run('PMS-' + random(), 'Valid', m.name, programme.name, new Date().toISOString().slice(0,10), m.id);
        }
      } else if (data.action === 'live' && m.status === 'Selected') {
        const details = JSON.parse(m.details);
        if (!details.paymentReference || typeof data.url !== 'string' || data.url.length>1000 || !URL.canParse(data.url) || new URL(data.url).protocol !== 'https:') fail(400,'Review the payment reference and provide an HTTPS class link.');
        db.prepare('UPDATE member SET details=? WHERE id=?').run(JSON.stringify({...details,upiVerified:true,liveUrl:data.url}),m.id);
      } else fail(409,'This action is unavailable at the current application stage.');
    } else {
      const row = db.prepare('SELECT * FROM submission WHERE member=?').get(m.id);
      if (!row) fail(409,'Artwork has not been submitted.');
      if (data.action === 'publish') {
        const {permission,credit} = JSON.parse(row.details);
        if (!permission || !credit) fail(409,'The participant must grant gallery permission and supply a display credit.');
        if (!db.prepare('SELECT 1 FROM published_art WHERE submission=?').get(row.id)) {
          const {default: sharp} = await import('sharp');
          // The public derivative omits private metadata carried by the original upload.
          const bytes = await sharp(join(uploads,row.file),{limitInputPixels:40000000}).rotate().resize({width:1800,height:1800,fit:'inside',withoutEnlargement:true}).webp().toBuffer();
          // Awaiting the decoder can allow a second reviewer to finish first.
          if (!db.prepare('SELECT 1 FROM published_art WHERE submission=?').get(row.id)) {
            const publicId = random();
            writeFileSync(join(uploads,publicId+'.webp'),bytes,{flag:'wx'});
            db.prepare('INSERT INTO published_art VALUES(?,?)').run(row.id,publicId);
          }
        }
      } else if (data.action === 'unpublish') {
        db.prepare('DELETE FROM published_art WHERE submission=?').run(row.id);
      } else if (data.action !== 'reviewed') fail(400,'Unknown review action.');
      db.prepare('UPDATE member SET status=? WHERE id=?').run(data.action === 'publish' ? 'In gallery' : 'Reviewed',m.id);
    }
    return reply({saved:true});
  }
  return {staff,gallery};
}
