#!/usr/bin/env python3
"""One Life Compass release at a time across all checkouts on this Mac."""
import argparse
import hashlib
import sqlite3
import contextlib
import fcntl
import json
import os
from pathlib import Path
import plistlib
import re
import subprocess
import sys
import tempfile
import time
from html.parser import HTMLParser

ROOT = Path(__file__).resolve().parents[2]
HOME = Path.home()
STATE = HOME / 'Library/Application Support/LifeCompassReleases'
QUEUE = HOME / '.codex/build-queue/queue'
MAC = Path('/Applications/Life Compass.app')
def phone():
    path = STATE/'iphone-udid'
    require(path.is_file(), 'Missing local operator iPhone identifier: '+str(path))
    value = path.read_text().strip()
    require(re.fullmatch(r'[A-Fa-f0-9]{8}-[A-Fa-f0-9]{16}',value), 'Invalid iPhone identifier')
    return value


BUNDLE = 'com.homehomehooray.personal.LifeEvents'
TEAM = 'MFXH6TW4WT'
PROJECT = 'ios/LifeEvents.xcodeproj/project.pbxproj'
SITE = 'https://personal.homehomehooray.com'
TARGETS = ('web', 'mac', 'iphone')
TICKET = None
BATCH_WINDOW = 120
RETRY_GRACE = 20
TASK_DB = Path('/private/tmp') / ('codex-task-queue-%d' % os.getuid()) / 'tasks.sqlite'


def require(ok, message):
    if not ok:
        raise RuntimeError(message)


class Moved(Exception):
    pass


def run(*args, cwd=None, stdin=None, timeout=None):
    result = subprocess.run(args, cwd=cwd or ROOT, input=stdin, text=True, stdout=subprocess.PIPE,
                            timeout=timeout, pass_fds=(() if TICKET is None else (TICKET,)))
    if result.returncode:
        if result.stdout:
            print(result.stdout[-2000:], file=sys.stderr)
        raise RuntimeError(f'{args[0]} failed ({result.returncode})')
    return result.stdout.strip()


@contextlib.contextmanager
def release_slot(state, request=None):
    """Each ticket is held by an open descriptor, never a stale PID or a timer."""
    global TICKET
    state.mkdir(mode=0o700, parents=True, exist_ok=True)
    st = state.lstat()
    require(not state.is_symlink() and st.st_uid == os.getuid() and not st.st_mode & 0o077,
            'Expected a private release directory')
    with (state/'guard').open('a') as guard:
        fcntl.flock(guard, fcntl.LOCK_EX)
        number = max((int(p.stem) for p in state.glob('*.ticket')), default=0) + 1
        path = state/f'{number:020}.ticket'
        ticket = path.open('x')
        fcntl.flock(ticket, fcntl.LOCK_EX)
        if request:
            json.dump(request, ticket)
            ticket.flush()
        older = sorted(p for p in state.glob('*.ticket') if p < path)
    with ticket:
        try:
            if request:
                # Ticket is flushed and locked before relinquishing development.
                handoff(request.get('task'))
            for p in older:
                try:
                    with p.open() as prior:
                        print('Waiting for earlier Life Compass release', flush=True)
                        fcntl.flock(prior, fcntl.LOCK_EX)
                        # Compare inodes before collecting an abandoned ticket.
                        with (state/'guard').open('a') as guard:
                            fcntl.flock(guard, fcntl.LOCK_EX)
                            if os.path.samestat(os.fstat(prior.fileno()), p.stat()):
                                p.unlink()
                except FileNotFoundError:
                    continue
            TICKET = ticket.fileno()
            print('Life Compass release slot reserved', flush=True)
            yield path
        finally:
            TICKET = None
            path.unlink(missing_ok=True)


def upstream():
    remote = run('git','remote','get-url','origin')
    require(re.fullmatch(r'(?:git@github\.com(?:-personal)?:|https://github\.com/)smsbotgefang95/personal(?:\.git)?',
                         remote, re.I), 'Unexpected Personal repository origin')
    require(run('git','remote','get-url','--push','origin') == remote, 'Different push destination')
    run('git', 'fetch', 'origin', 'refs/heads/main:refs/remotes/origin/main')
    return run('git', 'rev-parse', 'origin/main')


def guard_revision(sha):
    current = upstream()
    if current != sha:
        require(run('git','merge-base',sha,current) == sha, 'GitHub history diverged')
        raise Moved('GitHub main advanced')


@contextlib.contextmanager
def checkout(sha):
    with tempfile.TemporaryDirectory(prefix='life-release-') as tmp:
        root = Path(tmp)/'source'
        run('git', 'worktree', 'add', '--quiet', '--detach', root, sha)
        try:
            yield root
        finally:
            # Only remove the disposable worktree created by this invocation.
            run('git', 'worktree', 'remove', '--force', root)


def identity(path):
    info = plistlib.loads(path.read_bytes())
    require(info['CFBundleIdentifier'] == BUNDLE, 'Unexpected bundle ID')
    return info['CFBundleShortVersionString'], int(info['CFBundleVersion'])


