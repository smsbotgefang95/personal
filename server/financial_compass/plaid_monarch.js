// Read-only Codex connector adapter. Run as an async function in functions.exec.
// Only a masked scope leaves the worker. No credentials or reference rows in shell arguments.
(async function compareMonarch(tools) {
    async function read(fn, args) {
        const res = await fn({ intent: "organizing_finances", ...args });
        if (res.isError) throw Error("Monarch read failed");
        try {
            return JSON.parse(res.structuredContent?.result ?? res.content[0].text);
        } catch {
            throw Error("Unexpected Monarch response");
        }
    }
    const terminal = await tools.exec_command({
        cmd: '/opt/homebrew/bin/python3 -I -B "$HOME/Library/Application Support/Financial Compass/Plaid/financial_compass/plaid_worker.py" compare',
        tty: true, yield_time_ms: 1200, sandbox_permissions: "require_escalated",
        justification: "May I read the private Plaid comparison scope and record today's reconciled Monarch counts and differences in the encrypted ledger?"
    });
    if (!terminal.session_id) throw Error("Check the installed worker, window and most recent import");
    const session_id = terminal.session_id;
    let submitted = false;
    try {
        let prompt = terminal.output;
        if (!prompt.trim()) {
            prompt += (await tools.write_stdin({session_id, chars: "", yield_time_ms: 1500})).output;
        }
        const {targets, aliases, start, end} = JSON.parse(prompt);
        const result = await read(tools.mcp__codex_apps__monarch_getaccounts, {});
        const accounts = [], names = [], ids = new Set();
        for (const a of result.accounts) {
            const mask = a.name.match(/([a-zA-Z0-9]{4})\)?\s*$/)?.[1];
            const bank = aliases[a.institution] || a.institution;
            if (a.is_manual || !mask || !targets.some(([b,m]) => b === bank && m === mask)) continue;
            if (!a.id || ids.has(a.id)) throw Error("Ambiguous Monarch account");
            ids.add(a.id);
            names.push(a.name);
            const {id, type, institution, balance, last_synced_at, closed_at_provider,
                   needs_reconnect, sync_disabled} = a;
            accounts.push({id, type, institution, mask, balance, last_synced_at,
                           closed_at_provider, needs_reconnect, sync_disabled});
        }
        if (!accounts.length) throw Error("No Monarch counterparts");
        let total, offset = 0;
        const transactions = [], seen = new Set();
        for (let page = 0; page < 250; ++page) {
            const reply = await read(tools.mcp__codex_apps__monarch_gettransactions, {
                filters: JSON.stringify({ transaction_type: "All", accounts: names }),
                start_date: start, end_date: end, include_details: true,
                sort_by: "date", limit: 100, offset
            });
            if (page === 0) total = reply.transaction_count;
            if (!Number.isInteger(total) || total !== reply.transaction_count)
                throw Error("Monarch total changed during pagination");
            for (const t of reply.transactions) {
                if (!t.id || seen.has(t.id) || !ids.has(t.account_id))
                    throw Error("Duplicate or out-of-scope transaction");
                seen.add(t.id);
                const {id, account_id, date, amount, pending, merchant, cleansed_description, is_split} = t;
                transactions.push({id, account_id, date, amount, pending, merchant, cleansed_description,
                                   is_split, parts: (t.splits || []).map(s => s.amount)});
            }
            if (reply.next_offset == null) {
                if (reply.truncated) throw Error("Monarch response truncated");
                break;
            }
            if (reply.next_offset <= offset || reply.next_offset !== transactions.length)
                throw Error("Incomplete Monarch pagination");
            offset = reply.next_offset;
        }
        // Offsets advance by parents. Monarch's total can count each split child
        // in place of its parent. The worker separately validates every split sum.
        const expanded = transactions.reduce((n, t) => n + (t.parts.length || 1), 0);
        if (total !== expanded && total !== transactions.length) throw Error("Incomplete Monarch results");
        const chars = JSON.stringify({start, end, accounts, transactions, total: transactions.length}) + "\n";
        if (chars.length > 1000000) throw Error("Monarch response too large");
        const out = await tools.write_stdin({session_id, chars, yield_time_ms: 3000, max_output_tokens: 5000});
        submitted = true;
        if (out.exit_code !== 0) throw Error("Check the import, split integrity and comparison window");
        try { return JSON.parse(out.output); } catch { throw Error("Check the private comparison report"); }
    } finally {
        if (!submitted) {
            await tools.write_stdin({session_id, chars: "{}\n", yield_time_ms: 500}).catch(() => {});
        }
    }
})
