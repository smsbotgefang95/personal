"""Install the local history job from an exact, published release directory."""
import os
from pathlib import Path
import plistlib
import re
import shutil
import subprocess
import sys

LABEL = 'com.homehomehooray.financial-compass.amazon-history'
FILES = ('__init__ amazon storage reviews viewer monarch_history monarch_local monarch_mcp '
         'monarch_reference plaid_worker plaid_compare plaid_source history_worker').split()


def install(revision):
    if not re.fullmatch('[a-f0-9]{40}',revision):
        raise ValueError('Use a full Git revision')
    os.umask(0o077)
    src = Path(__file__).resolve().parent
    launch = Path.home()/'Library/LaunchAgents'/(LABEL+'.plist')
    base = Path.home()/'Library/Application Support/Financial Compass/AmazonHistoryWorker'
    package = base/revision/'financial_compass'
    if launch.exists() or launch.is_symlink():
        raise FileExistsError('Existing job requires explicit replacement')
    package.mkdir(parents=True,exist_ok=True)
    for module in FILES:
        path = src/(module+'.py')
        dest = package/path.name
        if not dest.exists():
            shutil.copyfile(path,dest)
        if dest.is_symlink() or dest.read_bytes()!=path.read_bytes():
            raise ValueError('Unexpected module')
    config = dict(Label=LABEL,RunAtLoad=True,ProcessType='Background',
                  ProgramArguments=['/opt/homebrew/bin/python3','-IB',str(package/'history_worker.py'),'scheduled'],
                  StartCalendarInterval=[dict(Minute=m) for m in (5,20,35,50)],
                  StandardOutPath=str(base/'runs.log'),StandardErrorPath='/dev/null')
    with launch.open('xb') as file:
        plistlib.dump(config,file)
    subprocess.run(['/bin/launchctl','bootstrap',f'gui/{os.getuid()}',str(launch)],check=True)


if __name__=='__main__':
    install(sys.argv[1])