class PhoneConnectionError(RuntimeError):
    """An interrupted transport says nothing about whether a write succeeded."""


def phone_command(operation, *extra):
    """Only retry read-only operations. Keep one paired device for all attempts."""
    identifier = phone()
    install = operation == 'install'
    require(operation in ('apps', 'appIcon', 'install'), 'Unexpected device operation')
    action = ('install','app') if install else ('info',operation)
    args = ['xcrun','devicectl','device',*action,'--device',identifier,*extra]
    if not install:
        args.extend(['--timeout','7'])
    for attempt, delay in enumerate((0,) if install else (0,1),1):
        if delay:
            print(f'iPhone {operation}: retry {attempt}/2 after connection failure',flush=True)
            time.sleep(delay)
        if operation == 'appIcon' and '--destination' in extra:
            # Only phone_icon's private scratch file, never prior verified evidence.
            destination = Path(extra[extra.index('--destination')+1])
            if attempt > 1:
                destination.unlink(missing_ok=True)
        try:
            result = subprocess.run(args,cwd=ROOT,text=True,capture_output=True,
                                    timeout=300 if install else 9,
                                    pass_fds=(() if TICKET is None else (TICKET,)))
        except subprocess.TimeoutExpired:
            reason = 'command timed out'
            continue
        if not result.returncode:
            if operation == 'appIcon' and '--destination' in extra and (
                    not destination.is_file() or not destination.stat().st_size):
                reason = 'icon transfer returned no data'
                continue
            return result.stdout.strip()
        detail = (result.stderr+'\n'+result.stdout).lower()
        if any(s in detail for s in ('device is locked','device was locked','device is passcode locked',
                                     'could not be, unlocked','reason: locked','device is not unlocked')):
            raise RuntimeError(f'iPhone {operation}: unlock the paired phone and retry')
        if any(s in detail for s in ('not paired','untrusted','trust this computer','provisioning profile',
                                     'code signature','signature verification','permission denied')):
            raise RuntimeError(f'iPhone {operation}: pairing, signing or permission failure')
        if not any(s in detail for s in ('coredeviceerror error 4000','connection to a remote process',
                'xpc connection','connection lost','connection was interrupted','connection invalidated',
                'connection reset','device disconnected','device is disconnected','lost connection',
                'tunnel connection','timed out','timeout expired','due to a timeout',
                'connection was invalidated','connection to the device was lost')):
            raise RuntimeError(f'iPhone {operation}: devicectl failed ({result.returncode})')
        reason = 'device connection interrupted'
    raise PhoneConnectionError(f'iPhone {operation}: {reason} after {attempt} attempt(s)')


def install_iphone(app, before, expected, report):
    """Recover a lost acknowledgement by reading the phone, never replaying a write."""
    try:
        phone_command('install',app)
    except PhoneConnectionError as exc:
        report['iphone_install_notice'] = str(exc)
        print(exc,'Checking installed version before taking further action.',flush=True)
    for delay in (0,1,2):
        if delay:
            time.sleep(delay)
        current = device('iphone')
        if current == expected:
            if 'iphone_install_notice' in report:
                report['iphone_install_recovered'] = True
            return current
        require(current == before,'Concurrent iPhone change, refusing another installation')
    raise RuntimeError(f'iPhone still reports {before}, expected {expected}. Recheck before retrying.')


def device(name):
    if name == 'mac':
        return identity(MAC/'Contents/Info.plist')
    output = phone_command('apps','--bundle-id',BUNDLE)
    hits = re.findall(r'\s'+re.escape(BUNDLE)+r'\s+([\d.]+)\s+(\d+)\s*$', output, re.M)
    require(len(hits) == 1, 'Cannot identify Life Compass on the paired iPhone')
    return hits[0][0], int(hits[0][1])


def version(root):
    project = (root/PROJECT).read_text()
    def field(key):
        values = re.findall(r'\b'+key+r' = ([^;]+);', project)
        require(len(values) >= 2 and len(set(values)) == 1, 'Inconsistent '+key)
        return values[0]
    require(field('ASSETCATALOG_COMPILER_APPICON_NAME') == 'PinkBow', 'Wrong app icon')
    return field('MARKETING_VERSION'), int(field('CURRENT_PROJECT_VERSION'))


def validate(root):
    run(ROOT/'ios/tools/check-life-events-icon.sh', root)
    run('node', 'scripts/build-life-timeline.cjs', '--check', cwd=root)
    require(not run('git', 'status', '--porcelain', cwd=root), 'Dirty release checkout')
    return version(root)


