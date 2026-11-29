/* Persistence + mutations. Working data lives in IndexedDB (survives reloads); the original
 * workbook stays untouched in /data and can be restored at any time. */
(function () {
  'use strict';
  const E = window.GCEngine;
  const DB_NAME = 'campusfest-growth-center', STORE = 'kv', KEY = 'working-db-v1';

  function idb() {
    return new Promise((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = () => req.result.createObjectStore(STORE);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }
  async function idbGet(k) { const d = await idb(); return new Promise((res, rej) => { const t = d.transaction(STORE, 'readonly').objectStore(STORE).get(k); t.onsuccess = () => res(t.result); t.onerror = () => rej(t.error); }); }
  async function idbPut(k, v) { const d = await idb(); return new Promise((res, rej) => { const t = d.transaction(STORE, 'readwrite').objectStore(STORE).put(v, k); t.onsuccess = () => res(); t.onerror = () => rej(t.error); }); }

  const DEFAULT_SETTINGS = { asOf: null, thresholds: Object.assign({}, E.DEFAULT_THRESHOLDS), show_up_assumption: 0.69, walk_in_assumption: 0.065, elasticity: 0.25 };

  const Store = {
    db: null, listeners: [], saving: null, lastSaved: null, persistent: true,
    on(fn) { this.listeners.push(fn); },
    emit(reason) { this.listeners.forEach((fn) => { try { fn(reason); } catch (e) { console.error(e); } }); },
    get settings() { return this.db.settings; },
    get C() { return E.clean(this.db); },
    asOf() { return this.db.settings.asOf || this.C.defaultAsOf; },

    async init() {
      let saved = null;
      try { saved = await idbGet(KEY); } catch (e) { console.warn('IndexedDB unavailable — changes will not persist', e); this.persistent = false; }
      if (saved && saved.campaigns) { this.db = saved; }
      else { this.db = await this.loadSeed(); }
      this.db.settings = Object.assign({}, DEFAULT_SETTINGS, this.db.settings || {});
      this.db.settings.thresholds = Object.assign({}, E.DEFAULT_THRESHOLDS, this.db.settings.thresholds || {});
      if (!this.db.bet_readings) this.db.bet_readings = sampleReadings();
      this.db.__rev = (this.db.__rev || 0) + 1;
      if (!saved) await this.save();
    },
    async loadSeed() {
      const r = await fetch('data/seed.json', { cache: 'no-cache' });
      if (!r.ok) throw new Error('Could not load data/seed.json');
      const db = await r.json();
      db.tasks = sampleTasks(); db.bet_readings = sampleReadings();
      db.log = [{ ts: nowIso(), actor: 'system', action: 'load', detail: 'Loaded the original CampusFest 2025 attendee data. 26 duplicate import rows are counted once. Added 6 sample tasks and 3 sample bet readings, all tagged "sample".' }];
      return db;
    },
    async save() {
      if (!this.persistent) return;
      clearTimeout(this.saving);
      return new Promise((resolve) => { this.saving = setTimeout(async () => { try { await idbPut(KEY, this.db); this.lastSaved = new Date(); this.emit('saved'); } catch (e) { console.error('save failed', e); } resolve(); }, 150); });
    },
    /** Apply a change, bump revision so analytics recompute, log it, persist. */
    mutate(fn, logEntry) {
      const result = fn(this.db);
      this.db.__rev = (this.db.__rev || 0) + 1;
      if (logEntry) this.db.log.unshift(Object.assign({ ts: nowIso(), actor: 'user' }, logEntry));
      if (this.db.log.length > 500) this.db.log.length = 500;
      this.save(); this.emit('data');
      return result;
    },
    setSetting(k, v) { this.db.settings[k] = v; this.db.__rev++; this.save(); this.emit('settings'); },

    // ---- tasks ----
    addTask(t, actor = 'user') {
      const task = Object.assign({ task_id: 'TK' + Date.now().toString(36).toUpperCase() + Math.floor(Math.random() * 90 + 10), status: 'todo', priority: 'P2', source: actor === 'copilot' ? 'copilot' : 'manual', created_at: nowIso(), updated_at: nowIso() }, t);
      if (task.campaign_id) { const s = E.resolveCampaigns(this.C, task.campaign_id); task.campaign_id = [...s][0]; }
      this.mutate((db) => db.tasks.unshift(task), { actor, action: 'task.create', detail: `${task.task_id} "${task.title}" → ${task.owner_name || 'unassigned'}, due ${task.due_date || '—'}` });
      return task;
    },
    updateTask(id, patch, actor = 'user') {
      let before = null;
      this.mutate((db) => { const t = db.tasks.find((x) => x.task_id === id); if (!t) throw new Error('Task not found: ' + id); before = Object.assign({}, t); Object.assign(t, patch, { updated_at: nowIso() }); },
        { actor, action: 'task.update', detail: `${id}: ${Object.entries(patch).map(([k, v]) => `${k} ${before ? before[k] : '?'} → ${v}`).join(', ')}` });
    },
    deleteTask(id) { this.mutate((db) => { db.tasks = db.tasks.filter((t) => t.task_id !== id); }, { action: 'task.delete', detail: id }); },

    // ---- bet gate readings (Pune plan) ----
    setBetReading(id, value, note, actor = 'user') {
      const v = value === '' || value === null || value === undefined ? null : Number(value);
      if (v !== null && !isFinite(v)) throw new Error('A reading must be a number');
      let before = null; const P = window.GCPlan; const g = P && P.GATES.find((x) => x.id === id);
      const call = g ? P.gateCall(g, v).call : '';
      this.mutate((db) => { db.bet_readings = db.bet_readings || {}; before = db.bet_readings[id] ? db.bet_readings[id].value : null; if (v === null) delete db.bet_readings[id]; else db.bet_readings[id] = { value: v, date: nowIso().slice(0, 10), note: note || null, sample: false }; },
        { actor, action: 'bet.reading', detail: `${id}${g ? ' ' + g.bet : ''}: ${before ?? '—'} → ${v ?? '—'}${call ? ' (' + call.toLowerCase() + ')' : ''}` });
    },

    // ---- campaigns ----
    updateCampaign(id, patch, actor = 'user') {
      let before = null;
      if ('planned_budget_inr' in patch) patch.planned_budget_inr = patch.planned_budget_inr === '' || patch.planned_budget_inr === null ? null : Number(patch.planned_budget_inr);
      if ('status' in patch) patch.status_changed_at = (this.asOf() + ' 23:59:59');
      if ('owner_id' in patch && patch.owner_id) patch.owner_name = this.C.owners[patch.owner_id] || patch.owner_name;
      this.mutate((db) => { const c = db.campaigns.find((x) => x.campaign_id === id); if (!c) throw new Error('Campaign not found: ' + id); before = Object.assign({}, c); Object.assign(c, patch); },
        { actor, action: 'campaign.update', detail: `${id}: ${Object.entries(patch).filter(([k]) => k !== 'status_changed_at').map(([k, v]) => `${k} ${before ? before[k] : '?'} → ${v}`).join(', ')}` });
    },
    addCampaign(c) {
      const ids = this.db.campaigns.map((x) => parseInt(String(x.campaign_id).replace(/\D/g, ''), 10) || 0);
      const id = 'C' + String(Math.max(0, ...ids) + 1).padStart(2, '0');
      const camp = Object.assign({ campaign_id: id, status: 'active', created_at: this.asOf() + ' 09:00:00', planned_budget_inr: null, notes: null }, c);
      if (camp.owner_id) camp.owner_name = this.C.owners[camp.owner_id] || camp.owner_name;
      this.mutate((db) => db.campaigns.push(camp), { action: 'campaign.create', detail: `${id} ${camp.campaign_name}` });
      return camp;
    },

    // ---- generic rows (Data editor) ----
    updateRow(table, keyField, keyVal, field, value, rowIndex) {
      const sc = E.SCHEMA[table];
      let v = value;
      if (sc) { if (sc.nums.includes(field)) v = value === '' ? null : Number(value); else if (sc.ts.includes(field)) v = E.toNaiveIST(value); else if (sc.dates.includes(field)) v = (E.toNaiveIST(value) || '').slice(0, 10) || null; }
      if (sc && sc.nums.includes(field) && value !== '' && !isFinite(v)) throw new Error(`${field} must be a number`);
      let old;
      this.mutate((db) => {
        const rows = db[table]; let idx = rowIndex;
        if (keyField) idx = rows.findIndex((r) => r[keyField] === keyVal);
        if (idx < 0 || !rows[idx]) throw new Error('Row not found');
        old = rows[idx][field];
        // keep exact import duplicates in sync (same key) so a duplicate row cannot silently shadow an edit
        if (keyField) rows.forEach((r) => { if (r[keyField] === keyVal) r[field] = v; }); else rows[idx][field] = v;
      }, { action: `data.edit`, detail: `${table}${keyField ? ' ' + keyVal : ' row ' + rowIndex}: ${field} ${old} → ${v}` });
    },
    addRow(table, row) {
      const sc = E.SCHEMA[table]; const o = {};
      sc.fields.forEach((f) => { let v = row[f]; if (v === '' || v === undefined) v = null; else if (sc.nums.includes(f)) v = Number(v); else if (sc.ts.includes(f)) v = E.toNaiveIST(v); else if (sc.dates.includes(f)) v = (E.toNaiveIST(v) || '').slice(0, 10); o[f] = v; });
      if (sc.key && !o[sc.key]) o[sc.key] = autoId(table, this.db[table], sc.key);
      if (sc.key && this.db[table].some((r) => r[sc.key] === o[sc.key])) throw new Error(`${sc.key} ${o[sc.key]} already exists`);
      this.mutate((db) => db[table].push(o), { action: 'data.add', detail: `${table}: ${sc.key ? o[sc.key] : JSON.stringify(o).slice(0, 80)}` });
      return o;
    },
    deleteRow(table, keyField, keyVal, rowIndex) {
      this.mutate((db) => { if (keyField) db[table] = db[table].filter((r) => r[keyField] !== keyVal); else db[table].splice(rowIndex, 1); }, { action: 'data.delete', detail: `${table} ${keyVal || 'row ' + rowIndex}` });
    },

    // ---- import / export / reset ----
    async importWorkbookFile(file) {
      const buf = await file.arrayBuffer();
      const wb = XLSX.read(buf, { type: 'array', cellDates: false });
      const sheets = {}; wb.SheetNames.forEach((n) => { sheets[n] = XLSX.utils.sheet_to_json(wb.Sheets[n], { raw: true, defval: null }); });
      const db = E.normalizeWorkbook(sheets, file.name);
      const missing = ['campaigns', 'daily', 'people', 'registrations', 'reg_history', 'checkins'].filter((t) => !db[t].length);
      if (missing.length === 6) throw new Error('No recognised sheets. Expected sheet names like the original workbook (Campaigns, Daily Marketing, People, …).');
      db.tasks = this.db.tasks; db.settings = this.db.settings; db.settings.asOf = null;
      db.log = [{ ts: nowIso(), actor: 'user', action: 'data.import', detail: `Imported ${file.name}: ${Object.entries(db).filter(([, v]) => Array.isArray(v)).map(([k, v]) => `${k} ${v.length}`).join(', ')}${missing.length ? ' — missing: ' + missing.join(', ') : ''}` }].concat(this.db.log);
      db.__rev = (this.db.__rev || 0) + 1;
      this.db = db; await this.save(); this.emit('data');
      return { missing };
    },
    async resetToOriginal(keepTasks) {
      const tasks = this.db.tasks; const settings = this.db.settings; const log = this.db.log;
      const db = await this.loadSeed();
      if (keepTasks) { db.tasks = tasks; db.bet_readings = this.db.bet_readings || db.bet_readings; }
      db.settings = Object.assign({}, settings, { asOf: null });
      db.log = [{ ts: nowIso(), actor: 'user', action: 'data.reset', detail: 'Restored original dataset' + (keepTasks ? ' (tasks kept)' : '') }].concat(log);
      db.__rev = (this.db.__rev || 0) + 1;
      this.db = db; await this.save(); this.emit('data');
    },
    exportJSON() { download(new Blob([JSON.stringify(this.db)], { type: 'application/json' }), `growth-center-${this.asOf()}.json`); },
    async importJSONFile(file) {
      const db = JSON.parse(await file.text()); if (!db.campaigns) throw new Error('Not a Growth Center export');
      db.__rev = (this.db.__rev || 0) + 1; this.db = db; await this.save(); this.emit('data');
    },
    exportXLSX() {
      const wb = XLSX.utils.book_new();
      Object.entries(E.TABLE_LABELS).forEach(([k, label]) => { if (Array.isArray(this.db[k])) XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(this.db[k]), label.slice(0, 31)); });
      XLSX.writeFile(wb, `growth-center-working-data-${this.asOf()}.xlsx`);
    },
  };

  function autoId(table, rows, key) {
    const prefix = { daily: 'AD-NEW-', people: 'L', interactions: 'LI', registrations: 'R', reg_history: 'RH', checkins: 'CHK', campaigns: 'C' }[table] || 'ID';
    let n = rows.length + 1; let id;
    do { id = prefix + String(n++).padStart(4, '0'); } while (rows.some((r) => r[key] === id));
    return id;
  }
  function nowIso() { return new Date().toISOString(); }
  function download(blob, name) { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500); }
  function sampleReadings() {
    const note = 'Sample reading, simulated to show the rule. Replace it with the real pilot number.';
    return { B1: { value: 17, date: null, note, sample: true }, B2: { value: 0.17, date: null, note, sample: true }, B4: { value: 1.9, date: null, note, sample: true } };
  }
  function sampleTasks() {
    const t = (id, title, owner_name, campaign_id, due_date, status, priority, description) => ({ task_id: id, title, owner_name, campaign_id, due_date, status, priority, description, source: 'sample', created_at: '2025-03-15T09:00:00Z', updated_at: '2025-03-15T09:00:00Z' });
    return [
      t('TK-S01', 'Cap broad Paid Social; retarget warm leads only', 'Arjun Verma', 'C02', '2025-03-25', 'doing', 'P1', 'Paid Social costs about twice the blended rate per person, and half its registrants never came. (Sample task.)'),
      t('TK-S02', 'Move Creator Partners to a per-registration fee', 'Nisha Rao', 'C03', '2025-03-28', 'blocked', 'P2', 'Waiting on the agency. (Sample task.)'),
      t('TK-S03', 'Sign 10 more college clubs into the partnership programme', 'Meera Iyer', 'C04', '2025-03-31', 'todo', 'P1', 'Clubs bring the best show-up of any channel. (Sample task.)'),
      t('TK-S04', 'Unlock the plus-one reward at 3 registered friends', 'Dev Malhotra', 'C05', '2025-03-20', 'done', 'P2', '(Sample task.)'),
      t('TK-S05', 'WhatsApp nudges at D-7, D-1 and D-0 for confirmed registrants', 'Dev Malhotra', null, '2025-04-05', 'done', 'P1', 'Turn-up engine. (Sample task.)'),
      t('TK-S06', 'Decide on the 88 waitlisted registrations before gates open', 'Meera Iyer', null, '2025-04-10', 'todo', 'P1', 'Release or confirm. (Sample task.)'),
    ];
  }
  window.GCStore = Store;
  window.GCUtil = { download };
})();
