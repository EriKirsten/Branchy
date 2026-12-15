"""A report of a hub's database, for the hub's owner: who has an account, the groups, who is what in
them, the tasks, how much was written. It copies hub.db into a folder of its own, reads the copy,
removes it and writes one HTML page to its output. It changes nothing, and it leaves out everything
that signs somebody in (passwords, two-step secrets, sign-ins' and invitations' hashes) and the phone
numbers, which the hub gives to nobody but their owner.

    python3 -I hub-report.py <the hub's folder>  >  report.html

scripts\\hub-report.ps1 runs this inside WSL, keeps the page and opens it."""
import html
import glob
import json
import os
import shutil
import sqlite3
import sys
import tempfile
import time


def when(ms):
    if not ms:
        return ''
    return time.strftime('%Y-%m-%d %H:%M', time.localtime(ms / 1000))


def cell(value):
    return '<td>' + html.escape(str(value)) + '</td>'


def table(head, rows):
    if not rows:
        return '<p>None.</p>'
    out = ['<table><tr>' + ''.join('<th>' + html.escape(h) + '</th>' for h in head) + '</tr>']
    out += ['<tr>' + ''.join(cell(v) for v in row) + '</tr>' for row in rows]
    return ''.join(out) + '</table>'


def main(folder):
    # A copy, so that the hub may run meanwhile and nothing of it is touched.
    copy = tempfile.mkdtemp(prefix='branchy-hub-report-')
    try:
        for file in glob.glob(os.path.join(folder, 'hub.db*')):
            shutil.copy(file, copy)
        return report(sqlite3.connect(os.path.join(copy, 'hub.db')))
    finally:
        shutil.rmtree(copy, ignore_errors=True)