def publish(root, sha, commit):
    """Apply the reviewed inputs in FIFO order before one generation and push."""
    commits = [commit] if isinstance(commit, str) else list(dict.fromkeys(commit))
    pending = []
    native = False
    for item in commits:
        require(re.fullmatch('[0-9a-f]{40}', item), 'Pass the full reviewed commit SHA')
        if run('git', 'merge-base', sha, item) == item:
            continue
        require(len(run('git','rev-list','--parents','-1',item).split()) == 2,
                'Supply a single non-merge commit per request')
        files = run('git','diff','--name-only',item+'^',item).splitlines()
        native |= any(p.startswith(('ios/LifeEvents/', 'ios/LifeEvents.xcodeproj/')) for p in files)
        pending.append(item)
    if not pending:
        return sha
    before = version(root)
    installed = [device(n)[1] for n in ('mac','iphone')] if native else []
    for item in pending:
        print('Applying reviewed commit', item, flush=True)
        if run('git','rev-parse',item+'^') == run('git','rev-parse','HEAD',cwd=root):
            run('git','switch','--detach',item,cwd=root)
        else:
            run('git','-c','rerere.enabled=false','cherry-pick','-x',item,cwd=root)
    if len(pending) > 1:
        # A clean cherry-pick can still undo an earlier edit. Require each
        # reviewed patch to remain independently reversible in the final tree.
        for item in pending:
            diff = subprocess.check_output(['git','diff','--binary','--no-ext-diff',
                                            item+'^',item],cwd=root)
            check = subprocess.run(['git','apply','--reverse','--check','--index','-'],
                                   input=diff,cwd=root)
            require(not check.returncode, 'Review overlapping changes for '+item)
    changed = run('git', 'diff', '--name-only', sha, 'HEAD', cwd=root).splitlines()
    require(changed, 'Empty publication')
    if native:
        # Keep generated files out of source-only cherry-picks. Rebuild against
        # the latest serialized base so another chat's assets are retained.
        generated = ['assets/life-timeline.js', 'assets/life-timeline.css',
                     'assets/life-people.js', 'assets/life-people.css', 'assets/life-merge.js',
                     'life-events.html', 'life-events-table.html',
                     'assets/fonts/SourceHanSerifCN-Bold.otf', 'assets/fonts/LICENSE.txt',
                     'ios/LifeEvents/Web/food-reference.js']
        if not set(changed).intersection(generated):
            run('node','scripts/build-life-timeline.cjs',cwd=root)
            updates = run('git','diff','--name-only',cwd=root).splitlines()
            require(set(updates) <= set(generated), 'Unexpected generated changes')
            if updates:
                run('git','commit','-m','Refresh shared Life Compass assets','--',*updates,cwd=root)
        floor = max(before[1], *installed)
        planned = version(root)
        if planned == before:
            path = root/PROJECT
            path.write_text(path.read_text().replace(
                f'CURRENT_PROJECT_VERSION = {before[1]};', f'CURRENT_PROJECT_VERSION = {floor+1};'))
            run('git', 'commit', '-m', 'Version Life Compass release', '--', PROJECT, cwd=root)
        require(version(root)[1] > floor, 'Release would reuse an installed or published build')
    validate(root)
    guard_revision(sha)
    tip = run('git', 'rev-parse', 'HEAD', cwd=root)
    try:
        run('git', 'push', 'origin', 'HEAD:refs/heads/main', cwd=root)
    except RuntimeError:
        current = upstream()
        if run('git','merge-base',tip,current) != tip:
            guard_revision(sha)
            raise
    print('Published', tip, flush=True)
    return tip


class Assets(HTMLParser):
    def __init__(self):
        super().__init__()
        self.files = set()

    def handle_starttag(self, tag, attrs):
        for key, value in attrs:
            if key in ('src','href') and value and re.fullmatch(
                    r'assets/[\w.-]+\.(?:css|js)(?:\?v=[\w.-]+)?', value):
                self.files.add(value)


TOOL_FILES = {'ios/tools/'+name for name in
              ('LifeCompassRelease.md','life_release.py','test-life-release.py')}


MAC_RECORDING_FILES = {'ios/tools/'+name for name in
                       ('DockCapture.swift','deploy-life-mac.py','test-life-dock.py','LifeCompassMac.md')}


class WebDrift(RuntimeError):
    pass


def web_revision(tracked, sha):
    require(re.fullmatch('[0-9a-f]{40}',tracked), 'Invalid production revision')
    if tracked == sha:
        return []
    require(run('git','merge-base',tracked,sha) == tracked,
            'Production history diverged or advanced')
    changed = run('git','diff','--no-renames','--name-only',tracked,sha).splitlines()
    if not changed or not set(changed) <= (TOOL_FILES | MAC_RECORDING_FILES):
        raise WebDrift(f'Production tracks {tracked}, expected {sha}')
    return changed


