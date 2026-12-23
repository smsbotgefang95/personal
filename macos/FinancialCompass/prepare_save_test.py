"""Stage the built web assets, real review logic and a synthetic-only ledger."""
import os
import json
import shutil
import sys
import tempfile
from pathlib import Path

os.umask(0o077)
src = Path(__file__).resolve().parent
app = Path(sys.argv[1]).resolve()
here = app.parent
if not __debug__ or here.stat().st_mode & 0o077 or app.suffix != ".app":
    raise SystemExit("Pass a test app in a private build directory and enable assertions.")
resources = app / "Contents/Resources"
source = resources / "financial_compass"
target = Path(tempfile.mkdtemp(prefix="mock-only-", dir=here))
shutil.copytree(resources / "Web", target / "Web")
package = target / "financial_compass"
package.mkdir()
for name in ("viewer.py", "__init__.py", "reviews.py"):
    shutil.copyfile(source / name, package / name)

storage = (source / "storage.py").read_text()
root = 'ROOT = Path.home() / "Library/Application Support/Financial Compass/QuickBooks Sandbox"'
assert storage.count(root) == 1
storage = storage.replace(root, "ROOT = Path(__file__).resolve().parent / 'test-ledgers' / 'Sandbox'")
storage = storage[:storage.index("class KeychainVault:")] + '''
class KeychainVault:
    """Only synthetic bytes. No subprocess, key storage or real ledger."""
    def __init__(self, executable):
        assert executable.resolve().is_relative_to(ROOT.parent)

    def __call__(self, operation, data=b""):
        prefix = b"Q" * 28
        if operation == "seal":
            return prefix + data
        if operation == "open":
            assert data.startswith(prefix)
            return data[len(prefix):]
        if operation == "initialize":
            return b""
        raise AssertionError("unexpected operation")

''' + storage[storage.index("class EncryptedStore:"):]
storage += '''
import time
from datetime import datetime, timezone
class PlaidStore:
    def load(self):
        account = {"account_id":"mock-account","name":"Checking","mask":"4000","type":"depository",
                   "balances":{"current":10.00, "iso_currency_code":"USD"}}
        row = {"account_id":"mock-account","transaction_id":"mock-entry","name":"Fixture Books",
               "date":"2026-03-01","amount":13.00,"iso_currency_code":"USD","pending": False,
               "personal_finance_category":{"primary":"GENERAL_MERCHANDISE"}}
        status = {"last_successful_update":datetime.now(timezone.utc).isoformat()}
        data = {"accounts":[account],"transactions":{"mock-entry":row},"status":{"transactions":status}}
        return {"sources":{"ins_128026":data},"attempts":{}}

class WalletStore:
    def load(self):
        return {"balances":{"Apple Cash":0,"Apple Card":0},"source_ns":time.time_ns(),"rows":{}}
'''
assert 'Path.home(' not in storage and 'subprocess.run(' not in storage
(package / "storage.py").write_text(storage)
sys.path.insert(0, str(target))
from financial_compass import reviews, storage as sandbox
assert Path(reviews.__file__).resolve().parent == package
assert sandbox.PLAID_ROOT.resolve().is_relative_to(package)
sandbox.private_directory(sandbox.PLAID_ROOT)
reviews.seed_catalog({"categories":[{"id":"2001","group":"Personal","name":"Books","disabled":False},
                                    {"id":"2002","group":"Personal","name":"Personal care","disabled":False}],
                      "tags":[{"id":"1001","name":"Fictional travel"}]})

swift = (src / "main.swift").read_text()
assert "saveReview" in swift
assert swift.count("Bundle.main.resourceURL!") >= 2
assert swift.count("window?.makeKeyAndOrderFront(nil)") == 1
assert swift.count("NSApp.activate()") == 1
swift = (swift.replace("Bundle.main.resourceURL!", f'URL(fileURLWithPath: {json.dumps(str(target), ensure_ascii=False)}, isDirectory: true)')
         .replace("app.setActivationPolicy(.regular)", "app.setActivationPolicy(.prohibited)")
         .replace("window?.makeKeyAndOrderFront(nil)", "smokeStart()")
         .replace("NSApp.activate()", ""))
with (here / "bridge.swift").open("x") as output:
    output.write(swift + "\n" + (src / "test_save.swift").read_text())
print("Synthetic smoke resources are staged")
