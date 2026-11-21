import { createServer } from 'node:http';
import { mkdtempSync, writeFileSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { createCommunity } from '../server/community.mjs';
const dir = mkdtempSync(join(tmpdir(), 'mint-qa-')),
  configPath = join(dir, 'qa.json'),
  origin = 'http://127.0.0.1:3186';
writeFileSync(configPath, JSON.stringify({
  society: [{
    id: 'qa',
    name: 'QA course',
    open: true,
    exam: {
      title: 'QA exam',
      minutes: 30,
      questions: [{
        id: 'q1',
        prompt: 'QA question',
        choices: ['One', 'Two'],
        correct: 1
      }]
    }
  }],
  arena: [{
    id: 'qa',
    name: 'QA challenge',
    open: true
  },{
    id:'brief-bank',name:'Private test bank',open:true,
    briefs:[{id:'first',theme:'Education',prompt:'Fixture A'},{id:'second',theme:'Culture',prompt:'Fixture B'}]
  }]
}));
const api = createCommunity({
  dir,
  configPath,
  origin
});
const server = createServer((req, res) => api(req, res, new URL(req.url, origin)));
await new Promise(r => server.listen(0, '127.0.0.1', r));
const data = {
  name: 'QA visitor',
  email: 'local@example.test',
  phone: '12345678',
  background: 'QA',
  programme: 'qa',
  consent: 'on'
};
const root = 'http://127.0.0.1:' + server.address().port + '/api/community/';
async function call(route, data, cookie) {
  const form = data instanceof FormData;
  const res = await fetch(root + route, {
    method: data ? 'POST' : 'GET',
    headers: {
      Origin: origin,
      ...(data && !form ? {
        'Content-Type': 'application/json'
      } : {}),
      ...(cookie ? {
        Cookie: cookie
      } : {})
    },
    body: form ? data : data ? JSON.stringify(data) : undefined
  });
  return {
    code: res.status,
    json: await res.json(),
    cookie: res.headers.get('set-cookie')?.split(';')[0]
  };
}
try {
  assert.equal((await call('society/me')).code, 401);
  assert.equal((await call('society/catalog')).json.length, 1);
  const db = new DatabaseSync(join(dir, 'community.sqlite'));
  for (const g of ['society', 'arena']) {
    const receipt = await call(g + '/register', data);
    assert.equal(receipt.code, 201);
    assert.equal((await call(g + '/register', data)).code, 409);
    const login = await call(g + '/login', {
      email: data.email,
      accessKey: receipt.json.accessKey
    });
    assert.equal(login.code, 200);
    const cookie = login.cookie;
    assert.equal((await call(g + '/me', undefined, cookie)).json.name, data.name);
    if (g === 'society') {
      assert.equal((await call('society/exam/start', {}, cookie)).code, 403);
      db.prepare("UPDATE member SET status='Examination pending' WHERE id=?").run(receipt.json.reference);
      const ex = await call('society/exam/start', {}, cookie);
      assert.equal(ex.code, 200);
      assert(!JSON.stringify(ex.json).includes('correct'));
      assert.equal((await call('society/exam/save', {
        answers: {
          q1: '1'
        }
      }, cookie)).code, 200);
      assert.equal((await call('society/exam/finish', {}, cookie)).json.score, 100);
      assert.equal((await call('society/exam/save', {
        answers: {
          q1: '0'
        }
      }, cookie)).code, 409);
      assert.equal((await call('society/verify', {
        reference: 'unknown'
      })).json.status, 'Not found');
      db.prepare("INSERT INTO certificate VALUES('QA','Valid','QA Student','QA course','2026-11-19',?)").run(receipt.json.reference);
      assert.equal((await call('society/verify', {
        reference: 'QA'
      })).json.status, 'Valid');
    } else {
      const f = new FormData();
      for (const [k, v] of Object.entries({
        title: 'QA',
        description: 'QA artwork',
        disclosure: 'No AI',
        original: 'on'
      })) f.set(k, v);
      f.set('artwork', new Blob(['bad'], {
        type: 'image/png'
      }), 'bad.png');
      assert.equal((await call('arena/submit', f, cookie)).code, 415);
      f.set('artwork', new Blob([readFileSync('public/brand/favicon.png')], {
        type: 'image/png'
      }), 'qa.png');
      const s = await call('arena/submit', f, cookie);
      assert.equal(s.code, 201);
      assert.equal((await call('arena/submit', f, cookie)).json.reference, s.json.reference);
    }
    await call(g + '/logout', {}, cookie);
    assert.equal((await call(g + '/me', undefined, cookie)).code, 401);
  }
  const entrant={...data,programme:'brief-bank',formVersion:'2'};
  assert.equal((await call('arena/register',entrant)).code,400);
  const entrants=await Promise.all(['first','second','third'].map(name=>call('arena/register',{
    ...entrant,email:name+'@example.test',disclosureConsent:'on'
  })));
  assert.deepEqual(entrants.map(r=>r.code).sort(),[201,201,409]);
  const receipts=entrants.filter(r=>r.code===201);
  assert.equal(new Set(receipts.map(r=>r.json.assignment.prompt)).size,2);
  assert.equal(db.prepare("SELECT COUNT(*) AS count FROM member WHERE programme='brief-bank'").get().count,2);
  db.close();
  console.log('Local test records passed registration, session isolation, exam persistence/grading, registry lookup, private upload validation, retry and logout.');
} finally {
  server.close();
}