# Execute identical, read-only hashing on the clean checkout and nginx tree.
# The deployment script replaces two seed files with operator data.
WEB_DIGEST = """
import hashlib, json, sys
from pathlib import Path
root = Path(sys.argv[1])
source = sys.argv[2] == 'source'
files = {}
for path in root.rglob('*'):
    name = path.relative_to(root).as_posix()
    if name.startswith(('ios/','macos/')) or name == 'site-revisions.json':
        continue
    if any(part.startswith('.git') or part in ('README.md','deploy.sh')
           for part in Path(name).parts):
        continue
    if source and (name in ('data/life-events.json','scripts/.fixtures/kpi-dashboard.html.txt',
                            'server/vocabulary_api.py') or name.startswith('server/financial_compass/')):
        continue
    if path.is_symlink():
        raise ValueError('Unexpected symlink in static files')
    if path.is_dir():
        continue
    if Path(name).match('server/__pycache__/*.cpython-[0-9]*.pyc'):
        continue
    if name in ('data/vocabulary-overrides.json','data/learning-english-custom.json'):
        files[name] = 'runtime'
        continue
    digest = hashlib.sha256()
    with path.open('rb') as stream:
        for block in iter(lambda: stream.read(1048576), b''):
            digest.update(block)
    files[name] = digest.hexdigest()
print(json.dumps(files,sort_keys=True))
"""


def verify_static(root):
    expected = run(sys.executable,'-B','-',str(root),'source',stdin=WEB_DIGEST,timeout=60)
    actual = run('ssh','personal-prod','python3 -B - /var/www/personal live',
                 stdin=WEB_DIGEST,timeout=60)
    local,live = json.loads(expected),json.loads(actual)
    if local != live:
        differences = sorted(k for k in local.keys() | live.keys() if local.get(k) != live.get(k))
        raise WebDrift(f'Production static files differ ({len(differences)}): '+repr(differences[:30]))
    return hashlib.sha256(expected.encode()).hexdigest()


def verify_web(root, sha):
    status = run('curl', '-fsSI', SITE, timeout=30).splitlines()[0]
    require(' 200' in status, status)
    remote = run('ssh', 'personal-prod', 'cd /home/dev1/personal && '
                 'git rev-parse HEAD origin/main && git merge-base --is-ancestor origin/main HEAD',
                 timeout=45).splitlines()
    tools = web_revision(remote[-1],sha)
    digest = verify_static(root)
    pages = {'life-events.html','life-events-table.html'}
    parser = Assets()
    for page in pages:
        parser.feed((root/page).read_text())
    require({'assets/life-timeline.js','assets/life-timeline.css'} <=
            {f.split('?')[0] for f in parser.files}, 'Missing journal assets')
    for url in sorted(pages | parser.files):
        data = subprocess.check_output(['curl','-fsS','--max-time','30',SITE+'/'+url])
        require(data == (root/url.split('?')[0]).read_bytes(), 'Served file differs: '+url)
    return dict(http=status, production=remote[-2], tracked=remote[-1],
                tooling_only=tools, static_digest=digest, files=len(pages | parser.files))


ACK = """
import json
def read(name):
    with open(name+'.json') as f:
        return json.load(f)
devices=read('devices')
acks=read('sync-dashboard')
data={'server': read('journal')['revision']}
for key in ('mac','iphone'):
    row=acks.get(key,{})
    if key in devices and row.get('binding')==devices[key]:
        data[key]={k:row.get(k) for k in ('revision','clean','checked')}
print(json.dumps(data))
"""


def synced(data):
    return type(data.get('server')) is int and all(
        data.get(n,{}).get('revision') == data['server'] and data[n].get('clean') is True
        for n in ('mac','iphone'))


def journal(wait):
    end = time.monotonic()+wait
    while True:
        result = json.loads(run('ssh','personal-prod',
            'cd /home/dev1/personal-data/life-journal && python3 -', stdin=ACK, timeout=30))
        if synced(result) or time.monotonic() >= end:
            return result
        time.sleep(5)


def phone_icon(root, folder):
    from PIL import Image, ImageChops, ImageStat
    path = folder/'iphone.png'
    with tempfile.TemporaryDirectory(dir=folder) as tmp:
        fresh = Path(tmp)/'icon.png'
        phone_command('appIcon','--app-bundle-id',BUNDLE,'--allow-placeholder','false',
                      '--destination',fresh)
        fresh.replace(path)
    source = root/'ios/LifeEvents/Assets.xcassets/PinkBow.appiconset/LifeEvents.png'
    images = [Image.open(p).convert('RGB').resize((96,96)) for p in (source,path)]
    diff = ImageChops.difference(*images)
    # Ignore the OS corner mask, but check the bow independently.
    for box in ((8,8,88,88),(9,9,40,35)):
        require(max(ImageStat.Stat(diff.crop(box)).mean) < 24, 'Inspect iPhone icon: '+str(path))
    return str(path)


def verify_device(name, root, expected, folder, current=None):
    if current is None:
        current = device(name)
    require(current == expected, f'{name} has {current}, expected {expected}')
    result = dict(bundle=BUNDLE, version=current[0], build=current[1])
    if name == 'mac':
        run('codesign','--verify','--deep','--strict',MAC)
        run('diff','-qr', root/'ios/LifeEvents/Web', MAC/'Contents/Resources/Web')
        require((MAC/'Contents/Resources/PinkBow.icns').is_file(), 'Mac icon missing')
        result['icon'] = 'PinkBow.icns'
    else:
        result['icon'] = phone_icon(root, folder)
    return result


