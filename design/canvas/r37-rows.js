// Round 37 (from round 36): the rows of the canvas, written from a short list. Ten rows now (Settings is new).
// A state is [preset, title], or [preset, title, 'under:<preset>'] for another version that stands under a board,
// or ['=File', title, press] for a board that is its own file, or ['Screen:preset', title] for a state of another screen that
// stands in this row (the page of all groups and its states stand in the row of a group). Writes t3-src/_rows.json.
// In _rows.json a state is [file, preset, title, press, under, screen].
const fs = require('fs');
const path = require('path');
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const odd = { 'T3Home:pick': 'PopT3HomeModel', 'T3Group:newtask': 'PopT3GroupNewTask' };
const spec = [
  ['Main', 'The standard', false, 'T3Check', 1440, 1095, [
    ['=T3From', 'What came from where: Hermes, OpenBot, Linear, the animation skills, the interface rules', false],
    ['=T3Motion', 'Every movement, running by itself: faces, steps, messages, pop-ups, numbers, a shake, a call', false],
    ['=T3Looks', 'The six appearances: the same window in Ink, Graphite, Midnight, Moss, Paper and Sand', false]]],
  ['T3Home', 'Home: a greeting, one box, what waits for you, your schedules', true, 'T3CheckHome', 1440, 1097, [
    ['pick', 'The model: favourites, then every model under its subscription'],
    ['folded', 'The left side folded: it opens while the pointer is over it, and folds when the pointer leaves'],
    ['sched', 'Add a schedule: one button each for the agent, the day and the time'],
    ['edit', 'A press on a schedule: a pop-up with that one schedule'],
    ['times', 'The time: one, or several'],
    ['subs', 'Two subscriptions of the same kind: your own name tells them apart'],
    ['quiet', 'Nothing waits for you'],
    ['narrow', 'The left side made narrower by dragging its edge'],
    ['subsmore', 'More subscriptions than fit: two rows, then "View 4 more subscriptions"'],
    ['subsall', 'The subscriptions opened: all of them, and "Show fewer"'],
    ['lists', 'Left side: the terminals and groups that are not pinned, opened; the small arrow folds them again'],
    ['rowmenu', 'Left side: three points on a terminal: Unpin, Info, Delete'],
    ['info', 'Info of a conversation: its name as a field, what it is, Delete at its foot'],
    ['del', 'Delete a conversation asks first'],
    ['gmenu', 'Left side: three points on a group: Unpin, Info, Leave, Delete'],
    ['gdel', 'Delete a group: its name must be typed'],
    ['pmenu', 'Left side: three points on a person: Profile, Call, Add to a group, Remove'],
    ['pdel', 'Removing a person from your list asks first'],
    ['me', 'A press on your name: picture, name, your tag, how others see you'],
    ['incall', 'In a call while you move through Branchy: it stands in Tim’s line, with mute and hang up']]],
  ['T3Terms', 'Terminal: every agent of yours; the face and a word say what it does', true, 'T3CheckTerm', 2160, 922, [
    ['new', 'New conversation: the list of models'],
    ['menu', 'Three points on a line: Unpin, Info, Delete'],
    ['info', 'Info, opened from the list'],
    ['del', 'Delete, opened from the list']]],
  'TERM',
  'GROUP',
  'WORK',
  'PERSON',
  'MARKET',
  'BOARD',
  ['T3Settings', 'Settings: General', true, 'T3CheckSettings', 1440, 520, [
    ['folds', 'The left side set to fold by itself'],
    ['appearance', 'Appearance: six of them, the chosen one shown bigger'],
    ['paper', 'Appearance: Paper, the light one, chosen'],
    ['agents', 'Agents: one key opens a new conversation with this model and mode; how they work'],
    ['agentskey', 'Agents: changing the key: it waits for the new keys'],
    ['agentsmodel', 'Agents: the model a new conversation starts with'],
    ['keys', 'Keys: every key of the program, each can be changed'],
    ['notifications', 'Notifications: a notice and a sound for each kind'],
    ['calls', 'Calls: microphone, headset, camera, noise reduction'],
    ['callsmic', 'Calls: choosing the microphone'],
    ['account', 'Account: you, sign-in, where you are signed in, who may write to you'],
    ['twostep', 'Two-step sign-in: scan the code with an authenticator app, type its six digits'],
    ['twostepon', 'Account with two-step sign-in switched on'],
    ['about', 'About: where Branchy runs, the version, the log of actions']]]
];
const late = fs.existsSync(path.join(__dirname, 'r36-rows-late.json')) ? JSON.parse(fs.readFileSync(path.join(__dirname, 'r36-rows-late.json'), 'utf8')) : {};
const rows = spec.map((r) => (typeof r === 'string' ? late[r] : r)).filter(Boolean).map((r) => ({
  screen: r[0], title: r[1], press: r[2], check: r[3], checkW: r[4], checkH: r[5],
  states: r[6].map((s) => {
    if (s[0].charAt(0) === '=') return [s[0].slice(1), '', s[1], !!s[2], '', ''];
    const other = s[0].includes(':') ? s[0].split(':')[0] : '';
    const screen = other || r[0];
    const preset = other ? s[0].split(':')[1] : s[0];
    const file = odd[screen + ':' + preset] || 'PopT3' + screen.slice(2) + cap(preset);
    return [file, preset, s[1], true, s[2] ? s[2].replace('under:', '') : '', other];
  })
}));
const hs = fs.existsSync(path.join(__dirname, 'r37-heights.json')) ? JSON.parse(fs.readFileSync(path.join(__dirname, 'r37-heights.json'), 'utf8')) : {};
rows.forEach((x) => { if (hs[x.check]) x.checkH = hs[x.check]; });
const seen = {};
rows.forEach((r) => r.states.forEach((s) => { if (seen[s[0]]) throw new Error('two boards named ' + s[0]); seen[s[0]] = 1; }));
fs.writeFileSync(path.join(__dirname, 't3-src', '_rows.json'), JSON.stringify(rows, null, 1));
console.log(rows.map((r, i) => (i + 1) + ' ' + r.screen + ' ' + (r.states.length + 1)).join(', '), '| boards with checklists and pieces:', rows.reduce((n, r) => n + 1 + r.states.length + (r.check ? 1 : 0), 0) + 5);