def report(db):
    docs = {}
    for kind, body in db.execute('select kind, body from docs'):
        docs.setdefault(kind, []).append(json.loads(body))
    accounts = {a['id']: a for a in docs.get('account', [])}
    chats = docs.get('chat', [])
    groups = [c for c in chats if c.get('kind') == 'group']
    tasks = docs.get('task', [])
    sessions = docs.get('session', [])
    hub = (docs.get('hub') or [{}])[0]
    now = int(time.time() * 1000)
    day = 24 * 60 * 60 * 1000

    def who(account):
        a = accounts.get(account)
        return '%s#%04d' % (a.get('name', ''), a.get('number', 0)) if a else 'an account that is gone'

    seen = {}
    devices = {}
    for s in sessions:
        seen[s['account']] = max(seen.get(s['account'], 0), s.get('lastAt', 0))
        devices[s['account']] = devices.get(s['account'], 0) + 1

    def within(days):
        return sum(1 for at in seen.values() if now - at <= days * day)

    def said(days=None):
        if days is None:
            return db.execute('select count(*) from messages where note = 0').fetchone()[0]
        return db.execute('select count(*) from messages where note = 0 and at >= ?', (now - days * day,)).fetchone()[0]

    in_groups = {}
    for g in groups:
        for member in g.get('members', []):
            in_groups.setdefault(member, []).append('%s (%s)' % (g.get('name', ''), g.get('roles', {}).get(member, 'Contributor')))

    people = [
        (who(a['id']), a.get('email', ''), a['id'], when(a.get('madeAt')), when(seen.get(a['id'])) or 'signed in nowhere',
         devices.get(a['id'], 0), 'yes' if a.get('totp') else 'no', 'owner of the hub' if hub.get('owner') == a['id'] else '',
         ', '.join(in_groups.get(a['id'], [])) or 'none')
        for a in sorted(accounts.values(), key=lambda a: a.get('madeAt', 0))
    ]

    parts = []
    for g in sorted(groups, key=lambda g: g.get('name', '').lower()):
        roles = g.get('roles', {})
        members = [(who(m), roles.get(m, 'Contributor'), accounts.get(m, {}).get('email', ''), m) for m in g.get('members', [])]
        of_group = [t for t in tasks if t.get('group') == g['id']]
        states = {}
        for t in of_group:
            states[t.get('state', '')] = states.get(t.get('state', ''), 0) + 1
        count = db.execute('select count(*) from messages where chat = ? and note = 0', (g['id'],)).fetchone()[0]
        parts.append('<h3>' + html.escape(g.get('name', '')) + '</h3><p>Id ' + html.escape(g['id']) + '. '
                     + str(len(members)) + ' members, ' + str(len(g.get('invited', {}))) + ' asked in and not yet there, '
                     + str(len(g.get('past', []))) + ' who left. ' + str(count) + ' messages in its chat. Tasks: '
                     + (html.escape(', '.join('%d %s' % (n, s) for s, n in sorted(states.items()))) or 'none') + '.</p>'
                     + table(['Member', 'Role', 'E-mail', 'Id'], members))

    by_state = {}
    for t in tasks:
        by_state[t.get('state', '')] = by_state.get(t.get('state', ''), 0) + 1
    agents = sum(len(t.get('agents', [])) for t in tasks)

    numbers = [
        ('Accounts', len(accounts)),
        ('Signed in on some device', len(seen)),
        ('Used Branchy in the last 7 days', within(7)),
        ('Used Branchy in the last 30 days', within(30)),
        ('Groups', len(groups)),
        ('Conversations between two people', sum(1 for c in chats if c.get('kind') == 'direct')),
        ('Tasks', len(tasks)),
        ('Agents on tasks', agents),
        ('Messages written', said()),
        ('Messages in the last 7 days', said(7)),
        ('Messages in the last 30 days', said(30)),
        ('Files sent', len(docs.get('file', []))),
        ('Invitations to the hub that wait', sum(1 for i in docs.get('invitation', []) if i.get('until', 0) > now)),
    ]

    page = ['<!doctype html><html lang="en"><meta charset="utf-8"><title>Branchy hub report</title>',
            '<style>:root{color-scheme:light dark}body{font:15px/1.45 system-ui,sans-serif;max-width:1100px;margin:32px auto;padding:0 24px}',
            'table{border-collapse:collapse;width:100%;margin:8px 0 24px}th,td{text-align:left;padding:6px 12px 6px 0;border-bottom:1px solid;border-color:color-mix(in srgb,currentColor 20%,transparent);vertical-align:top}',
            'th{font-weight:600}h1{font-size:24px}h2{font-size:18px;margin-top:36px}h3{font-size:15px;margin:24px 0 4px}</style>',
            '<h1>Branchy hub report</h1><p>Read from a copy of this hub&#39;s database on ' + html.escape(when(now))
            + '. Nothing was changed. &quot;Used Branchy&quot; means: a sign-in of that account was used in that time.</p>',
            '<h2>In numbers</h2>' + table(['What', 'How many'], numbers),
            '<h2>Tasks by where they stand</h2>' + table(['State', 'Tasks'], sorted(by_state.items())),
            '<h2>People</h2>' + table(['Name', 'E-mail', 'Id', 'Account made', 'Last used', 'Devices signed in', 'Two-step sign-in', 'Hub', 'Groups (role)'], people),
            '<h2>Groups</h2>' + (''.join(parts) or '<p>None.</p>'),
            '<h2>What is not in here</h2><p>Subscriptions: the hub is not told which subscriptions a person has (Claude, ChatGPT and so on). '
            'They are kept by each person&#39;s own Branchy and never sent. Collecting them is not built. '
            'Also not here: what agents said or did (the hub keeps none of it), and what people wrote to each other (only how much).</p></html>']
    print('accounts %d, groups %d, tasks %d' % (len(accounts), len(groups), len(tasks)), file=sys.stderr)
    return '\n'.join(page)


if __name__ == '__main__':
    # Plain ASCII, every other sign as its number: whatever reads the output need not guess an encoding.
    sys.stdout.write(main(sys.argv[1]).encode('ascii', 'xmlcharrefreplace').decode('ascii'))