def build(root, name, expected, folder):
    mac = name == 'mac'
    dest = 'platform=macOS' if mac else 'id='+phone()
    derived = root.parent/'DerivedData'
    with (folder/(name+'.log')).open('w') as log:
        subprocess.run([QUEUE,'run','Life Compass '+name,'xcodebuild',
            '-project','ios/LifeEvents.xcodeproj','-scheme','LifeEvents',
            '-configuration','Release','-destination',dest,'-derivedDataPath',derived,
            'DEVELOPMENT_TEAM='+TEAM,'build'], cwd=root, stdout=log, stderr=subprocess.STDOUT,
            pass_fds=(TICKET,), check=True)
    product = 'Release' if mac else 'Release-iphoneos'
    app = derived/'Build/Products'/product/'Life Compass.app'
    require(identity(app/('Contents/Info.plist' if mac else 'Info.plist')) == expected,
            'Unexpected signed product')
    run('codesign','--verify','--deep','--strict',app)
    run('diff','-qr',root/'ios/LifeEvents/Web',app/('Contents/Resources/Web' if mac else 'Web'))
    return app


def mac_install(root, app, folder, expected):
    installer = root/'ios/tools/deploy-life-mac.py'
    pending = STATE/'dock-pending.json'
    for n in range(2):
        args = [installer,'--install',app]
        if n:
            require(device('mac') == expected, 'Mac changed during Dock check')
            run('diff','-qr',MAC,app)
            guard_revision(run('git','rev-parse','HEAD',cwd=root))
            run(ROOT/'ios/tools/check-life-events-icon.sh',root)
            args.append('--retry')
        log = folder/f'dock-{n}.log'
        print('Dock verification log:', log, flush=True)
        pending.write_text(json.dumps(dict(build=expected[1], log=str(log))))
        with log.open('w') as output:
            result = subprocess.run(args, cwd=root, stdout=output, stderr=subprocess.STDOUT,
                                    pass_fds=(TICKET,))
        print(log.read_text()[-1400:], flush=True)
        if result.returncode == 0:
            pending.unlink()
            return 'passed on identical-build retest' if n else 'passed'
        if device('mac') != expected:
            raise RuntimeError('Mac installation stopped. Inspect '+str(log))
    raise RuntimeError('Dock recording incomplete. Inspect '+str(folder))


def update(name, root, sha, expected, folder, report):
    before = device(name)
    if before == expected:
        return before
    require(before[1] < expected[1], f'Refusing downgrade or build number collision on {name}')
    guard_revision(sha)
    run(ROOT/'ios/tools/check-life-events-icon.sh', root)
    app = build(root, name, expected, folder)
    guard_revision(sha)
    require(validate(root) == expected, 'Build changed the release checkout')
    now = device(name)
    if now == expected:
        return now
    require(now == before, f'Concurrent {name} update, recheck the device')
    if name == 'mac':
        report['dock'] = mac_install(root,app,folder,expected)
    else:
        return install_iphone(app,before,expected,report)
    require(device(name) == expected, name+' installation did not verify')


def phone_queue(state, sha, repository):
    # One record per exact release and paired device. Caller holds release_slot.
    key = hashlib.sha256(json.dumps([repository, sha, BUNDLE, phone()]).encode()).hexdigest()
    return state/('iphone-'+key+'.json')


def finish_phone_check(path, report, folder):
    """Link all waiting reports to one independent readback, never rewrite a receipt."""
    previous = json.loads(path.read_text()) if path.exists() else {}
    if report.get('phone_deferred'):
        waiting = previous.get('waiting', [])
        if folder.name not in waiting:
            waiting.append(folder.name)
        data = dict(commit=report['commit'], waiting=waiting, status='pending',
                    retry_after=(previous['retry_after'] if report.get('cooldown')
                                 else time.time()+60), error=report['errors']['iphone'])
        report['follow_up'] = str(path)
        print('iPhone verification pending. End this task without resubmitting.',
              'Next eligible iPhone check will retry:',path,flush=True)
    elif previous.get('waiting') and 'iphone' in report and 'iphone' not in report['errors']:
        data = dict(previous, status='phone verified', evidence=str(folder/'report.json'),
                    covered=previous['waiting'], waiting=[])
        report['phone_follow_ups'] = data['covered']
    else:
        return
    tmp = path.with_suffix('.tmp')
    tmp.write_text(json.dumps(data,indent=2))
    tmp.replace(path)


def check_cooldown(path, report):
    if path.exists():
        prior = json.loads(path.read_text())
        if prior.get('waiting') and time.time() < prior['retry_after']:
            report['cooldown'] = True
            raise PhoneConnectionError('Shared iPhone check pending: '+str(path))


