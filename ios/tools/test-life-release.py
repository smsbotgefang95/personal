"""Isolated release tests. No SSH, production, Xcode, or physical device writes."""
import argparse
from contextlib import nullcontext
import json
from pathlib import Path
import subprocess
import sys
import tempfile
import time
import unittest
from unittest.mock import patch, Mock

import life_release as r


class Release(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.path = Path(tmp.name)
        self.mock('TASK_DB',new=self.path/'tasks.sqlite')
        self.mock('phone',return_value='fixture-device')
        self.args = argparse.Namespace(targets=list(r.TARGETS), deploy=True, publish=None)
        self.expected = ('1.2.3', 12)
        self.data = dict(server=7, mac=dict(clean=True,revision=7), iphone=dict(clean=True,revision=7))

    def mock(self, name, **kwargs):
        p = patch.object(r,name,**kwargs)
        self.addCleanup(p.stop)
        return p.start()

    def test_fifo_and_abandoned_ticket(self):
        script = """import sys,time
from pathlib import Path
import life_release as r
p=Path(sys.argv[1])
with r.release_slot(p):
    with (p/'order').open('a') as f: f.write(sys.argv[2])
    if sys.argv[2]=='a': time.sleep(30)
"""
        jobs = []
        try:
            for n, label in enumerate('abc',1):
                jobs.append(subprocess.Popen([sys.executable,'-B','-c',script,self.path,label],
                    cwd=Path(__file__).parent))
                deadline=time.monotonic()+5
                while len(list(self.path.glob('*.ticket'))) < n or not (self.path/'order').exists():
                    self.assertLess(time.monotonic(),deadline)
                    time.sleep(.02)
            self.assertEqual((self.path/'order').read_text(),'a')
            jobs[0].kill()
            jobs[0].wait(timeout=5)
            for child in jobs[1:]:
                self.assertEqual(child.wait(timeout=5),0)
            self.assertEqual((self.path/'order').read_text(),'abc')
            self.assertFalse(list(self.path.glob('*.ticket')))
        finally:
            for job in jobs:
                if job.poll() is None:
                    job.kill()
                    job.wait()

    def batch(self, mode, requests, expected):
        script = """
import life_release as r
import argparse,sys,json,os
from pathlib import Path
state=Path(sys.argv[1])
def stub(args,folder):
    with (state/'calls').open('a') as f:
        print(json.dumps([args.targets,args.publish]),file=f)
    if sys.argv[2]=='crash': os._exit(3)
    (folder/'report.json').write_text('[]')
    return sys.argv[2]=='ok'
r.coordinate=stub
r.TASK_DB=state/"isolation.sqlite"
a=argparse.Namespace(deploy=sys.argv[3]!='check',targets=[sys.argv[4]],
                     publish=None if sys.argv[3] in ('check','resume') else sys.argv[3]*40)
sys.exit(0 if r.dispatch(a,state) else 1)
"""
        jobs=[]
        try:
            with r.release_slot(self.path):
                for label,target in requests:
                    jobs.append(subprocess.Popen([sys.executable,'-B','-c',script,
                        self.path,mode,label,target],cwd=Path(__file__).parent))
                    limit=time.monotonic()+8
                    while len(list(self.path.glob('*.ticket'))) < len(jobs)+1:
                        self.assertLess(time.monotonic(),limit)
                        time.sleep(.02)
            self.assertEqual([j.wait(timeout=12) for j in jobs],expected)
            return [json.loads(x) for x in (self.path/'calls').read_text().splitlines()]
        finally:
            for j in jobs:
                if j.poll() is None:
                    j.kill()
                    j.wait()

    def test_one_batch_and_scope_barriers(self):
        jobs=[('a','web'),('b','web'),('a','web'),('resume','web'),
              ('resume','mac'),('check','mac'),('resume','mac')]
        self.assertEqual(self.batch('ok',jobs,[0]*7),
            [[['web'],['a'*40,'b'*40]],[['mac'],None],[['mac'],None],[['mac'],None]])

    def test_resumes_share_one_install_without_publication(self):
        self.assertEqual(self.batch('ok',[('resume','iphone')]*3,[0]*3),
                         [[['iphone'],None]])

    def test_shared_failure(self):
        self.assertEqual(len(self.batch('fail',[('a','mac'),('b','mac')],[1,1])),1)

    def test_interrupted_publisher_is_not_replayed(self):
        self.assertEqual(len(self.batch('crash',[('a','mac'),('b','mac')],[3,1])),1)

    def prior(self,ok=False):
        group=[dict(task=i,deploy=True,repository='repo',targets=['mac','iphone'],
                    publish=str(i)*40) for i in (1,2,3)]
        folder=self.path/'earlier'
        folder.mkdir(exist_ok=True)
        (folder/'result.json').write_text(json.dumps(dict(ok=ok,requests=group)))
        return group

    def test_revised_commits_rejoin_without_new_window(self):
        a,b,c=[dict(q,publish=letter*40) for q,letter in zip(self.prior(),'abc')]
        clock=[0]
        self.mock('active_tasks',return_value=(1,{2,3}))
        self.mock('collect',side_effect=lambda *args:[a]+[q for t,q in [(8,b),(19,c)] if clock[0]>=t])
        with patch.object(r.time,'sleep',side_effect=lambda n:clock.__setitem__(0,clock[0]+n)), \
             patch.object(r.time,'monotonic',side_effect=lambda:clock[0]):
            group,timing=r.collect_deployment(self.path,None,a)
        self.assertEqual(group,[a,b,c])
        self.assertEqual(timing,dict(seconds=0,retry_of='earlier',rejoin_seconds=19))

    def test_missing_peer_is_never_replayed(self):
        a=self.prior()[0]
        self.mock('collect',return_value=[a])
        self.mock('active_tasks',return_value=(1,{2,3}))
        with patch.object(r.time,'monotonic',side_effect=[0,0,20,20]),patch.object(r.time,'sleep') as wait:
            group,timing=r.collect_deployment(self.path,None,a)
        wait.assert_called_once_with(0.5)
        self.assertEqual(group,[a])
        self.assertEqual(timing['rejoin_seconds'],20)

    def test_ready_retries_and_narrow_catchup_start_immediately(self):
        group=self.prior()
        self.mock('collect',return_value=group)
        with patch.object(r.time,'sleep',side_effect=AssertionError('unexpected wait')):
            self.assertEqual(r.collect_deployment(self.path,None,group[0])[0],group)
            phone=dict(group[0],publish=None,targets=['iphone'])
            r.collect.return_value=[phone]
            self.assertEqual(r.collect_deployment(self.path,None,phone)[0],[phone])

    def test_retry_boundaries(self):
        a=self.prior()[0]
        self.assertTrue(r.retry_batch(self.path,dict(a,task=None)))
        for kw in [dict(task=9,publish='b'*40),dict(repository='other'),dict(targets=['web']),
                   dict(publish=None,targets=['mac','iphone','web'])]:
            self.assertIsNone(r.retry_batch(self.path,dict(a,**kw)))
        self.prior(ok=True)
        self.assertIsNone(r.retry_batch(self.path,a))
        self.prior()
        with patch.object(r.time,'time',return_value=time.time()+3601):
            self.assertIsNone(r.retry_batch(self.path,a))

    def test_handoff_while_waiting_for_release(self):
        # A locked earlier release must not keep any of the three developer slots.
        code = """
import life_release as r
import sys
from pathlib import Path
state=Path(sys.argv[1])
r.TASK_DB=state/'tasks.sqlite'
with r.release_slot(state,dict(task=1)):
    (state/'admitted').touch()
"""
        import os
        if not os.getenv('CODEX_THREAD_ID'):
            self.skipTest('No Codex session')
        owner=r.hashlib.sha256(os.environ['CODEX_THREAD_ID'].encode()).hexdigest()
        with r.contextlib.closing(r.sqlite3.connect(r.TASK_DB)) as db:
            db.executescript("""
                CREATE TABLE jobs(ticket INTEGER PRIMARY KEY,owner TEXT,running INTEGER,expires REAL);
                CREATE TABLE turns(ticket INTEGER PRIMARY KEY,turn TEXT);
                CREATE TABLE life_tasks(ticket INTEGER PRIMARY KEY);
            """)
            with db:
                for i,name in enumerate((owner,'peer','third','waiting'),1):
                    db.execute('INSERT INTO jobs VALUES (?,?,?,?)',(i,name,int(i<=3),time.time()+90))
                    db.execute('INSERT INTO turns VALUES (?,?)',(i,'turn'))
                    db.execute('INSERT INTO life_tasks VALUES (?)',(i,))
            r.handoff(2)
            self.assertEqual(r.active_tasks(),(1,{2,3}))
            with r.release_slot(self.path):
                child=subprocess.Popen([sys.executable,'-B','-c',code,self.path],
                                       cwd=Path(__file__).parent)
                self.addCleanup(child.wait,timeout=8)
                limit=time.monotonic()+6
                while r.active_tasks()[0] is not None:
                    self.assertLess(time.monotonic(),limit)
                    time.sleep(.02)
                self.assertIsNone(child.poll())
                self.assertFalse((self.path/'admitted').exists())
                self.assertEqual(db.execute('SELECT ticket FROM jobs ORDER BY ticket').fetchall(),
                                 [(2,),(3,),(4,)])
            self.assertEqual(child.wait(timeout=6),0)
            self.assertTrue((self.path/'admitted').exists())
            with db:
                db.execute('INSERT INTO jobs VALUES (5,?,1,?)',(owner,time.time()+90))
                db.execute("INSERT INTO turns VALUES (5,'turn')")
                db.execute('INSERT INTO life_tasks VALUES (5)')
            r.handoff(1)
            self.assertEqual(r.active_tasks()[0],5)
            r.handoff(5)
            self.assertEqual(r.related_tickets(5),{1,5})

    def test_active_life_tickets_only(self):
        dbfile = self.path/'tasks.sqlite'
        with r.sqlite3.connect(dbfile) as db:
            db.execute('CREATE TABLE jobs(ticket INTEGER,owner TEXT,running INTEGER,expires REAL)')
            db.execute('CREATE TABLE life_tasks(ticket INTEGER PRIMARY KEY)')
            future = time.time()+1000
            db.executemany('INSERT INTO jobs VALUES (?,?,?,?)',[
                (1,r.hashlib.sha256(b'self').hexdigest(),1,future),
                (2,'unrelated',1,future),(3,'expired',1,0),(4,'waiting',0,future)])
            db.executemany('INSERT INTO life_tasks VALUES (?)',[(1,),(3,),(4,)])
        with patch.object(r,'TASK_DB',dbfile), patch.dict('os.environ',CODEX_THREAD_ID='self'), \
                patch.object(r.time,'sleep') as sleep:
            self.assertEqual(r.collection_window()['seconds'],0)
            sleep.assert_not_called()
            with db:
                db.execute('UPDATE jobs SET running=1 WHERE ticket=4')
            self.assertEqual(r.collection_window(),dict(other_active=1,seconds=120))
            sleep.assert_called_once_with(120)
        db.close()

    def test_check_skips_collection(self):
        self.args.deploy=False
        self.mock('coordinate',return_value=True)
        self.mock('collection_window',side_effect=AssertionError('unexpected wait'))
        self.assertTrue(r.dispatch(self.args,self.path))

    def test_tools_publication_rejects_application_changes(self):
        commit='a'*40
        self.mock('upstream',return_value='base')
        self.mock('run',side_effect=[commit+' base','ios/LifeEvents/Web/journal.js'])
        publish=self.mock('publish')
        with patch.object(r,'STATE',self.path),self.assertRaisesRegex(RuntimeError,'Only release tooling'):
            r.publish_tools(commit)
        publish.assert_not_called()

    def test_mac_recorder_is_an_independent_complete_tool_set(self):
        commit='a'*40
        files=['ios/tools/'+n for n in ('DockCapture.swift','deploy-life-mac.py',
                                        'test-life-dock.py','LifeCompassMac.md')]
        self.mock('upstream',side_effect=['base']*4+[commit])
        run=self.mock('run')
        self.mock('checkout',return_value=nullcontext(self.path))
        publish=self.mock('publish',return_value=commit)
        with patch.object(r,'STATE',self.path):
            for group in (files[:-1],files+['ios/tools/life_release.py'],files+['deploy.sh']):
                run.side_effect=[commit+' base','\n'.join(group)]
                with self.assertRaisesRegex(RuntimeError,'Only release tooling'):
                    r.publish_tools(commit)
            publish.assert_not_called()
            run.side_effect=[commit+' base','\n'.join(files)]
            self.assertEqual(r.publish_tools(commit),0)
            publish.assert_called_once_with(self.path,'base',commit)
            run.side_effect=['b'*40,'\n'.join(files)]
            self.assertEqual(r.web_revision('b'*40,commit),files)

    def test_tools_publication_never_installs(self):
        commit='a'*40
        self.mock('upstream',side_effect=['base',commit])
        self.mock('run',side_effect=[commit+' base','ios/tools/life_release.py'])
        self.mock('checkout',return_value=nullcontext(self.path))
        self.mock('publish',return_value=commit)
        release=self.mock('release')
        with patch.object(r,'STATE',self.path):
            self.assertEqual(r.publish_tools(commit),0)
        release.assert_not_called()

    def test_acknowledgments(self):
        self.assertTrue(r.synced(self.data))
        for key in ['mac','iphone']:
            for row in [{},dict(clean=False,revision=7),dict(clean=True,revision=6)]:
                self.assertFalse(r.synced(dict(self.data,**{key:row})))

    def test_moved_main_rechecks_without_republishing(self):
        self.args.publish='a'*40
        self.mock('upstream',side_effect=['old','published','new'])
        self.mock('run',return_value='published')
        self.mock('checkout',side_effect=lambda sha:nullcontext(self.path))
        publish = self.mock('publish',return_value='published')
        release = self.mock('release',side_effect=[r.Moved('advanced'),None])
        self.assertTrue(r.coordinate(self.args,self.path))
        publish.assert_called_once()
        self.assertEqual([c.args[1] for c in release.call_args_list],['published','new'])
        self.assertEqual([x['status'] for x in json.loads((self.path/'report.json').read_text())],
                         ['incomplete','verified'])

    def test_main_keeps_moving(self):
        self.mock('upstream',return_value='sha')
        self.mock('checkout',side_effect=lambda sha:nullcontext(self.path))
        self.mock('release',side_effect=r.Moved('advanced'))
        self.assertFalse(r.coordinate(self.args,self.path))

    def test_device_safety(self):
        self.mock('guard_revision')
        run=self.mock('run')
        self.mock('validate',return_value=self.expected)
        device=self.mock('device',return_value=self.expected)
        build=self.mock('build')
        r.update('iphone',self.path,'sha',self.expected,self.path,{})
        build.assert_not_called()
        device.return_value=('1.2.4',13)
        with self.assertRaisesRegex(RuntimeError,'downgrade'):
            r.update('iphone',self.path,'sha',self.expected,self.path,{})
        device.side_effect=[('1.2.2',11),('1.2.4',13)]
        with self.assertRaisesRegex(RuntimeError,'Concurrent'):
            r.update('iphone',self.path,'sha',self.expected,self.path,{})
        self.assertFalse(any('install' in c.args for c in run.call_args_list))

    def test_iphone_install_and_readback(self):
        self.mock('guard_revision')
        self.mock('run')
        command=self.mock('phone_command')
        self.mock('validate',return_value=self.expected)
        self.mock('build',return_value='signed.app')
        self.mock('device',side_effect=[('1.2.2',11),('1.2.2',11),self.expected])
        self.assertEqual(r.update('iphone',self.path,'sha',self.expected,self.path,{}),self.expected)
        command.assert_called_once_with('install','signed.app')

    def test_temporary_xpc_loss_and_timeout(self):
        ok=subprocess.CompletedProcess([],0,'Life Compass   '+r.BUNDLE+'   1.2.3   12\n','')
        fail=subprocess.CompletedProcess([],1,'','A required XPC connection to remoteService was unavailable.')
        with patch.object(r.subprocess,'run',side_effect=[fail,ok]) as call, \
                patch.object(r.time,'sleep') as sleep:
            self.assertEqual(r.device('iphone'),self.expected)
            self.assertEqual([c.args[0] for c in sleep.call_args_list],[1])
            for c in call.call_args_list:
                self.assertIn('--bundle-id',c.args[0])
                self.assertIn(r.BUNDLE,c.args[0])
                self.assertIn('fixture-device',c.args[0])

    def test_final_disconnect_defers_without_install_retry(self):
        report=self.rehearsal()
        self.args.targets=['iphone']
        self.args.requests=[dict(repository='repo')]
        r.device.side_effect=r.PhoneConnectionError('timeout')
        r.release(self.path,'sha',self.args,self.path/'job'/'1',report)
        self.assertTrue(report['phone_deferred'])
        self.assertEqual(report['errors']['iphone'],'timeout')
        r.update.assert_called_once()
        r.finish_phone_check(self.args.phone_path,report,self.path/'job')
        self.args.deploy=False
        second={'errors':{}}
        r.release(self.path,'sha',self.args,self.path/'peer'/'1',second)
        self.assertTrue(second['cooldown'])
        r.verify_device.assert_called_once()
        r.device.assert_called_once()

    def test_shared_phone_followup(self):
        path = r.phone_queue(self.path,'abc','repo')
        self.assertNotEqual(path,r.phone_queue(self.path,'def','repo'))
        self.assertNotEqual(path,r.phone_queue(self.path,'abc','other'))
        first = dict(commit='abc',phone_deferred=True,errors={'iphone':'offline'})
        with patch.object(r.time,'time',return_value=10):
            r.finish_phone_check(path,first,self.path/'one')
        second = dict(first)
        with patch.object(r.time,'time',return_value=50):
            with self.assertRaises(r.PhoneConnectionError):
                r.check_cooldown(path,second)
            r.finish_phone_check(path,second,self.path/'two')
        with patch.object(r.time,'time',return_value=71):
            r.check_cooldown(path,{})
        r.finish_phone_check(path,dict(iphone={},errors={'iphone':'wrong build'}),self.path)
        self.assertEqual(json.loads(path.read_text())['waiting'],['one','two'])
        verified = dict(iphone={'build':12},errors={'journal':'pending'})
        r.finish_phone_check(path,verified,self.path/'three')
        self.assertEqual(verified['phone_follow_ups'],['one','two'])
        self.assertEqual(verified['errors'],{'journal':'pending'})
        self.assertFalse(json.loads(path.read_text())['waiting'])

    def test_bounded_icon_retries(self):
        fail=subprocess.CompletedProcess([],1,'','CoreDeviceError error 4000')
        with patch.object(r.subprocess,'run',return_value=fail) as call,patch.object(r.time,'sleep'):
            with self.assertRaises(r.PhoneConnectionError):
                r.phone_command('appIcon')
            self.assertEqual(call.call_count,2)

    def test_failed_icon_file_cannot_pass_next_read(self):
        evidence=self.path/'iphone.png'
        evidence.write_bytes(b'prior evidence')
        def incomplete(cmd,**kwargs):
            dest=Path(cmd[cmd.index('--destination')+1])
            self.assertFalse(dest.exists())
            if attempt.call_count == 1:
                dest.write_bytes(b'partial bytes')
                return subprocess.CompletedProcess(cmd,1,'','connection reset')
            return subprocess.CompletedProcess(cmd,0,'','')
        with patch.object(r.subprocess,'run',side_effect=incomplete) as attempt,patch.object(r.time,'sleep'):
            with self.assertRaisesRegex(r.PhoneConnectionError,'no data'):
                r.phone_icon(self.path,self.path)
            self.assertEqual(attempt.call_count,2)
        self.assertEqual(evidence.read_bytes(),b'prior evidence')

    def test_no_retry_on_nontransport_error(self):
        for why in ['reason: Locked','Not paired','Invalid code signature','Unknown failure']:
            fail=subprocess.CompletedProcess([],1,'',why)
            with patch.object(r.subprocess,'run',return_value=fail) as call:
                with self.assertRaises(RuntimeError) as error:
                    r.device('iphone')
                self.assertNotIsInstance(error.exception,r.PhoneConnectionError)
                self.assertEqual(call.call_count,1)

    def test_install_timeout_does_not_repeat_install(self):
        before=('1.2.2',11)
        report={}
        self.mock('device',side_effect=[before,self.expected])
        with patch.object(r.subprocess,'run',side_effect=subprocess.TimeoutExpired('install',300)) as call, \
                patch.object(r.time,'sleep'):
            self.assertEqual(r.install_iphone('app',before,self.expected,report),self.expected)
            self.assertEqual(call.call_count,1)
            self.assertTrue(report['iphone_install_recovered'])

    def test_unconfirmed_or_newer_install_never_replays(self):
        before=('1.2.2',11)
        for version,count in [(before,3),(('1.2.4',13),1)]:
            with patch.object(r,'phone_command',side_effect=r.PhoneConnectionError('disconnected')) as install, \
                    patch.object(r,'device',return_value=version) as device,patch.object(r.time,'sleep'):
                with self.assertRaises(RuntimeError):
                    r.install_iphone('app',before,self.expected,{})
                self.assertEqual(device.call_count,count)
                install.assert_called_once()

    def test_recovered_version_still_checks_icon_and_final_version(self):
        self.rehearsal()
        self.args.targets=['iphone']
        r.update.return_value=self.expected
        report={'errors':{}}
        r.release(self.path,'sha',self.args,self.path,report)
        r.verify_device.assert_called_once_with('iphone',self.path,self.expected,self.path,self.expected)
        r.device.assert_called_once_with('iphone')

    def test_only_retry_identical_dock_build(self):
        self.mock('guard_revision')
        self.mock('device',return_value=self.expected)
        run=self.mock('run')
        with patch.object(r,'STATE',self.path), patch.object(r.subprocess,'run',
                side_effect=[Mock(returncode=1),Mock(returncode=0)]) as exe:
            self.assertIn('retest',r.mac_install(self.path,'app',self.path,self.expected))
            self.assertIn('--retry',exe.call_args.args[0])
            run.assert_any_call('diff','-qr',r.MAC,'app')
            self.assertFalse((self.path/'dock-pending.json').exists())

    def test_versioned_publication(self):
        project = self.path/r.PROJECT
        project.parent.mkdir(parents=True)
        project.write_text(('ASSETCATALOG_COMPILER_APPICON_NAME = PinkBow;\n'
            'MARKETING_VERSION = 1.2.3;\nCURRENT_PROJECT_VERSION = 12;\n')*2)
        self.mock('device',return_value=('1.2.3',13))
        self.mock('guard_revision')
        self.mock('validate',return_value=self.expected)
        def fake(*args,**kwargs):
            if 'diff' in args: return 'ios/LifeEvents/Web/journal.css' if len(args)>3 else ''
            if 'rev-list' in args: return 'sha parent'
            return 'parent'
        run=self.mock('run',side_effect=fake)
        r.publish(self.path,'parent','a'*40)
        self.assertEqual(r.version(self.path),('1.2.3',14))
        run.assert_any_call('git','push','origin','HEAD:refs/heads/main',cwd=self.path)

    def test_local_git_publication_after_another_release(self):
        # Exercise real cherry-pick, generated assets, versioning and fast-forward
        # push against a private local bare repository. No external transport.
        upstream = self.path/'fixture.git'
        repo = self.path/'repo'
        repo.mkdir()
        def git(*args):
            return subprocess.check_output(['git','-c','protocol.allow=never',
                '-c','protocol.file.allow=always',*args],cwd=repo,text=True).strip()
        git('init','-q','--bare',str(upstream))
        git('init','-q','-b','main')
        git('config','user.name','Release Test')
        git('config','user.email','example@example.invalid')
        git('config','commit.gpgsign','false')
        git('remote','add','origin',str(upstream))
        proj=repo/r.PROJECT
        proj.parent.mkdir(parents=True)
        proj.write_text(('ASSETCATALOG_COMPILER_APPICON_NAME = PinkBow;\n'
            'MARKETING_VERSION = 1.2.3;\nCURRENT_PROJECT_VERSION = 12;\n')*2)
        app=repo/'ios/LifeEvents/Web'
        app.mkdir(parents=True)
        (app/'journal.css').write_text('base')
        (repo/'assets').mkdir()
        (repo/'assets/life-timeline.css').write_text('base')
        (repo/'scripts').mkdir()
        (repo/'scripts/build-life-timeline.cjs').write_text(
            "const fs=require('fs'), f='assets/life-timeline.css', s=fs.readFileSync('ios/LifeEvents/Web/journal.css');"
            "if(process.argv.includes('--check')){if(!fs.readFileSync(f).equals(s))process.exit(1)}else fs.writeFileSync(f,s)")
        tools=repo/'ios/tools'
        tools.mkdir()
        guard=tools/'check-life-events-icon.sh'
        guard.write_text('#!/bin/sh\nexit 0\n')
        guard.chmod(0o700)
        git('add','.')
        git('commit','-qm','base')
        git('switch','-qc','review')
        (app/'journal.css').write_text('reviewed')
        git('commit','-qam','review')
        commit=git('rev-parse','HEAD')
        git('switch','-q','main')
        (repo/'other').write_text('keep')
        git('add','other')
        git('commit','-qm','another release')
        git('push','-q','origin','main')
        sha=git('rev-parse','HEAD')
        git('switch','-qc','second')
        (app/'editor.js').write_text('second change')
        git('add','.')
        git('commit','-qm','second change')
        second=git('rev-parse','HEAD')
        (app/'journal.css').write_text('conflicting change')
        git('commit','-qam','conflict')
        conflict=git('rev-parse','HEAD')
        git('switch','-q','main')
        (repo/'other').write_text('uncommitted')
        self.mock('device',return_value=self.expected)
        self.mock('guard_revision')
        with patch.object(r,'ROOT',repo), patch.dict('os.environ',GIT_ALLOW_PROTOCOL='file'):
            with r.checkout(sha) as tree:
                with self.assertRaises(RuntimeError):
                    r.publish(tree,sha,[commit,conflict])
            self.assertEqual(git('rev-parse','origin/main'),sha)
            with r.checkout(sha) as tree:
                pushed=r.publish(tree,sha,[commit,second,commit])
                self.assertEqual((tree/'ios/LifeEvents/Web/editor.js').read_text(),'second change')
                self.assertEqual(r.version(tree),('1.2.3',13))
        self.assertEqual(git('rev-parse','origin/main'),pushed)
        self.assertEqual(git('show','origin/main:assets/life-timeline.css'),'reviewed')
        self.assertEqual(git('show','origin/main:other'),'keep')
        self.assertEqual((repo/'other').read_text(),'uncommitted')
        self.assertEqual(git('rev-parse','HEAD'),sha)

    def rehearsal(self):
        self.mock('guard_revision')
        self.mock('validate',return_value=self.expected)
        self.mock('verify_web',return_value={'files':15})
        self.mock('verify_device',return_value={'build':12})
        self.mock('device',return_value=self.expected)
        self.mock('journal',return_value=self.data)
        self.mock('run')
        self.mock('update')
        report={'errors':{}}
        return report

    def test_tooling_only_revision(self):
        old,new='a'*40,'b'*40
        with patch.object(r,'run',side_effect=[old,'ios/tools/life_release.py']):
            self.assertEqual(r.web_revision(old,new),['ios/tools/life_release.py'])
        for paths in ('assets/site.css','ios/tools/other.py','deploy.sh',''):
            with patch.object(r,'run',side_effect=[old,paths]), self.assertRaises(r.WebDrift):
                r.web_revision(old,new)
        with patch.object(r,'run',return_value=new),self.assertRaises(RuntimeError):
            r.web_revision(old,new)

    def test_static_manifest(self):
        source,live=self.path/'source',self.path/'live'
        for tree in (source,live):
            (tree/'data').mkdir(parents=True)
            (tree/'data/vocabulary-overrides.json').write_text(tree.name)
            (tree/'page.html').write_text('ok')
        (source/'ios').mkdir()
        (source/'ios/tool').write_text('new')
        (live/'site-revisions.json').write_text('generated')
        def digest(tree):
            return subprocess.check_output([sys.executable,'-B','-',str(tree),tree.name],
                                           input=r.WEB_DIGEST,text=True)
        cache=live/'server/__pycache__'
        cache.mkdir(parents=True)
        (cache/'books_api.cpython-312.pyc').touch()
        expected=digest(source)
        self.assertEqual(digest(live),expected)
        (live/'page.html').write_text('no')
        self.assertNotEqual(digest(live),expected)
        (live/'page.html').unlink()
        self.assertNotEqual(digest(live),expected)
        (live/'page.html').write_text('ok')
        (live/'extra').touch()
        self.assertNotEqual(digest(live),expected)

    def test_two_web_recoveries_only_one_deploy(self):
        report=self.rehearsal()
        self.args.targets=['web']
        r.verify_web.side_effect=[r.WebDrift('old'),{}, {}, {}, {}]
        r.release(self.path,'sha',self.args,self.path,report)
        peer={'errors':{}}
        r.release(self.path,'sha',self.args,self.path,peer)
        self.assertFalse(report['errors'] or peer['errors'])
        self.assertIn('without redeploy',peer['web_recovery'])
        self.assertEqual(sum(c.args[0]=='ssh' for c in r.run.call_args_list),1)
        self.assertEqual(r.verify_web.call_count,5)

    def test_failed_probe_never_triggers_deploy(self):
        report=self.rehearsal()
        self.args.targets=['web']
        r.verify_web.side_effect=RuntimeError('network')
        r.release(self.path,'sha',self.args,self.path,report)
        self.assertIn('web',report['errors'])
        self.assertFalse(any(c.args[0]=='ssh' for c in r.run.call_args_list))

    def test_check_does_not_install(self):
        report=self.rehearsal()
        self.args.deploy=False
        r.release(self.path,'sha',self.args,self.path,report)
        r.update.assert_not_called()
        self.assertFalse(any('ssh' in c.args for c in r.run.call_args_list))
        self.assertFalse(report['errors'])

    def test_device_only_and_pending_data(self):
        report=self.rehearsal()
        self.args.targets=['iphone']
        self.data['mac']['clean']=False
        r.release(self.path,'sha',self.args,self.path,report)
        self.assertEqual(r.update.call_args.args[0],'iphone')
        r.verify_web.assert_not_called()
        self.assertEqual(list(report['errors']),['journal'])

    def test_partial_failure_preserves_other_checks(self):
        report=self.rehearsal()
        r.update.side_effect=[RuntimeError('locked'),None]
        r.release(self.path,'sha',self.args,self.path,report)
        self.assertIn('mac',report['errors'])
        self.assertIn('iphone',report)
        self.assertIn('web',report)
        r.run.assert_any_call('ssh','personal-prod','cd /home/dev1/personal && ./deploy.sh')


if __name__ == '__main__':
    unittest.main()
