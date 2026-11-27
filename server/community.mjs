import { createHash, randomBytes } from 'node:crypto';
import { mkdirSync, writeFileSync, unlinkSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { programmeStore } from './programme-store.mjs';
import { reviewDesk } from './review-desk.mjs';
import { availableBriefs, challengePassed, reserveBrief, emailBrief, shuffled } from './arena-briefs.mjs';
const hash = v => createHash('sha256').update(v).digest('hex');
const key = () => randomBytes(24).toString('base64url');
const reject = (status, message) => {
  throw Object.assign(new Error(message), {
    status
  });
};
const digestCookie = (value = '') => hash(value);
function clean(value, max = 180) {
  return typeof value === 'string' ? value.trim().slice(0, max) : '';
}
const safeUrl = value => !value || /^https?:\/\//i.test(value) && URL.canParse(value);
export function createCommunity({
  dir,
  configPath,
  origin,
  local = false
}) {
  mkdirSync(dir, {
    recursive: true
  });
  const uploads = join(dir, 'artwork');
  mkdirSync(uploads, {
    recursive: true
  });
  const db = new DatabaseSync(join(dir, 'community.sqlite'));
  db.exec(`PRAGMA journal_mode=WAL;
 CREATE TABLE IF NOT EXISTS member(id TEXT PRIMARY KEY, grp TEXT NOT NULL, email TEXT NOT NULL, name TEXT NOT NULL, programme TEXT NOT NULL, keyhash TEXT NOT NULL, status TEXT NOT NULL, details TEXT NOT NULL, UNIQUE(grp,email,programme));
 CREATE TABLE IF NOT EXISTS session(token TEXT PRIMARY KEY, member TEXT NOT NULL, expires INTEGER NOT NULL);
 CREATE TABLE IF NOT EXISTS exam(member TEXT PRIMARY KEY, snapshot TEXT NOT NULL, answers TEXT NOT NULL, deadline INTEGER, score INTEGER);
 CREATE TABLE IF NOT EXISTS submission(id TEXT PRIMARY KEY, member TEXT UNIQUE NOT NULL, file TEXT NOT NULL, details TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS arena_assignment(member TEXT PRIMARY KEY,programme TEXT NOT NULL,brief TEXT NOT NULL,theme TEXT NOT NULL,prompt TEXT NOT NULL,emailed INTEGER NOT NULL DEFAULT 0,UNIQUE(programme,brief));
 CREATE TABLE IF NOT EXISTS certificate(reference TEXT PRIMARY KEY,status TEXT NOT NULL,holder TEXT NOT NULL,course TEXT NOT NULL,issued TEXT NOT NULL,member TEXT);
 CREATE TABLE IF NOT EXISTS progress(member TEXT NOT NULL,module TEXT NOT NULL,PRIMARY KEY(member,module));`);
  const limits = new Map();
  function limit(k, max) {
    const now = Date.now();
    if (limits.size > 2000) for (const [id, val] of limits) {
      if (val.end < now) limits.delete(id);
    }
    const bucket = limits.get(k);
    if (!bucket || bucket.end < now) {
      limits.set(k, {
        count: 1,
        end: now + 900000
      });
      return;
    }
    if (++bucket.count > max) reject(429, 'Too many requests. Try again later.');
  }
  const cfg = programmeStore(db, configPath, local);
  function finishExam(e) {
    const qs = JSON.parse(e.snapshot).questions,
      a = JSON.parse(e.answers);
    const score = Math.round(100 * qs.filter(q => a[q.id] === String(q.correct)).length / qs.length);
    db.exec('BEGIN');
    try {
      db.prepare('UPDATE exam SET score=? WHERE member=?').run(score, e.member);
      db.prepare("UPDATE member SET status='Examination completed' WHERE id=? AND status='Examination pending'").run(e.member);
      db.exec('COMMIT');
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }
    return { ...e, score };
  }
  function finishExpired(id) {
    const sql = 'SELECT * FROM exam WHERE score IS NULL AND deadline IS NOT NULL AND deadline<=?';
    const expired = id ? db.prepare(sql + ' AND member=?').all(Date.now(), id) : db.prepare(sql).all(Date.now());
    for (const attempt of expired) finishExam(attempt);
  }
  const desk = reviewDesk({db, dir, local, origin, limit, uploads, finishExpired});
  const within = p => p?.open === true && (!p.starts || Date.parse(p.starts) <= Date.now()) && (!p.ends || Date.parse(p.ends) > Date.now());
  async function body(req, max) {
    const parts = [];
    let total = 0;
    for await (const p of req) {
      total += p.length;
      if (total > max) reject(413, 'The request is too large.');
      parts.push(p);
    }
    return Buffer.concat(parts);
  }
  function publicExam(e) {
    const snap = JSON.parse(e.snapshot);
    return {
      title: snap.title,
      questions: snap.questions.map(({
        id,
        prompt,
        choices
      }) => ({
        id,
        prompt,
        choices
      })),
      answers: JSON.parse(e.answers),
      deadline: e.deadline,
      complete: e.score !== null,
      score: e.score
    };
  }
  async function json(req) {
    if (!req.headers['content-type']?.startsWith('application/json')) reject(415, 'Send a JSON request.');
    try {
      const data = JSON.parse((await body(req, 16000)).toString());
      if (!data || typeof data !== 'object' || Array.isArray(data)) reject(400,'Invalid request.');
      return data;
    } catch (error) {
      if (error.status) throw error;
      reject(400,'Invalid request.');
    }
  }
  return async function api(req, res, url) {
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    const reply = (x, status = 200) => {
      res.writeHead(status);
      res.end(JSON.stringify(x));
    };
    try {
      const [,,, group, ...parts] = url.pathname.split('/');
      const act = parts.join('/');
      const from = req.headers.origin;
      const alias = local && ['127.0.0.1','localhost'].some(host => from === 'http://' + host + ':' + new URL(origin).port && new URL(from).host === req.headers.host);
      if (req.method === 'POST' && from !== origin && !alias) reject(403, 'Use the form on the studio website.');
      if (group === 'staff') return await desk.staff(req, res, act, req.method === 'POST' ? await json(req) : {}, reply, cfg());
      if (group === 'arena' && (act === 'gallery' || /^gallery\/[\w-]+$/.test(act))) return desk.gallery(req, res, act, reply);
      if (!['arena', 'society'].includes(group)) reject(404, 'Service unavailable.');
      const conf = cfg(),
        programmes = conf[group] || [];
      const source = req.socket.remoteAddress || 'local';
      const cookieName = 'pm_' + group;
      const cookie = (req.headers.cookie || '').split(';').map(x => x.trim()).find(x => x.startsWith(cookieName + '='))?.slice(cookieName.length + 1);
      const setCookie = (v, age) => res.setHeader('Set-Cookie', cookieName + '=' + v + '; HttpOnly; SameSite=Strict; Path=/api/community/' + group + '; Max-Age=' + age + (origin.startsWith('https:') ? '; Secure' : ''));
      const member = () => {
        const m = db.prepare('SELECT m.* FROM member m JOIN session s ON s.member=m.id WHERE s.token=? AND s.expires>? AND m.grp=?').get(digestCookie(cookie), Date.now(), group);
        if (!m) reject(401, 'Sign in with your registered email and private access key.');
        return m;
      };
      function signIn(id) {
        const token = key();
        db.prepare('DELETE FROM session WHERE expires<=? OR token=?').run(Date.now(),digestCookie(cookie));
        db.prepare('INSERT INTO session VALUES(?,?,?)').run(hash(token), id, Date.now() + 8 * 3600000);
        setCookie(token, 28800);
      }
      if (req.method === 'GET' && act === 'catalog') return reply(programmes.filter(p=>within(p) && (group!=='arena' || !Array.isArray(p.briefs) || availableBriefs(db,p).length>0)).map(({
          id,
          name,
          courseId
      }) => ({
        id,
          name,
          ...(group==='society' && typeof courseId==='string' ? {courseId} : {})
      })));
      if (req.method === 'GET' && act === 'me') {
        let m = member();
        if (group === 'society' && m.status === 'Examination pending') {
          finishExpired(m.id);
          m = member();
        }
        const p = programmes.find(v => v.id === m.programme);
        const enrolled = m.status === 'Selected';
        const assignment=group==='arena'?db.prepare('SELECT theme,prompt FROM arena_assignment WHERE member=?').get(m.id):null;
        const details=JSON.parse(m.details);
        const entry = group === 'arena' ? db.prepare('SELECT id,details FROM submission WHERE member=?').get(m.id) : null;
        const exam = group === 'society' ? db.prepare('SELECT score FROM exam WHERE member=?').get(m.id) : null;
        return reply({
          name: m.name,
          status: m.status,
          programme: p?.name || m.programme,
          ...(assignment ? {assignment} : {}),
          submission: entry ? {reference:entry.id,title:JSON.parse(entry.details).title} : null,
          examScore: exam?.score ?? null,
          coursework: enrolled ? db.prepare('SELECT link,note FROM coursework WHERE member=?').get(m.id) : null,
          paymentReference: enrolled ? details.paymentReference : undefined,
          assignments: enrolled ? p?.assignments || [] : [],
          capstone: enrolled ? p?.capstone || '' : '',
          liveAccess: enrolled && details.upiVerified===true ? details.liveUrl || p?.liveAccess || '' : '',
          modules: enrolled ? p?.modules || [] : [],
          lessons: enrolled ? p?.lessons || {} : {},
          announcements: p?.announcements || [],
          progress: enrolled ? db.prepare('SELECT module FROM progress WHERE member=?').all(m.id).map(v => v.module) : [],
          certificates: db.prepare("SELECT reference FROM certificate WHERE member=? AND status='Valid'").all(m.id).map(v => v.reference)
        });
      }
      if (req.method !== 'POST') reject(405, 'Method unavailable.');
      if (act === 'submit' && group === 'arena') {
        const m = member();
        if (!within(programmes.find(p => p.id === m.programme))) reject(409, 'This challenge is closed.');
        limit(source + ':upload', 15);
        if (!req.headers['content-type']?.startsWith('multipart/form-data;')) reject(415, 'Upload a multipart form.');
        const raw = await body(req, 5 * 1024 * 1024 + 65536);
        let form;
        try {
          form = await new Response(raw, {
            headers: {
              'content-type': req.headers['content-type']
            }
          }).formData();
        } catch {
          reject(400, 'The upload could not be read.');
        }
        const file = form.get('artwork'),
          title = clean(form.get('title')),
          description = clean(form.get('description'), 2500),
          disclosure = clean(form.get('disclosure'), 800),
          permission = form.get('permission') === 'on',
          credit = clean(form.get('credit'),100),
          link = clean(form.get('link'), 500);
        if (!title || !description || !disclosure || form.get('original') !== 'on' || !safeUrl(link) || !file || typeof file === 'string' || file.size === 0 || file.size > 5 * 1024 * 1024) reject(400, 'Check the artwork, description, disclosure and originality declaration.');
        if (permission && !credit) reject(400,'Add a public display credit for the gallery.');
        const b = Buffer.from(await file.arrayBuffer());
        const type = b.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])) ? 'image/png' : b[0] === 255 && b[1] === 216 && b[2] === 255 ? 'image/jpeg' : b.toString('ascii', 0, 4) === 'RIFF' && b.toString('ascii', 8, 12) === 'WEBP' ? 'image/webp' : '';
        if (!type || type !== file.type) reject(415, 'Choose a valid PNG, JPEG or WebP image.');
        const prior = db.prepare('SELECT id FROM submission WHERE member=?').get(m.id);
        if (prior) return reply({
          reference: prior.id
        });
        const id = key(),
          filePath = join(uploads, id);
        writeFileSync(filePath, b, {
          flag: 'wx'
        });
        try {
          db.exec('BEGIN IMMEDIATE');
          db.prepare('INSERT INTO submission VALUES(?,?,?,?)').run(id, m.id, id, JSON.stringify({
            title,
            description,
            disclosure,
            link,
            type,
            permission, credit: permission ? credit : '',
            original: true,
            received: new Date().toISOString()
          }));
          db.prepare("UPDATE member SET status='Artwork submitted' WHERE id=?").run(m.id);
          db.exec('COMMIT');
        } catch (e) {
          if (db.isTransaction) db.exec('ROLLBACK');
          unlinkSync(filePath);
          throw e;
        }
        return reply({
          reference: id
        }, 201);
      }
      const data = await json(req);
      if (group === 'society' && ['progress','coursework','payment'].includes(act)) {
        const m = member(), p = programmes.find(item => item.id === m.programme);
        if (m.status !== 'Selected') reject(403,'Learning opens after selection.');
        if (act === 'progress') {
          if (!p?.modules?.includes(data.module) || typeof data.done !== 'boolean') reject(400,'Unknown learning module.');
          db.prepare(data.done ? 'INSERT OR IGNORE INTO progress VALUES(?,?)' : 'DELETE FROM progress WHERE member=? AND module=?').run(m.id,data.module);
        } else if (act === 'coursework') {
          const link=clean(data.link,1000),note=clean(data.note,2000);
          if (!link || !safeUrl(link) || !note) reject(400,'Include a project URL and a short account of your work.');
          db.prepare('INSERT INTO coursework VALUES(?,?,?) ON CONFLICT(member) DO UPDATE SET link=excluded.link,note=excluded.note').run(m.id,link,note);
        } else {
          const details = JSON.parse(m.details), paymentReference=clean(data.reference,80);
          if (!paymentReference || details.upiVerified) reject(409,'A payment reference is required before verification.');
          db.prepare('UPDATE member SET details=? WHERE id=?').run(JSON.stringify({...details,paymentReference}),m.id);
        }
        return reply({saved:true});
      }
      if (act === 'register') {
        limit(source + ':register', 15);
        const p = programmes.find(p => p.id === data.programme);
        if (!within(p)) reject(409, 'Registration is closed.');
        if (clean(data.website)) reject(400,'Unable to accept this registration.');
        if (!(await challengePassed(data['cf-turnstile-response'], origin))) reject(400,'Complete registration verification and try again.');
        const name = clean(data.name),
          email = clean(data.email).toLowerCase(),
          phone = clean(data.phone, 35),
          background = clean(data.background),
          experience = clean(data.experience, 800);
        if (!name || !/^\S+@\S+\.\S+$/.test(email) || phone.replace(/\D/g, '').length < 7 || !background || data.consent !== 'on') reject(400, 'Check the required registration details and consent.');
        const additions={};
        for(const field of ['portfolio','instagram','linkedin','github']) {
          const link=clean(data[field],500);
          if(!safeUrl(link))reject(400,'Use a valid web address for each profile.');
          if(link)additions[field]=link;
        }
        if(group==='arena' && (p.briefs || data.formVersion==='2') && data.disclosureConsent!=='on')reject(400,'Confirm the originality and AI disclosure declarations.');
        if(group==='society' && data.formVersion==='2') {
          for(const field of ['city','department','studyYear','computer']) {
            additions[field]=clean(data[field]);
            if(!additions[field])reject(400,'Complete the academic and test requirements.');
          }
          if(!['yes','no'].includes(additions.computer) || data.testConsent!=='on')reject(400,'Confirm the entrance test requirements.');
        }
        const reference = key(),
          accessKey = key();
        let assignment=null;
        db.exec('BEGIN IMMEDIATE');
        try {
        const examReady = group === 'society' && p.examOnRegistration === true && !!p.exam?.questions?.length;
        const result = db.prepare('INSERT OR IGNORE INTO member VALUES(?,?,?,?,?,?,?,?)').run(reference, group, email, name, p.id, hash(accessKey), examReady ? 'Examination pending' : 'Application submitted', JSON.stringify({
          phone,
          background,
          experience,
          ...additions,
          disclosureConsent:data.disclosureConsent==='on',
          testConsent:data.testConsent==='on',
          consent: true,
          received: new Date().toISOString()
        }));
        if (!result.changes) reject(409, 'This application cannot be created. Contact the studio if you have already registered.');
        if(group==='arena')assignment=reserveBrief(db,p,reference);
        signIn(reference);
        db.exec('COMMIT');
        } catch(error) {db.exec('ROLLBACK'); throw error;}
        return reply({
          reference,
          accessKey,
          examReady: group==='society' && p.examOnRegistration===true && !!p.exam?.questions?.length,
          ...(assignment ? {assignment,emailed:await emailBrief(db,reference)} : {})
        }, 201);
      }
      if (act === 'login') {
        limit(source + ':login', 35);
        const m = db.prepare('SELECT id FROM member WHERE grp=? AND email=? AND keyhash=?').get(group, clean(data.email).toLowerCase(), hash(clean(data.accessKey)));
        if (!m) reject(401, 'The sign-in details could not be verified.');
        signIn(m.id);
        return reply({
          signedIn: true
        });
      }
      if (act === 'logout') {
        db.prepare('DELETE FROM session WHERE token=?').run(digestCookie(cookie));
        setCookie('', 0);
        return reply({
          signedIn: false
        });
      }
      if (group === 'society' && act === 'verify') {
        limit(source + ':verify', 80);
        const c = db.prepare('SELECT status,holder,course,issued,reference FROM certificate WHERE reference=?').get(clean(data.reference));
        if (!c) return reply({
          status: 'Not found'
        });
        return reply(c.status === 'Valid' ? c : {
          status: c.status
        });
      }
      if (group === 'society' && act.startsWith('exam/')) {
        const m = member(),
          p = programmes.find(x => x.id === m.programme);
        if (!['Examination pending', 'Examination completed', 'Selected'].includes(m.status)) reject(403, 'An entrance test has not been assigned to this applicant.');
        finishExpired(m.id);
        let e = db.prepare('SELECT * FROM exam WHERE member=?').get(m.id);
        if (!e && act === 'exam/start') {
          if (!p?.exam?.questions?.length) reject(409, 'No assessment is open.');
          const minutes=p.exam.minutes ?? 15;
          const deadline = minutes > 0 ? Date.now() + minutes * 60000 : null;
          const snapshot={...p.exam,questions:shuffled(p.exam.questions).slice(0,p.exam.count ?? 30)};
          db.prepare('INSERT INTO exam VALUES(?,?,?,?,NULL)').run(m.id, JSON.stringify(snapshot), '{}', deadline);
          e = db.prepare('SELECT * FROM exam WHERE member=?').get(m.id);
        }
        if (!e) reject(409, 'Start the examination first.');
        if (act === 'exam/start') return reply(publicExam(e));
        if (act === 'exam/save') {
          if (e.score !== null || e.deadline && Date.now() >= e.deadline) reject(409, 'The answer period has ended. Finish the exam to record the saved answers.');
          const qs = JSON.parse(e.snapshot).questions;
          const a = data.answers;
          if (!a || Array.isArray(a) || typeof a !== 'object' || Object.entries(a).some(([id, v]) => {
            const q = qs.find(x => x.id === id);
            return !q || typeof v !== 'string' || !/^\d+$/.test(v) || Number(v) >= q.choices.length;
          })) reject(400, 'Invalid answer.');
          db.prepare('UPDATE exam SET answers=? WHERE member=?').run(JSON.stringify(a), m.id);
          return reply({
            saved: true
          });
        }
        if (act === 'exam/finish') {
          if (e.score !== null) return reply(publicExam(e));
          return reply(publicExam(finishExam(e)));
        }
      }
      reject(404, 'Service unavailable.');
    } catch (e) {
      reply({
        error: e.status ? e.message : 'The service could not complete this request.'
      }, e.status || 500);
    }
  };
}