def release(root, sha, args, folder, report):
    expected = validate(root)
    report.update(commit=sha, version=expected[0], build=expected[1])
    errors = report['errors']
    print('Checking',sha,expected,flush=True)
    for target in args.targets:
        guard_revision(sha)
        try:
            if target == 'web':
                if args.deploy and not args.publish and args.targets == ['web']:
                    # A previous queue owner may already have repaired this revision.
                    try:
                        report['web'] = verify_web(root,sha)
                    except WebDrift as drift:
                        report['web_recovery'] = str(drift)
                    else:
                        report['web_recovery'] = 'Already current, verified without redeploy'
                        continue
                if args.deploy:
                    guard_revision(sha)
                    run('ssh','personal-prod','cd /home/dev1/personal && ./deploy.sh')
                report['web'] = verify_web(root,sha)
            else:
                if target == 'iphone' and getattr(args,'requests',None):
                    args.phone_path = None
                    args.phone_path = phone_queue(folder.parent.parent,sha,args.requests[0]['repository'])
                    if not args.deploy:
                        check_cooldown(args.phone_path, report)
                observed = None
                if args.deploy:
                    observed = update(target,root,sha,expected,folder,report)
                # The immediate physical readback already provides the version.
                # Keep the independent final check after icon and journal checks.
                report[target] = verify_device(target,root,expected,folder,
                    observed if target=='iphone' else None)
                if target == 'mac':
                    pending = STATE/'dock-pending.json'
                    if pending.exists() and json.loads(pending.read_text())['build'] == expected[1]:
                        raise RuntimeError('Unresolved replacement recording: '+pending.read_text())
                    if args.deploy and 'dock' not in report:
                        print(run(root/'ios/tools/deploy-life-mac.py','--preview',cwd=root))
                        report['dock'] = 'already installed, preview passed'
        except Moved:
            raise
        except Exception as exc:
            guard_revision(sha)
            if target == 'iphone' and isinstance(exc, PhoneConnectionError):
                report['phone_deferred'] = True
            errors[target] = str(exc)
            print(target,'incomplete:',exc,flush=True)
    try:
        report['journal'] = journal(60 if args.deploy and not report.get('phone_deferred') else 0)
        require(synced(report['journal']), 'Missing clean confirmation at the server revision')
    except Exception as exc:
        errors['journal'] = str(exc)
    guard_revision(sha)
    run('git','diff','--exit-code','HEAD','origin/main',cwd=root)
    for target in args.targets:
        if target in errors:
            continue
        try:
            if target == 'web':
                report[target] = verify_web(root,sha)
            else:
                require(device(target) == expected, target+' changed during final verification')
        except Exception as exc:
            if target == 'iphone' and isinstance(exc, PhoneConnectionError):
                report['phone_deferred'] = True
            errors[target] = str(exc)
    if 'journal' not in errors:
        try:
            report['journal'] = journal(0)
            require(synced(report['journal']), 'Journal advanced during verification')
        except Exception as exc:
            errors['journal'] = str(exc)
    guard_revision(sha)


def coordinate(args, folder):
    history = []
    receipt = folder/'report.json'
    print('Private release report:',receipt,flush=True)
    published = None
    for attempt in range(1,6):
        stage = folder/str(attempt)
        stage.mkdir()
        report = dict(targets=args.targets, errors={}, status='incomplete')
        if hasattr(args,'requests'):
            report['requests'] = args.requests
        history.append(report)
        try:
            sha = upstream()
            report['base'] = sha
            if args.publish and not published:
                with checkout(sha) as root:
                    published = publish(root,sha,args.publish)
                sha = upstream()
            if published:
                report['published'] = published
                require(run('git','merge-base',published,sha) == published,
                        'Reviewed release missing from GitHub main')
            with checkout(sha) as root:
                release(root,sha,args,stage,report)
            if getattr(args,'phone_path',None):
                finish_phone_check(args.phone_path,report,folder)
            if not report['errors']:
                report['status'] = 'verified'
            return not report['errors']
        except Moved as exc:
            report['errors']['main'] = str(exc)
            print('Rechecking latest main under the same reservation',flush=True)
        except Exception as exc:
            report['errors']['release'] = str(exc)
            return False
        finally:
            receipt.write_text(json.dumps(history,indent=2))
            print(json.dumps(report,indent=2),flush=True)
    print('Main changed in five consecutive passes. Release incomplete.')
    return False


def request_for(args, folder):
    common = run('git','rev-parse','--git-common-dir')
    return dict(protocol=2, task=active_tasks()[0],
                repository=str((ROOT/common).resolve()),
                deploy=args.deploy, targets=args.targets, publish=args.publish,
                folder=folder.name)


