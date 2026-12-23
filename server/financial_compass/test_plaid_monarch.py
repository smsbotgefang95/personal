"""Exercise the connector bridge against local simulated pages and terminal IO."""
from pathlib import Path
import shutil
import subprocess
import unittest


class AdapterTest(unittest.TestCase):
    @unittest.skipUnless(shutil.which("node"), "requires Node to simulate the connector")
    def test_account_scope_parent_count_and_incomplete_responses(self):
        adapter = Path(__file__).with_name("plaid_monarch.js").read_text()
        script = "const run = " + adapter + ";\n" + r"""
const assert = require('node:assert/strict');
const scope = {start:'2026-01-01', end:'2026-02-06',
               targets:[['Citi','1234']], aliases:{'Costco Credit Card':'Citi'}};
const accounts = [
    {id:'id',name:'Example (...1234)',type:'Other',institution:'Costco Credit Card'},
    {id:'other', name:'Unrelated 1234',type:'Credit Card',institution:'Other Bank'},
    {id:'different', name:'Example 3456',type:'Other',institution:'Costco Credit Card'},
];
const row = {id:'one',account_id:'id',date:'2026-02-01',amount:-3, pending:false,
             is_split:true,splits:[{amount:-2},{amount:-1}],notes:'private note'};
const second = {...row, id:'two', is_split:false, splits:[]};
function build(options={}) {
    let buffer = '';
    return {
        exec_command:async () => ({session_id:1,output:JSON.stringify(scope)}),
        mcp__codex_apps__monarch_getaccounts:async () => ({structuredContent:{result:JSON.stringify({accounts})}}),
        mcp__codex_apps__monarch_gettransactions:async ({filters, offset}) => {
            assert.deepEqual(JSON.parse(filters), {transaction_type:'All',accounts:['Example (...1234)']});
            return {content:[{text:JSON.stringify({transaction_count:options.count ?? 3,
                transactions:[offset ? options.second ?? second : row], next_offset:offset ? null : 1,
                truncated:offset === 0 || options.truncated})}]};
        },
        write_stdin:async ({chars}) => {
            if (chars.trim() === '{}') return {};
            assert.equal(chars.includes('private note'),false);
            assert.ok(chars.length<=3700);
            buffer += chars;
            if (!chars.endsWith('\n')) return {session_id:1,output:''};
            const {accounts,transactions,total}=JSON.parse(buffer);
            assert.equal(accounts.length,1);
            assert.equal(accounts[0].mask,'1234');
            assert.equal(total,2);
            assert.deepEqual(transactions[0].parts,[-2,-1]);
            return {exit_code:0,output:'{"complete":true}'};
        }
    };
}
(async()=>{
    assert.equal((await run(build())).complete,true);
    row.cleansed_description = 'A'.repeat(2200);
    assert.equal((await run(build({second:{...second, merchant:'B'.repeat(1900)}}))).complete,true);
    await assert.rejects(run(build({count:7})), /Incomplete/);
    await assert.rejects(run(build({truncated:true})), /truncated/);
    await assert.rejects(run(build({second:row})), /Duplicate/);
    await assert.rejects(run(build({second:{...second,account_id:'other'}})), /out-of-scope/);
})().catch(error => {console.error(error);process.exitCode=1;});
"""
        result = subprocess.run(["node", "-e", script], capture_output=True, text=True, timeout=15)
        self.assertEqual(result.returncode, 0, result.stderr)
