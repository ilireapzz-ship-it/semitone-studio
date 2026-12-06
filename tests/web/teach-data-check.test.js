// tools/check_theory_data.py: the checker reports ISSUES 0 on the data in this tree, and its self-test (faults injected into a copy of
// schemas.json: unknown quality, unparseable code, id outside the registry, missing prov, wrong lengths, melody outside ghost, banned word,
// a song title, text copied from the book, ...) catches every fault. Needs python3. Skips (ok) when g1_registry.json cannot be found.
const {spawnSync}=require('child_process'), fs=require('fs'), path=require('path'); const root=path.resolve(__dirname,'../..'); const fails=[];
const ok=(c,m)=>{ console.log((c?'ok   ':'FAIL ')+m); if(!c) fails.push(m); };
const g1=[path.join(root,'tools/g1_registry.json'),path.join(root,'data/g1_registry.json'),'/home/claude/team/plan/g1_registry.json'].some(p=>fs.existsSync(p));
if(!g1){ ok(true,'skipped: no g1_registry.json in this tree (the checker needs the registry)'); process.exit(0); }
const run=a=>spawnSync('python3',['-B','tools/check_theory_data.py'].concat(a),{cwd:root,encoding:'utf8'});
const r=run([]); const out=r.stdout||'';
ok(r.status===0&&/^ISSUES 0$/m.test(out),'check_theory_data.py prints ISSUES 0'+(r.status?': '+out.split('\n').filter(l=>/FAIL/.test(l)).slice(0,3).join(' | ')+(r.stderr||'').slice(0,200):''));
ok(/PLAN FIX LIST 5\.5/.test(out)&&!/^\s+\S+\s+FAIL\s/m.test(out),'no fix-list 5.5 item reads FAIL');
const s=run(['--selftest']); const m=/selftest: (\d+)\/(\d+) faults caught; (\w+)/.exec(s.stdout||'');
ok(!!m&&m[3]==='OK'&&m[1]===m[2],'selftest catches every injected fault'+(m?' ('+m[1]+'/'+m[2]+')':': '+(s.stderr||s.stdout||'').slice(0,200)));
process.exit(fails.length?1:0);