def handoff(ticket):
    """Retire only this chat's registered, still-current development lease."""
    thread = os.getenv('CODEX_THREAD_ID')
    if not ticket or not thread:
        return
    owner = hashlib.sha256(thread.encode()).hexdigest()
    try:
        with contextlib.closing(sqlite3.connect(TASK_DB.as_uri()+'?mode=rw',
                                                uri=True,timeout=3)) as db, db:
            db.execute('BEGIN IMMEDIATE')
            now = time.time()
            row = db.execute("""SELECT turn FROM jobs JOIN life_tasks USING(ticket)
                LEFT JOIN turns USING(ticket) WHERE owner=? AND ticket=?
                AND running=1 AND expires>?""",(owner,ticket,now)).fetchone()
            if not row:
                return
            # Keep retry identity across fresh FIFO admissions in the same turn.
            db.execute("""CREATE TABLE IF NOT EXISTS release_handoffs
                (ticket INTEGER PRIMARY KEY, owner TEXT, turn TEXT, expires REAL)""")
            db.execute('DELETE FROM release_handoffs WHERE expires<=?',(now,))
            if row[0]:
                db.execute('INSERT INTO release_handoffs VALUES (?,?,?,?)',
                           (ticket,owner,row[0],now+86400))
            db.execute('DELETE FROM jobs WHERE owner=? AND ticket=?',(owner,ticket))
            db.execute('DELETE FROM life_tasks WHERE ticket=?',(ticket,))
            db.execute('DELETE FROM turns WHERE ticket=?',(ticket,))
    except sqlite3.Error as exc:
        print('Development slot retained, handoff unavailable:',exc,flush=True)
        return
    print('Development slot released for ticket',ticket,
          'under the shared release lock. Poll this process only.',flush=True)


def related_tickets(ticket):
    if not ticket or not TASK_DB.is_file():
        return {ticket}
    try:
        with contextlib.closing(sqlite3.connect(TASK_DB.as_uri()+'?mode=ro',uri=True,
                                                timeout=2)) as db:
            return {ticket} | {r[0] for r in db.execute("""SELECT a.ticket
                FROM release_handoffs a JOIN release_handoffs b USING(owner,turn)
                WHERE b.ticket=? AND a.expires>?""",(ticket,time.time()))}
    except sqlite3.Error:
        return {ticket}


def active_tasks():
    """Return our ticket and other running Life Compass tickets, never chat text."""
    thread = os.getenv('CODEX_THREAD_ID')
    if not thread or not TASK_DB.is_file():
        return None, set()
    owner = hashlib.sha256(thread.encode()).hexdigest()
    try:
        with contextlib.closing(sqlite3.connect(TASK_DB.as_uri()+'?mode=ro', uri=True, timeout=2)) as db:
            rows = dict(db.execute("""SELECT owner,ticket FROM jobs JOIN life_tasks USING(ticket)
                WHERE running=1 AND expires>?""",(time.time(),)))
        return rows.pop(owner,None), set(rows.values())
    except (OSError,sqlite3.Error) as exc:
        print('Task activity unavailable; collecting ready requests only:',exc,flush=True)
        return None, set()


def collection_window():
    peers = len(active_tasks()[1])
    seconds = BATCH_WINDOW if peers else 0
    print('Other active Life Compass tasks:',peers,'collection seconds:',seconds,flush=True)
    if seconds:
        time.sleep(seconds)
    return dict(other_active=peers,seconds=seconds)


def retry_batch(state, request):
    """Use completed receipts for timing only. Never recover input from a receipt."""
    task = request.get('task')
    sha = request['publish']
    if not task and not sha:
        return None
    related = related_tickets(task)
    cutoff = time.time()-3600
    results = []
    for path in state.glob('*/result.json'):
        try:
            stamp = path.stat().st_mtime
        except OSError:
            continue
        if stamp >= cutoff:
            results.append((stamp,path))
    for _,path in sorted(results,reverse=True):
        try:
            result = json.loads(path.read_text())
            previous = result['requests']
            if not previous or any(not q['deploy'] or q['repository']!=request['repository']
                                   for q in previous):
                continue
            if not any((task and q.get('task') in related) or (sha and q['publish']==sha)
                       for q in previous):
                continue
            if result['ok'] is not False or len(previous)<2:
                return None
            targets = previous[0]['targets']
            if targets!=request['targets'] and (sha or not set(request['targets']) <= set(targets)):
                return None
            return path.parent.name, previous
        except (OSError,ValueError,KeyError,TypeError,AttributeError):
            continue
    return None


def collect_deployment(state, path, request):
    retry = retry_batch(state,request)
    if not retry:
        timing = collection_window()
        return collect(state,path,request), timing
    name, previous = retry
    started = time.monotonic()
    expected = {q.get('task') for q in previous} - {None}
    # A catch-up or narrower install has no outstanding source patches to wait for.
    if not request['publish']:
        expected.clear()
    print('Retry of',name,'skipping 120-second collection',flush=True)
    while True:
        group = collect(state,path,request)
        pending = expected - {q['task'] for q in group}
        remaining = RETRY_GRACE - (time.monotonic()-started)
        if not pending or remaining <= 0 or not (pending & active_tasks()[1]):
            break
        time.sleep(min(0.5,remaining))
    return group, dict(retry_of=name,seconds=0,
                       rejoin_seconds=round(time.monotonic()-started,2))


