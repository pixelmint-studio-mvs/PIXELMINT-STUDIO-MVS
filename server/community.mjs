import { createHash, randomBytes } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync, unlinkSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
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
  origin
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
  const cfg = () => JSON.parse(readFileSync(configPath, 'utf8'));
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
      if (req.method === 'GET' && act === 'catalog') return reply(programmes.filter(within).map(({
        id,
        name
      }) => ({
        id,
        name
      })));
      if (req.method === 'GET' && act === 'me') {
        const m = member(),
          p = programmes.find(v => v.id === m.programme);
        const enrolled = m.status === 'Selected';
        return reply({
          name: m.name,
          status: m.status,
          programme: p?.name || m.programme,
          modules: enrolled ? p?.modules || [] : [],
          announcements: p?.announcements || [],
          progress: enrolled ? db.prepare('SELECT module FROM progress WHERE member=?').all(m.id).map(v => v.module) : [],
          certificates: db.prepare("SELECT reference FROM certificate WHERE member=? AND status='Valid'").all(m.id).map(v => v.reference)
        });
      }
      if (req.method !== 'POST') reject(405, 'Method unavailable.');
      if (req.headers.origin !== origin) reject(403, 'Use the form on the studio website.');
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
          link = clean(form.get('link'), 500);
        if (!title || !description || !disclosure || form.get('original') !== 'on' || !safeUrl(link) || !file || typeof file === 'string' || file.size === 0 || file.size > 5 * 1024 * 1024) reject(400, 'Check the artwork, description, disclosure and originality declaration.');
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
          db.prepare('INSERT INTO submission VALUES(?,?,?,?)').run(id, m.id, id, JSON.stringify({
            title,
            description,
            disclosure,
            link,
            type,
            original: true,
            received: new Date().toISOString()
          }));
        } catch (e) {
          unlinkSync(filePath);
          throw e;
        }
        return reply({
          reference: id
        }, 201);
      }
      if (!req.headers['content-type']?.startsWith('application/json')) reject(415, 'Send a JSON request.');
      let data;
      try {
        data = JSON.parse((await body(req, 16000)).toString());
      } catch (e) {
        if (e.status) throw e;
        reject(400, 'Invalid request.');
      }
      if (!data || typeof data !== 'object' || Array.isArray(data)) reject(400, 'Invalid request.');
      if (act === 'register') {
        limit(source + ':register', 15);
        const p = programmes.find(p => p.id === data.programme);
        if (!within(p)) reject(409, 'Registration is closed.');
        const name = clean(data.name),
          email = clean(data.email).toLowerCase(),
          phone = clean(data.phone, 35),
          background = clean(data.background),
          experience = clean(data.experience, 800);
        if (!name || !/^\S+@\S+\.\S+$/.test(email) || phone.replace(/\D/g, '').length < 7 || !background || data.consent !== 'on') reject(400, 'Check the required registration details and consent.');
        const reference = key(),
          accessKey = key();
        const result = db.prepare('INSERT OR IGNORE INTO member VALUES(?,?,?,?,?,?,?,?)').run(reference, group, email, name, p.id, hash(accessKey), 'Application submitted', JSON.stringify({
          phone,
          background,
          experience,
          consent: true,
          received: new Date().toISOString()
        }));
        if (!result.changes) reject(409, 'This application cannot be created. Contact the studio if you have already registered.');
        return reply({
          reference,
          accessKey
        }, 201);
      }
      if (act === 'login') {
        limit(source + ':login', 35);
        const m = db.prepare('SELECT id FROM member WHERE grp=? AND email=? AND keyhash=?').get(group, clean(data.email).toLowerCase(), hash(clean(data.accessKey)));
        if (!m) reject(401, 'The sign-in details could not be verified.');
        const token = key();
        db.prepare('DELETE FROM session WHERE expires<?').run(Date.now());
        db.prepare('INSERT INTO session VALUES(?,?,?)').run(hash(token), m.id, Date.now() + 8 * 3600000);
        setCookie(token, 28800);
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
        let e = db.prepare('SELECT * FROM exam WHERE member=?').get(m.id);
        if (!e && act === 'exam/start') {
          if (!p?.exam?.questions?.length) reject(409, 'No assessment is open.');
          const deadline = p.exam.minutes > 0 ? Date.now() + p.exam.minutes * 60000 : null;
          db.prepare('INSERT INTO exam VALUES(?,?,?,?,NULL)').run(m.id, JSON.stringify(p.exam), '{}', deadline);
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
          const qs = JSON.parse(e.snapshot).questions,
            a = JSON.parse(e.answers);
          const score = Math.round(100 * qs.filter(q => a[q.id] === String(q.correct)).length / qs.length);
          db.exec('BEGIN');
          try {
            db.prepare('UPDATE exam SET score=? WHERE member=?').run(score, m.id);
            db.prepare("UPDATE member SET status='Examination completed' WHERE id=? AND status='Examination pending'").run(m.id);
            db.exec('COMMIT');
          } catch (err) {
            db.exec('ROLLBACK');
            throw err;
          }
          return reply(publicExam({
            ...e,
            score
          }));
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