def collect(state, path, request):
    """Snapshot consecutive compatible, live waiters. Never touch their locks."""
    group = [request]
    if not request['deploy']:
        return group
    with (state/'guard').open('a') as guard:
        fcntl.flock(guard,fcntl.LOCK_EX)
        for other in sorted(state.glob('*.ticket')):
            if other <= path:
                continue
            try:
                with other.open() as stream:
                    try:
                        fcntl.flock(stream,fcntl.LOCK_EX | fcntl.LOCK_NB)
                    except BlockingIOError:
                        peer = json.load(stream)
                    else:
                        break  # abandoned ticket, let the FIFO reclaim it
            except (FileNotFoundError, ValueError):
                break
            if not isinstance(peer,dict) or set(peer) != set(request):
                break
            if any(peer[k] != request[k] for k in ('protocol','repository','deploy','targets')):
                break
            name = peer['folder']
            if not isinstance(name,str) or not re.fullmatch(r'[0-9]{8}-[0-9]{6}-[a-z0-9_]+',name):
                break
            folder = state/name
            if not folder.is_dir() or folder.is_symlink() or (folder/'leader').exists():
                break
            group.append(peer)
    return group


def dispatch(args, state):
    folder = Path(tempfile.mkdtemp(prefix=time.strftime('%Y%m%d-%H%M%S-'),dir=state))
    request = request_for(args,folder)
    with release_slot(state,request) as path:
        claim = folder/'leader'
        if claim.exists():
            name = claim.read_text()
            require(re.fullmatch(r'[0-9]{8}-[0-9]{6}-[a-z0-9_]+',name),
                    'Incomplete batch claim. Inspect release records before retrying.')
            leader = state/name
            print('Shared Life Compass report:',leader/'report.json',flush=True)
            # Never replay a claimed commit if the publisher exited mid-push.
            require((leader/'result.json').exists(),
                    'Interrupted batch. Check GitHub and the shared report before retrying.')
            result = json.loads((leader/'result.json').read_text())
            require(request in result['requests'], 'Missing request in batch receipt')
            print((leader/'report.json').read_text(),flush=True)
            return result['ok']
        if args.deploy:
            group,timing = collect_deployment(state,path,request)
            (folder/'collection.json').write_text(json.dumps(timing))
        else:
            group = [request]
        args.requests = group
        if len(group) > 1:
            print('Combining',len(group),'waiting Life Compass requests',flush=True)
            args.publish = list(dict.fromkeys(q['publish'] for q in group if q['publish'])) or None
        (folder/'requests.json').write_text(json.dumps(group,indent=2))
        for peer in group[1:]:
            with (state/peer['folder']/'leader').open('x') as marker:
                marker.write(folder.name)
        ok = coordinate(args,folder)
        tmp = folder/'result.tmp'
        tmp.write_text(json.dumps(dict(ok=ok,requests=group)))
        tmp.replace(folder/'result.json')
        return ok


def publish_tools(commit):
    """GitHub-only maintenance, never a deployment or a batch participant."""
    require(re.fullmatch('[0-9a-f]{40}',commit), 'Expected a reviewed full SHA')
    with release_slot(STATE):
        base = upstream()
        require(run('git','rev-list','--parents','-1',commit).split()==[commit,base],
                'Review tooling against current main')
        paths = set(run('git','diff','--no-renames','--name-only',base,commit).splitlines())
        require(paths and (paths <= TOOL_FILES or paths == MAC_RECORDING_FILES),
                'Only release tooling is allowed in separate coordinator or Mac recorder commits')
        with checkout(base) as root:
            require(publish(root,base,commit)==commit,'Unexpected publication')
        require(upstream()==commit,'Recheck GitHub main')
    return 0


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument('--publish-tools',metavar='SHA',help='Publish only reviewed coordinator tools to GitHub')
    mode.add_argument('--check',action='store_true',help='Read-only status (default)')
    mode.add_argument('--deploy',action='store_true',help='Update the authorized targets')
    parser.add_argument('--publish',metavar='SHA',help='Publish one reviewed commit under the release lock')
    parser.add_argument('--targets',nargs='+',choices=TARGETS,default=list(TARGETS))
    args = parser.parse_args()
    if args.publish and not args.deploy:
        parser.error('--publish requires --deploy')
    args.targets = [n for n in TARGETS if n in args.targets]
    require(not os.getenv('CODEX_QUEUE_JOB'), 'Run outside the build and visual queue')
    os.umask(0o077)
    require(not os.getenv('LIFE_RELEASE_ACTIVE'), 'Nested release would deadlock')
    os.environ['LIFE_RELEASE_ACTIVE'] = '1'
    if args.publish and not re.fullmatch('[0-9a-f]{40}',args.publish):
        parser.error('Pass the full reviewed commit SHA')
    STATE.mkdir(mode=0o700,parents=True,exist_ok=True)
    require(not STATE.is_symlink() and STATE.stat().st_uid == os.getuid()
            and not STATE.stat().st_mode & 0o077, 'Expected a private release directory')
    if args.publish_tools:
        require(args.targets == list(TARGETS),'Tool publication takes no deployment targets')
        return publish_tools(args.publish_tools)
    return 0 if dispatch(args,STATE) else 1


if __name__ == '__main__':
    sys.exit(main())
