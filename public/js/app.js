/* ============================================================
   Sistema de Ponto — Grupo Shalom (cliente)
   Conversa com a API do server.js. Sessão guardada no navegador.
============================================================ */

/* ---------- sessão ---------- */
let SESS = null;
try { SESS = JSON.parse(localStorage.getItem('ponto_sess') || 'null'); } catch (e) { SESS = null; }
function saveSess() { localStorage.setItem('ponto_sess', JSON.stringify(SESS)); }
function clearSess() { SESS = null; localStorage.removeItem('ponto_sess'); }

/* ---------- API ---------- */
async function api(method, path, body) {
  const opt = { method, headers: {} };
  if (SESS) opt.headers['x-token'] = SESS.token;
  if (body !== undefined) { opt.headers['Content-Type'] = 'application/json'; opt.body = JSON.stringify(body); }
  const r = await fetch(path, opt);
  if (r.status === 401) { clearSess(); showLogin(); toast('Sessão expirada, entre novamente', 'warn'); throw new Error('401'); }
  if (!r.ok) { const e = await r.json().catch(() => ({})); throw new Error(e.error || ('http_' + r.status)); }
  return r.json();
}
/* cache em memória: evita rebuscar tudo a cada troca de funcionário/aba */
const _cache = new Map(); // path -> { t, data }
const CACHE_TTL = 25000;
let _inflight = new Map(); // evita buscas duplicadas simultâneas
async function apiGet(path) {
  const c = _cache.get(path);
  if (c && Date.now() - c.t < CACHE_TTL) return c.data;
  if (_inflight.has(path)) return _inflight.get(path);
  const pr = api('GET', path).then(data => { _cache.set(path, { t: Date.now(), data }); _inflight.delete(path); return data; })
    .catch(e => { _inflight.delete(path); throw e; });
  _inflight.set(path, pr);
  return pr;
}
function cachePut(path, data) { _cache.set(path, { t: Date.now(), data }); }
function cacheClear(prefixPart) { for (const k of [..._cache.keys()]) if (k.includes(prefixPart)) _cache.delete(k); }

const getFuncs = async (lj) => (await apiGet(`/api/data/func:${lj}`)) || [];
const setFuncs = async (lj, v) => { await api('PUT', `/api/data/func:${lj}`, v); cachePut(`/api/data/func:${lj}`, v); };
const getEsc = async (lj, mk) => (await apiGet(`/api/data/escala:${lj}:${mk}`)) || {};
const setEsc = async (lj, mk, v) => { await api('PUT', `/api/data/escala:${lj}:${mk}`, v); cachePut(`/api/data/escala:${lj}:${mk}`, v); };
const getRegs = async (lj, mk) => (await apiGet(`/api/data/reg:${lj}:${mk}`)) || [];
const getOcor = async (lj) => (await apiGet(`/api/data/ocor:${lj}`)) || [];
const setOcor = async (lj, v) => { await api('PUT', `/api/data/ocor:${lj}`, v); cachePut(`/api/data/ocor:${lj}`, v); };
const getAviso = async (lj) => { const r = await apiGet(`/api/data/aviso:${lj}`); return (r && r.texto) || ''; };
const setAviso = async (lj, texto) => { await api('PUT', `/api/data/aviso:${lj}`, { texto }); cachePut(`/api/data/aviso:${lj}`, { texto }); };

/* ============================================================
   CONSTANTES / HELPERS
============================================================ */
const AV = ['#2B59D6','#0F9D58','#C77700','#7C3AED','#D6342C','#0891B2','#DB2777','#475569','#65A30D','#E11D48'];
const avColor = s => AV[[...s].reduce((a, c) => a + c.charCodeAt(0), 0) % AV.length];
const initials = n => n.trim().split(/\s+/).slice(0, 2).map(w => w[0]).join('').toUpperCase();

const TIPOS = [
  { k: 'entrada', lbl: 'Entrada', ic: 'ti-login-2' },
  { k: 'pausa', lbl: 'Início pausa', ic: 'ti-cup' },
  { k: 'volta', lbl: 'Fim pausa', ic: 'ti-arrow-back-up' },
  { k: 'saida', lbl: 'Saída', ic: 'ti-logout-2' },
];
const TIPO_LBL = Object.fromEntries(TIPOS.map(t => [t.k, t.lbl]));
const DOW = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
const OCOR_TIPOS = ['Atraso', 'Falta', 'Hora extra', 'Ajuste de horário', 'Abono', 'Esquecimento de ponto', 'Atestado', 'Outro'];

const toMin = t => { if (!t) return 0; const [a, b] = t.split(':').map(Number); return a * 60 + b; };
const fmtMin = m => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
const fmtH = m => { const h = Math.floor(m / 60), mm = m % 60; return mm ? `${h}h${String(mm).padStart(2, '0')}` : `${h}h`; };
function dur(p) { if (!p || !p.on || !p.ini || !p.fim) return 0; let d = toMin(p.fim) - toMin(p.ini); if (d < 0) d += 1440; return Math.max(0, d - (p.interv || 0)); }
const ymd = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const monthKey = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
const parseYmd = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const todayStr = () => ymd(new Date());
const capWord = s => s.charAt(0).toUpperCase() + s.slice(1);
const fmtDateLong = d => capWord(d.toLocaleDateString('pt-BR', { weekday: 'long', day: '2-digit', month: 'long' }));
const fmtTime = d => d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
const esc = s => (s || '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const escapeOpt = s => (s || '').replace(/</g, '&lt;');

function toast(msg, kind = 'ok') {
  const t = document.getElementById('toast');
  t.className = 'toast show ' + kind;
  t.querySelector('i').className = 'ti ' + (kind === 'ok' ? 'ti-check' : kind === 'warn' ? 'ti-alert-triangle' : 'ti-x');
  t.querySelector('span').textContent = msg;
  clearTimeout(t._t); t._t = setTimeout(() => t.className = 'toast ' + kind, 2800);
}

/* ============================================================
   STATE
============================================================ */
const State = { loja: null, role: 'gerente', cfg: null, tab: 'ponto',
  calMonth: new Date(), calFunc: null, repMonth: new Date(), repFunc: null, repMode: 'func',
  ocorFiltro: { status: 'todas', func: 'todos' } };

function planoDia(func, escMes, dateStr) {
  if (escMes && escMes[func.id] && escMes[func.id][dateStr]) return escMes[func.id][dateStr];
  const dow = parseYmd(dateStr).getDay();
  return (func.padrao && func.padrao[dow]) ? func.padrao[dow] : { on: false };
}

/* ============================================================
   LOGIN
============================================================ */
async function bootLogin() {
  const sel = document.getElementById('lg-loja');
  try {
    const lojas = await fetch('/api/lojas').then(r => r.json());
    sel.innerHTML = lojas.map(l => `<option value="${l.id}">${esc(l.nome)}</option>`).join('');
  } catch (e) { sel.innerHTML = '<option>erro ao carregar</option>'; }
}
async function doLogin() {
  const lojaId = document.getElementById('lg-loja').value;
  const senha = document.getElementById('lg-senha').value;
  const err = document.getElementById('lg-err');
  try {
    const r = await fetch('/api/login', { method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ lojaId, senha }) });
    if (!r.ok) { err.textContent = 'Senha incorreta'; err.classList.remove('hide'); return; }
    SESS = await r.json(); saveSess();
    document.getElementById('lg-senha').value = '';
    err.classList.add('hide');
    enterApp();
  } catch (e) { err.textContent = 'Falha de conexão'; err.classList.remove('hide'); }
}
function enterApp() {
  State.loja = SESS.loja; State.role = SESS.role; State.cfg = SESS.config || {};
  document.getElementById('login').classList.add('hide');
  if (SESS.role === 'funcionario') {
    // funcionário: somente a tela de registro (quiosque), sem abas
    document.getElementById('app').classList.add('hide');
    openPunch();
    return;
  }
  document.getElementById('app').classList.remove('hide');
  document.getElementById('tb-loja').textContent = SESS.loja.nome;
  document.getElementById('tb-role').textContent = SESS.role === 'master' ? 'Acesso master' : 'Gerente da loja';
  buildTabs(); go('ponto');
}
const isKiosk = () => SESS && SESS.role === 'funcionario';
function exitPunch() { if (isKiosk()) doLogout(); else closePunch(); }
function showLogin() {
  document.getElementById('app').classList.add('hide');
  document.getElementById('punch-screen').classList.add('hide');
  document.getElementById('login').classList.remove('hide');
}
function doLogout() { clearSess(); showLogin(); }

/* ============================================================
   TABS / ROUTER
============================================================ */
const TABS = [
  { k: 'ponto', lbl: 'Ponto', ic: 'ti-fingerprint' },
  { k: 'escala', lbl: 'Escala', ic: 'ti-calendar-month' },
  { k: 'escala5x2', lbl: 'Escala 5×2', ic: 'ti-calendar-week' },
  { k: 'func', lbl: 'Funcionários', ic: 'ti-users' },
  { k: 'ocor', lbl: 'Ocorrências', ic: 'ti-file-description' },
  { k: 'rel', lbl: 'Relatórios', ic: 'ti-report-analytics' },
  { k: 'cfg', lbl: 'Config', ic: 'ti-settings' },
];
function buildTabs() {
  document.getElementById('tabs').innerHTML = TABS.map(t =>
    `<button class="tab" data-k="${t.k}" onclick="go('${t.k}')"><i class="ti ${t.ic}"></i>${t.lbl}</button>`).join('');
}
function go(k) {
  State.tab = k;
  document.querySelectorAll('.tab').forEach(b => b.classList.toggle('on', b.dataset.k === k));
  ({ ponto: renderPonto, escala: renderEscala, escala5x2: renderEscala5x2, func: renderFunc, ocor: renderOcor, rel: renderRel, cfg: renderCfg }[k])();
}

/* ============================================================
   CLOCK
============================================================ */
function tickClocks() {
  const now = new Date();
  const tb = document.getElementById('tb-time');
  if (tb) {
    tb.textContent = fmtTime(now);
    document.getElementById('tb-date').textContent = capWord(now.toLocaleDateString('pt-BR', { weekday: 'short', day: '2-digit', month: 'short' }));
  }
  const pt = document.getElementById('pk-time');
  if (pt && !document.getElementById('punch-screen').classList.contains('hide')) {
    pt.textContent = now.toLocaleTimeString('pt-BR');
    document.getElementById('pk-date').textContent = fmtDateLong(now);
  }
}
setInterval(tickClocks, 1000);

/* ============================================================
   TAB: PONTO
============================================================ */
async function renderPonto() {
  const aviso = await getAviso(State.loja.id);
  document.getElementById('page').innerHTML = `
    <div class="ph"><div><h2>Registro de ponto</h2><p>Abra a tela de registro para os funcionários baterem o ponto.</p></div></div>
    <div class="card cpad" style="text-align:center">
      <div class="logo" style="margin:6px auto 16px"><i class="ti ti-fingerprint"></i></div>
      <h3 style="font-size:17px;margin-bottom:14px">Tela de registro</h3>
      <button class="btn p" style="padding:12px 22px" onclick="openPunch()"><i class="ti ti-player-play"></i> Abrir tela de registro</button>
    </div>
    <div class="card cpad" style="margin-top:14px">
      <div class="row" style="justify-content:space-between;align-items:flex-start">
        <div><h3 style="font-size:15px;display:flex;align-items:center;gap:7px"><i class="ti ti-speakerphone" style="color:var(--bl)"></i> Comunicado da empresa</h3>
          <p class="mut" style="font-size:12.5px;margin:4px 0 0">Aparece na tela de registro, para os funcionários verem.</p></div>
        <button class="btn sm" onclick="editAviso()"><i class="ti ti-edit"></i> Editar</button>
      </div>
      <div class="aviso-box ${aviso ? '' : 'vazio'}" style="margin-top:12px">${aviso ? esc(aviso).replace(/\n/g, '<br>') : 'Nenhum comunicado no momento. Clique em “Editar” para escrever um aviso que aparecerá para os funcionários.'}</div>
    </div>`;
}
async function editAviso() {
  let aviso = '';
  try { aviso = await getAviso(State.loja.id); } catch (e) {}
  openModal('Comunicado da empresa', `
    <div><label class="fl">Mensagem</label>
      <textarea id="av-txt" class="inp" rows="4" placeholder="Ex.: Reunião de equipe sexta às 9h. Novo uniforme disponível no estoque.">${esc(aviso)}</textarea></div>
    <p class="mut" style="font-size:12px">Aparece na tela de registro de ponto. Deixe em branco para não exibir nada.</p>`,
    [{ lbl: 'Cancelar', cls: '', fn: 'closeModal()' }, { lbl: 'Salvar comunicado', cls: 'p', fn: 'saveAviso()' }]);
}
async function saveAviso() {
  const txt = document.getElementById('av-txt').value.trim();
  try { await setAviso(State.loja.id, txt); closeModal(); renderPonto(); toast('Comunicado salvo', 'ok'); }
  catch (e) { toast('Erro ao salvar: ' + e.message, 'err'); }
}

let PUNCH = { funcs: [], escMes: {}, regs: [], mk: null, selected: null, aviso: '' };
async function openPunch() {
  const mk = monthKey(new Date());
  PUNCH.mk = mk; PUNCH.selected = null;
  try {
    PUNCH.funcs = await getFuncs(State.loja.id);
    PUNCH.escMes = await getEsc(State.loja.id, mk);
    PUNCH.regs = await getRegs(State.loja.id, mk);
    PUNCH.aviso = await getAviso(State.loja.id);
  } catch (e) { toast('Não consegui carregar a loja: ' + e.message, 'err'); return; }
  document.getElementById('pk-loja').textContent = State.loja.nome;
  const back = document.getElementById('pk-back');
  if (back) back.innerHTML = isKiosk() ? '<i class="ti ti-logout-2"></i> Sair' : '<i class="ti ti-arrow-left"></i> Voltar';
  document.getElementById('punch-screen').classList.remove('hide');
  tickClocks(); renderPunch();
}
function closePunch() { document.getElementById('punch-screen').classList.add('hide'); }
function selectFunc(id) { PUNCH.selected = id; renderPunch(); }
function backToList() { PUNCH.selected = null; renderPunch(); }

function regsDoDia(funcId, ds) { return PUNCH.regs.filter(r => r.funcId === funcId && r.data === ds).sort((a, b) => a.ts - b.ts); }
function proximoTipo(funcId, ds) {
  const done = regsDoDia(funcId, ds).map(r => r.tipo);
  for (const t of TIPOS) if (!done.includes(t.k)) return t.k;
  return null;
}
const STEP_SHORT = { entrada: 'Entrada', pausa: 'Pausa', volta: 'Retorno', saida: 'Saída' };
function renderPunch() {
  if (!PUNCH.funcs.length) {
    document.getElementById('pk-grid').innerHTML = `<div class="empty" style="width:100%"><i class="ti ti-users"></i>Nenhum funcionário cadastrado nesta loja.</div>`;
    return;
  }
  if (PUNCH.selected && PUNCH.funcs.find(f => f.id === PUNCH.selected)) renderPunchIndividual();
  else { PUNCH.selected = null; renderPunchSelect(); }
}

/* tela 1: selecionar o funcionário */
function renderPunchSelect() {
  const ds = todayStr();
  const tiles = PUNCH.funcs.map(f => {
    const horaDe = {}; regsDoDia(f.id, ds).forEach(r => horaDe[r.tipo] = r.hora);
    const doneCount = TIPOS.filter(t => horaDe[t.k]).length;
    const nx = proximoTipo(f.id, ds);
    const dots = TIPOS.map(t => `<span class="dot ${horaDe[t.k] ? 'on' : ''}"></span>`).join('');
    const chip = doneCount === 4
      ? `<span class="pe-chip done"><i class="ti ti-check"></i> Concluído</span>`
      : `<span class="pe-chip"><i class="ti ${TIPOS.find(t => t.k === nx).ic}"></i> ${STEP_SHORT[nx]}</span>`;
    return `<button class="pe-tile" onclick="selectFunc('${f.id}')">
      <div class="ava xl" style="background:${avColor(f.nome)}">${initials(f.nome)}</div>
      <div class="pe-name">${esc(f.nome)}</div>
      <div class="pe-dots">${dots}</div>
      ${chip}
    </button>`;
  }).join('');
  document.getElementById('pk-grid').innerHTML = `<div class="pk-wrap">
    ${PUNCH.aviso ? `<div class="pk-aviso"><i class="ti ti-speakerphone"></i><span>${esc(PUNCH.aviso).replace(/\n/g, '<br>')}</span></div>` : ''}
    <div class="pk-hint"><i class="ti ti-hand-finger"></i> Toque no seu nome para registrar o ponto</div>
    <div class="emp-select">${tiles}</div>
  </div>`;
}

/* tela 2: painel individual com a trilha de pontos */
function renderPunchIndividual() {
  const ds = todayStr();
  const f = PUNCH.funcs.find(x => x.id === PUNCH.selected);
  const horaDe = {}; regsDoDia(f.id, ds).forEach(r => horaDe[r.tipo] = r.hora);
  const nx = proximoTipo(f.id, ds);
  const plano = planoDia(f, PUNCH.escMes, ds);
  const turno = plano.on ? `Turno ${plano.ini}–${plano.fim}` : 'Folga hoje';
  const doneCount = TIPOS.filter(t => horaDe[t.k]).length;
  const nodes = TIPOS.map((t, i) => {
    const done = !!horaDe[t.k];
    const lit = i > 0 && !!horaDe[TIPOS[i - 1].k];
    const cls = done ? 'done' : (t.k === nx ? 'next' : 'todo');
    const inner = `<div class="sdot"><i class="ti ${done ? 'ti-check' : t.ic}"></i></div><div class="slabel">${STEP_SHORT[t.k]}</div><div class="stime">${done ? horaDe[t.k] : '—'}</div>`;
    return done
      ? `<div class="snode done ${lit ? 'lit' : ''}">${inner}</div>`
      : `<button class="snode ${cls} ${lit ? 'lit' : ''}" onclick="startCapture('${f.id}','${t.k}')">${inner}</button>`;
  }).join('');
  const cta = nx
    ? `<button class="emp-cta" onclick="startCapture('${f.id}','${nx}')"><i class="ti ${TIPOS.find(t => t.k === nx).ic}"></i> Registrar ${STEP_SHORT[nx]}</button>`
    : `<div class="emp-cta done"><i class="ti ti-circle-check"></i> Jornada concluída</div>`;
  document.getElementById('pk-grid').innerHTML = `<div class="pk-wrap one">
    <button class="btn back-list" onclick="backToList()"><i class="ti ti-arrow-left"></i> Trocar de funcionário</button>
    <div class="emp">
      <div class="emp-head">
        <div class="ava xl" style="background:${avColor(f.nome)}">${initials(f.nome)}</div>
        <div class="emp-id"><div class="nm">${esc(f.nome)}</div><div class="turno mono">${turno}</div></div>
        <div class="emp-count">${doneCount}/4</div>
      </div>
      <div class="stepper">${nodes}</div>
      ${cta}
    </div>
  </div>`;
}

/* ---------- captura ---------- */
let CAM = { stream: null, funcId: null, tipo: null };
async function startCapture(funcId, tipo) {
  let prep;
  try { prep = await api('POST', '/api/punch/prepare', { funcId, tipo }); }
  catch (e) { toast('Não consegui registrar: ' + e.message, 'err'); return; }
  if (prep.erro) { toast('Erro: ' + prep.erro, 'err'); return; }
  if (prep.jaRegistrado) { toast((STEP_SHORT[prep.tipo] || 'Ponto') + ' já foi registrado hoje', 'warn'); return; }
  if (prep.blocked) { openCapBlock(prep); return; }
  CAM = { stream: null, funcId, tipo: prep.tipo };
  openCapUI(prep);
}
function openCapBlock(prep) {
  const nome = (prep.nome || '').split(' ')[0];
  document.getElementById('modal-root').innerHTML = `<div class="ovl" onclick="if(event.target===this)closeModal()">
    <div class="cap-card"><div class="cap-body" style="text-align:center;padding:26px 22px">
      <div class="logo" style="margin:0 auto 14px;background:linear-gradient(135deg,var(--am),#e8a93a)"><i class="ti ti-coffee"></i></div>
      <h3 style="font-size:17px;margin-bottom:8px">Ainda não iniciou sua jornada</h3>
      <p class="mut" style="margin:0 0 4px">Aproveite seu período de descanso, <b>${esc(nome)}</b>!</p>
      <p class="mut" style="margin:0 0 18px">Seu horário começa às <b class="mono">${prep.ini}</b>. Faltam <b>${prep.faltam}</b> min.</p>
      <button class="btn full" onclick="closeModal()">Entendi</button>
    </div></div></div>`;
}
function openCapUI(prep) {
  const t = TIPOS.find(x => x.k === prep.tipo);
  const plano = prep.plano || {};
  document.getElementById('modal-root').innerHTML = `<div id="cap"><div class="cap-card">
    <div class="cap-head">
      <div class="ava" style="background:${avColor(prep.nome)}">${initials(prep.nome)}</div>
      <div style="min-width:0"><div style="font-weight:700;font-size:14px">${esc(prep.nome)}</div>
        <div class="mut" style="font-size:12px"><i class="ti ${t.ic}" style="vertical-align:-2px"></i> ${t.lbl}</div></div>
      <button class="iconbtn" style="margin-left:auto" onclick="closeCapture()"><i class="ti ti-x"></i></button>
    </div>
    <div class="cap-body">
      <div class="camwrap" id="camwrap">
        <video id="cam-video" autoplay playsinline muted></video>
        <div class="ph-ph hide" id="cam-fallback"></div>
      </div>
      <input id="cam-file" type="file" accept="image/*" capture="user" class="hide" onchange="onFilePhoto(event)"/>
      <div class="row" style="justify-content:space-between">
        <span class="mut mono" style="font-size:12px">${plano.on ? plano.ini + '–' + plano.fim : 'Sem turno previsto'}</span>
        <span class="mono" style="font-weight:700;font-size:15px">${fmtTime(new Date())}</span>
      </div>
      <button class="btn g full" id="cap-confirm" disabled><i class="ti ti-camera"></i> Capturar e registrar</button>
    </div>
  </div></div>`;
  startCam();
}
async function startCam() {
  const v = document.getElementById('cam-video'), fb = document.getElementById('cam-fallback'), btn = document.getElementById('cap-confirm');
  try {
    CAM.stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: 480 }, audio: false });
    v.srcObject = CAM.stream;
    btn.disabled = false; btn.innerHTML = '<i class="ti ti-camera"></i> Capturar e registrar';
    btn.onclick = takeAndConfirm;
  } catch (e) {
    v.classList.add('hide'); fb.classList.remove('hide');
    fb.innerHTML = '<i class="ti ti-camera-off" style="font-size:26px;display:block;margin-bottom:6px"></i>Câmera indisponível aqui.<br>Toque para usar a câmera do aparelho.';
    fb.onclick = () => document.getElementById('cam-file').click();
    btn.disabled = false; btn.innerHTML = '<i class="ti ti-camera-plus"></i> Tirar foto';
    btn.onclick = () => document.getElementById('cam-file').click();
  }
}
function drawToBlob(src, w, h) {
  const max = 480, scale = Math.min(1, max / Math.max(w, h));
  const c = document.createElement('canvas'); c.width = Math.round(w * scale); c.height = Math.round(h * scale);
  c.getContext('2d').drawImage(src, 0, 0, c.width, c.height);
  return new Promise(r => c.toBlob(r, 'image/jpeg', 0.7));
}
async function takeAndConfirm() {
  const v = document.getElementById('cam-video');
  const blob = await drawToBlob(v, v.videoWidth || 480, v.videoHeight || 360);
  confirmPunch(blob);
}
function onFilePhoto(ev) {
  const file = ev.target.files[0]; if (!file) return;
  const img = new Image();
  img.onload = async () => { const blob = await drawToBlob(img, img.width, img.height); confirmPunch(blob); };
  img.src = URL.createObjectURL(file);
}
async function confirmPunch(blob) {
  const btn = document.getElementById('cap-confirm'); if (btn) { btn.disabled = true; btn.innerHTML = 'Registrando...'; }
  const fd = new FormData(); fd.append('funcId', CAM.funcId); fd.append('tipo', CAM.tipo); if (blob) fd.append('foto', blob, 'p.jpg');
  let r;
  try { r = await fetch('/api/punch', { method: 'POST', headers: { 'x-token': SESS.token }, body: fd }).then(x => x.json()); }
  catch (e) { toast('Falha ao registrar', 'err'); if (btn) btn.disabled = false; return; }
  if (r.blocked) { closeCapture(); openCapBlock(r); return; }
  if (r.jaRegistrado) { toast((STEP_SHORT[r.tipo] || 'Ponto') + ' já registrado', 'warn'); closeCapture(); renderPunch(); return; }
  if (r.ok) {
    PUNCH.regs.push(r.reg);
    cachePut(`/api/data/reg:${State.loja.id}:${PUNCH.mk}`, PUNCH.regs);
    const f = PUNCH.funcs.find(x => x.id === CAM.funcId);
    toast(`${TIPO_LBL[r.reg.tipo]} registrada · ${f.nome.split(' ')[0]} · ${r.reg.hora}`, 'ok');
    if (r.ocorrencia) setTimeout(() => toast('Saída sem entrada — ocorrência gerada automaticamente', 'warn'), 1300);
    closeCapture(); renderPunch();
    // volta sozinho para a lista, pronto para o próximo funcionário
    setTimeout(() => { if (PUNCH.selected === CAM.funcId && document.getElementById('modal-root').innerHTML === '') backToList(); }, 2200);
  } else { toast(r.error ? ('Erro: ' + r.error) : 'Não foi possível registrar', 'err'); if (btn) btn.disabled = false; }
}
function closeCapture() {
  if (CAM.stream) { CAM.stream.getTracks().forEach(t => t.stop()); CAM.stream = null; }
  document.getElementById('modal-root').innerHTML = '';
}

/* ============================================================
   TAB: ESCALA
============================================================ */
async function renderEscala() {
  const funcs = await getFuncs(State.loja.id);
  if (!funcs.length) { noFuncs('Cadastre funcionários para montar a escala.'); return; }
  if (!State.calFunc || !funcs.find(f => f.id === State.calFunc)) State.calFunc = funcs[0].id;
  const mk = monthKey(State.calMonth);
  const escMes = await getEsc(State.loja.id, mk);
  const func = funcs.find(f => f.id === State.calFunc);
  const total = mesPrevisto(func, escMes, State.calMonth);
  const meta = State.cfg.metaHoras * 60;
  const ok = total >= meta;

  document.getElementById('page').innerHTML = `
    <div class="ph">
      <div><h2>Escala mensal</h2><p>Programe os turnos. Clique num dia para ajustar. As horas previstas são somadas automaticamente.</p></div>
      <div class="row">
        <select class="inp" style="width:auto" onchange="State.calFunc=this.value;renderEscala()">
          ${funcs.map(f => `<option value="${f.id}" ${f.id === State.calFunc ? 'selected' : ''}>${escapeOpt(f.nome)}</option>`).join('')}
        </select>
      </div>
    </div>
    <div class="card cpad" style="margin-bottom:14px">
      <div class="row" style="justify-content:space-between">
        <div class="row">
          <button class="btn sm" onclick="shiftMonth(-1)"><i class="ti ti-chevron-left"></i></button>
          <div style="font-weight:700;font-size:15px;min-width:150px;text-align:center">${capWord(State.calMonth.toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' }))}</div>
          <button class="btn sm" onclick="shiftMonth(1)"><i class="ti ti-chevron-right"></i></button>
        </div>
        <div class="row">
          <button class="btn sm" onclick="aplicarPadrao()"><i class="ti ti-wand"></i> Aplicar padrão do funcionário</button>
          <button class="btn sm dgr" onclick="limparMes()"><i class="ti ti-eraser"></i> Limpar mês</button>
        </div>
      </div>
    </div>
    <div class="card cpad" style="margin-bottom:14px">
      <div class="hsum">
        <div><div class="lbl">Horas previstas no mês</div><div class="big mono" style="color:${ok ? 'var(--gr)' : 'var(--am)'}">${fmtH(total)}</div></div>
        <div style="flex:1"></div>
        ${ok ? `<span class="badge bd-gr"><i class="ti ti-circle-check"></i> Meta de ${State.cfg.metaHoras}h atingida</span>`
             : `<span class="badge bd-am"><i class="ti ti-alert-triangle"></i> Abaixo de ${State.cfg.metaHoras}h — faltam ${fmtH(meta - total)}</span>`}
      </div>
    </div>
    <div class="card cpad">
      <div class="cal" style="margin-bottom:6px">${DOW.map(d => `<div class="dow">${d}</div>`).join('')}</div>
      <div class="cal" id="cal-grid"></div>
    </div>`;
  drawCalendar(func, escMes);
}
function shiftMonth(n) { State.calMonth = new Date(State.calMonth.getFullYear(), State.calMonth.getMonth() + n, 1); renderEscala(); }
function mesPrevisto(func, escMes, monthDate) {
  const y = monthDate.getFullYear(), m = monthDate.getMonth(), days = new Date(y, m + 1, 0).getDate();
  let total = 0;
  for (let d = 1; d <= days; d++) total += dur(planoDia(func, escMes, `${y}-${String(m + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`));
  return total;
}
function drawCalendar(func, escMes) {
  const y = State.calMonth.getFullYear(), m = State.calMonth.getMonth();
  const first = new Date(y, m, 1).getDay(), days = new Date(y, m + 1, 0).getDate(), ds = todayStr();
  let html = '';
  for (let i = 0; i < first; i++) html += '<div class="cell empty"></div>';
  for (let d = 1; d <= days; d++) {
    const dateStr = `${y}-${String(m + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    const p = planoDia(func, escMes, dateStr);
    html += `<div class="cell ${!p.on ? 'off' : ''} ${dateStr === ds ? 'today' : ''}" onclick="editDia('${dateStr}')">
      <div class="dn">${d}</div>
      ${p.on ? `<div class="sh">${p.ini}<br>${p.fim}</div>` : `<div class="fg">Folga</div>`}</div>`;
  }
  document.getElementById('cal-grid').innerHTML = html;
}
let _segOn = null;
async function editDia(dateStr) {
  const funcs = await getFuncs(State.loja.id);
  const func = funcs.find(f => f.id === State.calFunc);
  const escMes = await getEsc(State.loja.id, monthKey(State.calMonth));
  const p = planoDia(func, escMes, dateStr);
  _segOn = null;
  const date = parseYmd(dateStr);
  openModal(`Jornada · ${date.toLocaleDateString('pt-BR', { weekday: 'long', day: '2-digit', month: 'long' })}`, `
    <div class="row" style="gap:8px">
      <div class="seg" id="seg-on">
        <button class="${p.on ? 'on' : ''}" onclick="segOn(true)">Trabalha</button>
        <button class="${!p.on ? 'on' : ''}" onclick="segOn(false)">Folga</button>
      </div>
      <span class="mut" style="font-size:12px">${esc(func.nome)}</span>
    </div>
    <div id="jfields" class="${p.on ? '' : 'hide'}" style="display:flex;flex-direction:column;gap:13px">
      <div class="row" style="gap:12px">
        <div style="flex:1"><label class="fl">Entrada</label><input id="j-ini" class="inp" type="time" value="${p.ini || '14:00'}"></div>
        <div style="flex:1"><label class="fl">Saída</label><input id="j-fim" class="inp" type="time" value="${p.fim || '22:00'}"></div>
      </div>
      <div><label class="fl">Intervalo (min)</label><input id="j-interv" class="inp" type="number" min="0" step="5" value="${p.interv != null ? p.interv : State.cfg.intervaloPadrao}"></div>
    </div>`,
    [{ lbl: 'Cancelar', cls: '', fn: 'closeModal()' }, { lbl: 'Salvar dia', cls: 'p', fn: `saveDia('${dateStr}')` }]);
}
function segOn(v) {
  _segOn = v;
  document.querySelectorAll('#seg-on button').forEach((b, i) => b.classList.toggle('on', (i === 0) === v));
  document.getElementById('jfields').classList.toggle('hide', !v);
}
async function saveDia(dateStr) {
  const mk = monthKey(State.calMonth);
  const escMes = await getEsc(State.loja.id, mk);
  const on = _segOn !== null ? _segOn : true;
  escMes[State.calFunc] = escMes[State.calFunc] || {};
  escMes[State.calFunc][dateStr] = on
    ? { on: true, ini: document.getElementById('j-ini').value, fim: document.getElementById('j-fim').value, interv: +document.getElementById('j-interv').value || 0 }
    : { on: false };
  await setEsc(State.loja.id, mk, escMes);
  _segOn = null; closeModal(); renderEscala(); toast('Jornada do dia salva', 'ok');
}
async function aplicarPadrao() {
  const mk = monthKey(State.calMonth);
  const funcs = await getFuncs(State.loja.id);
  const func = funcs.find(f => f.id === State.calFunc);
  const escMes = await getEsc(State.loja.id, mk);
  const y = State.calMonth.getFullYear(), m = State.calMonth.getMonth(), days = new Date(y, m + 1, 0).getDate();
  escMes[State.calFunc] = escMes[State.calFunc] || {};
  for (let d = 1; d <= days; d++) {
    const dateStr = `${y}-${String(m + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    const dow = parseYmd(dateStr).getDay();
    escMes[State.calFunc][dateStr] = (func.padrao && func.padrao[dow]) ? { ...func.padrao[dow] } : { on: false };
  }
  await setEsc(State.loja.id, mk, escMes);
  renderEscala(); toast('Padrão semanal aplicado ao mês', 'ok');
}
async function limparMes() {
  const mk = monthKey(State.calMonth);
  const escMes = await getEsc(State.loja.id, mk);
  delete escMes[State.calFunc];
  await setEsc(State.loja.id, mk, escMes);
  renderEscala(); toast('Escala do mês limpa', 'ok');
}

/* ============================================================
   TAB: FUNCIONÁRIOS
============================================================ */
async function renderFunc() {
  const funcs = await getFuncs(State.loja.id);
  document.getElementById('page').innerHTML = `
    <div class="ph"><div><h2>Funcionários</h2><p>${funcs.length} cadastrado(s) nesta loja.</p></div>
      <div class="row"><button class="btn p" onclick="novoFunc()"><i class="ti ti-user-plus"></i> Novo funcionário</button></div></div>
    <div class="card">
      ${funcs.length ? `<table class="tbl"><thead><tr><th>Funcionário</th><th>Cargo</th><th>Jornada padrão</th><th>Prev. mês</th><th></th></tr></thead><tbody>
        ${funcs.map(f => {
          const prev = mesPrevisto(f, {}, new Date());
          const dias = (f.padrao || []).filter(d => d && d.on).length;
          const ref = (f.padrao || []).find(d => d && d.on);
          return `<tr>
            <td><div class="row" style="gap:9px"><div class="ava" style="background:${avColor(f.nome)};width:32px;height:32px;border-radius:9px;font-size:12px">${initials(f.nome)}</div><b>${esc(f.nome)}</b></div></td>
            <td class="mut">${esc(f.cargo || '—')}</td>
            <td class="mut" style="font-size:12px">${dias} dia(s)/sem · ${ref ? ref.ini + '–' + ref.fim : '—'}</td>
            <td class="mono">${fmtH(prev)}</td>
            <td style="text-align:right;white-space:nowrap">
              <button class="btn sm" onclick="novoFunc('${f.id}')"><i class="ti ti-edit"></i></button>
              <button class="btn sm dgr" onclick="delFunc('${f.id}')"><i class="ti ti-trash"></i></button></td>
          </tr>`;
        }).join('')}
      </tbody></table>` : `<div class="empty"><i class="ti ti-users"></i>Nenhum funcionário ainda.<br>Clique em "Novo funcionário".</div>`}
    </div>`;
}
let _padrao = null;
function defPadrao() { return [{ on: false }, ...[1, 2, 3, 4, 5, 6].map(() => ({ on: true, ini: '14:00', fim: '22:00', interv: 60 }))]; }
function defShift(f, key) {
  const base = f && (f.padrao || []).find(d => d && d.on);
  const d = { ini: '14:00', fim: '22:00', interv: 60 };
  return base ? (base[key] != null ? base[key] : d[key]) : d[key];
}
async function novoFunc(id) {
  const funcs = await getFuncs(State.loja.id);
  const f = id ? funcs.find(x => x.id === id) : null;
  _padrao = f ? JSON.parse(JSON.stringify(f.padrao || defPadrao())) : defPadrao();
  openModal(f ? 'Editar funcionário' : 'Novo funcionário', `
    <div><label class="fl">Nome</label><input id="f-nome" class="inp" value="${f ? esc(f.nome) : ''}" placeholder="Nome completo"></div>
    <div><label class="fl">Cargo (opcional)</label><input id="f-cargo" class="inp" value="${f ? esc(f.cargo || '') : ''}" placeholder="Ex.: Vendedor(a)"></div>
    <div>
      <label class="fl">Jornada padrão semanal</label>
      <div class="row" style="gap:8px;margin-bottom:10px">
        <div style="flex:1"><span class="mut" style="font-size:11px">Entrada</span><input id="p-ini" class="inp" type="time" value="${defShift(f, 'ini')}"></div>
        <div style="flex:1"><span class="mut" style="font-size:11px">Saída</span><input id="p-fim" class="inp" type="time" value="${defShift(f, 'fim')}"></div>
        <div style="width:90px"><span class="mut" style="font-size:11px">Interv.</span><input id="p-interv" class="inp" type="number" min="0" step="5" value="${defShift(f, 'interv')}"></div>
      </div>
      <div class="row" id="dow-row" style="gap:6px">
        ${DOW.map((d, i) => `<button type="button" class="btn sm ${_padrao[i] && _padrao[i].on ? 'p' : ''}" data-d="${i}" onclick="toggleDow(${i})" style="flex:1;min-width:40px">${d}</button>`).join('')}
      </div>
      <p class="mut" style="font-size:11.5px;margin:8px 0 0">Selecione os dias de trabalho. Dias específicos você ajusta depois na aba Escala.</p>
    </div>`,
    [{ lbl: 'Cancelar', cls: '', fn: 'closeModal()' }, { lbl: f ? 'Salvar' : 'Cadastrar', cls: 'p', fn: `saveFunc(${f ? `'${f.id}'` : 'null'})` }]);
}
function toggleDow(i) {
  _padrao[i] = _padrao[i] && _padrao[i].on ? { on: false } : { on: true };
  document.querySelector(`#dow-row button[data-d="${i}"]`).classList.toggle('p', _padrao[i].on);
}
async function saveFunc(id) {
  const nome = document.getElementById('f-nome').value.trim();
  if (!nome) { toast('Informe o nome', 'warn'); return; }
  const ini = document.getElementById('p-ini').value, fim = document.getElementById('p-fim').value, interv = +document.getElementById('p-interv').value || 0;
  const padrao = _padrao.map(d => d && d.on ? { on: true, ini, fim, interv } : { on: false });
  const cargo = document.getElementById('f-cargo').value.trim();
  const funcs = await getFuncs(State.loja.id);
  if (id) { const f = funcs.find(x => x.id === id); f.nome = nome; f.cargo = cargo; f.padrao = padrao; }
  else funcs.push({ id: 'f' + Date.now().toString(36), nome, cargo, padrao });
  await setFuncs(State.loja.id, funcs);
  closeModal(); renderFunc(); toast(id ? 'Funcionário atualizado' : 'Funcionário cadastrado', 'ok');
}
async function delFunc(id) {
  if (!confirm('Remover este funcionário? Os registros já lançados são mantidos.')) return;
  let funcs = await getFuncs(State.loja.id);
  funcs = funcs.filter(f => f.id !== id);
  await setFuncs(State.loja.id, funcs);
  renderFunc(); toast('Funcionário removido', 'ok');
}

/* ============================================================
   TAB: OCORRÊNCIAS
============================================================ */
/* varre o mês e abre uma ocorrência para cada dia com problema (sem duplicar) */
async function scanOcorrencias() {
  const mk = monthKey(new Date());
  const funcs = await getFuncs(State.loja.id);
  const escMes = await getEsc(State.loja.id, mk);
  const regs = await getRegs(State.loja.id, mk);
  let ocs = await getOcor(State.loja.id);
  const today = todayStr();
  const [Y, M] = mk.split('-').map(Number);
  const days = new Date(Y, M, 0).getDate();
  const temOcor = new Set(ocs.filter(o => o.data).map(o => o.funcId + '|' + o.data));
  let changed = false;
  for (const f of funcs) {
    const ativoNoMes = regs.some(r => r.funcId === f.id && r.data.slice(0, 7) === mk);
    if (!ativoNoMes) continue;
    for (let d = 1; d <= days; d++) {
      const dateStr = `${mk}-${String(d).padStart(2, '0')}`;
      if (dateStr > today) break;
      const temSaida = regs.some(r => r.funcId === f.id && r.data === dateStr && r.tipo === 'saida');
      const avaliavel = dateStr < today || temSaida;
      if (!avaliavel) continue;
      const c = computeDia(f, escMes, regs, dateStr);
      const problema = c.status === 'falta' || (c.status === 'problema' && c.issues.length);
      if (!problema) continue;
      const key = f.id + '|' + dateStr;
      if (temOcor.has(key)) continue;
      ocs.push({ id: 'o' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5),
        funcId: f.id, data: dateStr, auto: true, status: 'aberta',
        tipo: c.issues[0] || 'Pendência de ponto', problemas: c.issues, criadoEm: Date.now() });
      temOcor.add(key); changed = true;
    }
  }
  if (changed) await setOcor(State.loja.id, ocs);
  return ocs;
}
function badgeStatus(s) {
  return s === 'respondida'
    ? '<span class="badge bd-gr"><i class="ti ti-check"></i> Respondida</span>'
    : '<span class="badge bd-rd"><i class="ti ti-alert-triangle"></i> Aberta</span>';
}
async function renderOcor() {
  const funcs = await getFuncs(State.loja.id);
  let ocs;
  try { ocs = await scanOcorrencias(); } catch (e) { ocs = await getOcor(State.loja.id); }
  ocs = ocs.slice().sort((a, b) => (a.status === 'aberta' ? 0 : 1) - (b.status === 'aberta' ? 0 : 1) || (b.criadoEm || 0) - (a.criadoEm || 0));
  const totalAbertas = ocs.filter(o => o.status !== 'respondida').length;
  const ft = State.ocorFiltro;
  const lista = ocs.filter(o =>
    (ft.status === 'todas' || (ft.status === 'aberta' ? o.status !== 'respondida' : o.status === 'respondida')) &&
    (ft.func === 'todos' || o.funcId === ft.func));
  document.getElementById('page').innerHTML = `
    <div class="ph"><div><h2>Ocorrências de ponto</h2><p>${totalAbertas ? `<b style="color:var(--rd)">${totalAbertas} aberta(s)</b> aguardando justificativa.` : 'Tudo justificado.'}</p></div>
      <div class="row"><button class="btn p" onclick="novaOcor()" ${funcs.length ? '' : 'disabled'}><i class="ti ti-file-plus"></i> Nova ocorrência</button></div></div>
    <div class="row" style="gap:10px;margin-bottom:14px">
      <div class="seg">
        <button class="${ft.status === 'todas' ? 'on' : ''}" onclick="setOcorFiltro('status','todas')">Todas</button>
        <button class="${ft.status === 'aberta' ? 'on' : ''}" onclick="setOcorFiltro('status','aberta')">Abertas</button>
        <button class="${ft.status === 'respondida' ? 'on' : ''}" onclick="setOcorFiltro('status','respondida')">Respondidas</button>
      </div>
      <select class="inp" style="width:auto" onchange="setOcorFiltro('func',this.value)">
        <option value="todos" ${ft.func === 'todos' ? 'selected' : ''}>Todos os funcionários</option>
        ${funcs.map(f => `<option value="${f.id}" ${ft.func === f.id ? 'selected' : ''}>${escapeOpt(f.nome)}</option>`).join('')}
      </select>
      <span class="mut" style="font-size:12.5px;align-self:center">${lista.length} ocorrência(s)</span>
    </div>
    <div class="card">
      ${lista.length ? `<table class="tbl"><thead><tr><th>Data</th><th>Funcionário</th><th>Problema</th><th>Status</th><th></th></tr></thead><tbody>
        ${lista.map(o => { const f = funcs.find(x => x.id === o.funcId);
          const probl = (o.problemas && o.problemas.length) ? o.problemas.join(' · ') : (o.motivo || o.tipo || '—');
          return `<tr>
            <td class="mono">${o.data ? o.data.split('-').reverse().join('/') : '—'}</td>
            <td><b>${f ? esc(f.nome) : '—'}</b></td>
            <td class="mut" style="max-width:300px">${esc(probl)}${o.anexo ? ` <i class="ti ti-paperclip" title="${esc(o.anexo.nome)}" style="color:var(--bl)"></i>` : ''}</td>
            <td>${badgeStatus(o.status)}</td>
            <td style="text-align:right;white-space:nowrap">
              ${o.status === 'respondida'
                ? `<button class="btn sm" onclick="responderOcor('${o.id}')"><i class="ti ti-eye"></i> Ver</button>`
                : `<button class="btn sm p" onclick="responderOcor('${o.id}')"><i class="ti ti-message-2-check"></i> Justificar</button>`}
              <button class="btn sm" onclick="printOcor('${o.id}')"><i class="ti ti-printer"></i></button>
              <button class="btn sm dgr" onclick="delOcor('${o.id}')"><i class="ti ti-trash"></i></button>
            </td></tr>`; }).join('')}
      </tbody></table>` : `<div class="empty"><i class="ti ti-checks"></i>${ocs.length ? 'Nenhuma ocorrência com esse filtro.' : 'Nenhuma ocorrência. Quando um ponto ficar fora do previsto, ela aparece aqui sozinha.'}</div>`}
    </div>`;
}
function setOcorFiltro(key, val) { State.ocorFiltro[key] = val; renderOcor(); }
async function responderOcor(id) {
  const ocs = await getOcor(State.loja.id);
  const o = ocs.find(x => x.id === id); if (!o) return;
  const funcs = await getFuncs(State.loja.id);
  const f = funcs.find(x => x.id === o.funcId);
  const probl = (o.problemas && o.problemas.length) ? o.problemas.join(' · ') : (o.motivo || o.tipo || '—');
  openModal(o.status === 'respondida' ? 'Ocorrência respondida' : 'Justificar ocorrência', `
    <div class="grid" style="gap:8px">
      <div class="row" style="justify-content:space-between"><b>${esc(f ? f.nome : '—')}</b><span class="mono mut">${o.data ? o.data.split('-').reverse().join('/') : ''}</span></div>
      <div class="aviso-box" style="background:var(--am-soft);border-color:#f0dcb0;color:#7a4f00;font-size:13px">${esc(probl)}</div>
    </div>
    <div><label class="fl">Tipo de justificativa</label><select id="r-tipo" class="inp">${OCOR_TIPOS.map(t => `<option ${o.tipoJustif === t ? 'selected' : ''}>${t}</option>`).join('')}</select></div>
    <div><label class="fl">Justificativa</label><textarea id="r-just" class="inp" rows="3" placeholder="Ex.: apresentou atestado médico de 1 dia.">${esc(o.justificativa || '')}</textarea></div>
    <div><label class="fl">Anexar documento (atestado, foto ou PDF — opcional)</label><input id="r-file" class="inp" type="file" accept="image/*,application/pdf"></div>
    ${o.anexo ? `<div class="mut" style="font-size:12.5px"><i class="ti ti-paperclip" style="vertical-align:-2px"></i> Anexo: <a href="/api/anexo/${o.anexo.arquivo}?t=${encodeURIComponent(SESS.token)}" target="_blank" style="color:var(--bl)">${esc(o.anexo.nome)}</a></div>` : ''}`,
    [{ lbl: 'Fechar', cls: '', fn: 'closeModal()' },
     { lbl: o.status === 'respondida' ? 'Atualizar' : 'Marcar como respondida', cls: 'g', fn: `salvarResposta('${id}')` }]);
}
async function salvarResposta(id) {
  const just = document.getElementById('r-just').value.trim();
  const tipoJ = document.getElementById('r-tipo').value;
  const fileInput = document.getElementById('r-file');
  if (!just) { toast('Escreva a justificativa', 'warn'); return; }
  try {
    let anexo = null;
    if (fileInput && fileInput.files && fileInput.files[0]) {
      const fd = new FormData(); fd.append('ocorId', id); fd.append('arquivo', fileInput.files[0]);
      const up = await fetch('/api/ocor/anexo', { method: 'POST', headers: { 'x-token': SESS.token }, body: fd }).then(x => x.json());
      if (up.ok) anexo = up.anexo; else throw new Error(up.error || 'falha no anexo');
    }
    const ocs = await getOcor(State.loja.id);
    const o = ocs.find(x => x.id === id);
    if (o) { o.justificativa = just; o.tipoJustif = tipoJ; if (anexo) o.anexo = anexo; o.status = 'respondida'; o.respondidoEm = Date.now(); }
    await setOcor(State.loja.id, ocs);
    closeModal(); renderOcor(); toast('Ocorrência respondida', 'ok');
  } catch (e) { toast('Erro ao responder: ' + e.message, 'err'); }
}
async function novaOcor() {
  const funcs = await getFuncs(State.loja.id);
  openModal('Nova ocorrência', `
    <div><label class="fl">Funcionário</label><select id="o-func" class="inp">${funcs.map(f => `<option value="${f.id}">${escapeOpt(f.nome)}</option>`).join('')}</select></div>
    <div class="row" style="gap:12px">
      <div style="flex:1"><label class="fl">Data</label><input id="o-data" class="inp" type="date" value="${todayStr()}"></div>
      <div style="flex:1"><label class="fl">Tipo</label><select id="o-tipo" class="inp">${OCOR_TIPOS.map(t => `<option>${t}</option>`).join('')}</select></div>
    </div>
    <div><label class="fl">Motivo</label><input id="o-motivo" class="inp" placeholder="Ex.: troca de turno combinada, abono…"></div>
    <div><label class="fl">Observações</label><textarea id="o-obs" class="inp" rows="2" placeholder="Detalhes adicionais"></textarea></div>`,
    [{ lbl: 'Cancelar', cls: '', fn: 'closeModal()' }, { lbl: 'Salvar ocorrência', cls: 'p', fn: 'saveOcor()' }]);
}
async function saveOcor() {
  const o = { id: 'o' + Date.now().toString(36), funcId: document.getElementById('o-func').value,
    data: document.getElementById('o-data').value, tipo: document.getElementById('o-tipo').value,
    motivo: document.getElementById('o-motivo').value.trim(), obs: document.getElementById('o-obs').value.trim(),
    auto: false, status: 'aberta', criadoEm: Date.now() };
  const ocs = await getOcor(State.loja.id); ocs.push(o); await setOcor(State.loja.id, ocs);
  closeModal(); renderOcor(); toast('Ocorrência registrada', 'ok');
}
async function delOcor(id) {
  if (!confirm('Remover esta ocorrência?')) return;
  let ocs = await getOcor(State.loja.id); ocs = ocs.filter(o => o.id !== id); await setOcor(State.loja.id, ocs);
  renderOcor(); toast('Ocorrência removida', 'ok');
}
async function printOcor(id) {
  const funcs = await getFuncs(State.loja.id);
  const o = (await getOcor(State.loja.id)).find(x => x.id === id);
  const f = funcs.find(x => x.id === o.funcId);
  const probl = (o.problemas && o.problemas.length) ? o.problemas.join(' · ') : (o.motivo || o.tipo || '—');
  const w = window.open('', '_blank');
  w.document.write(`<html><head><title>Ocorrência de Ponto</title><meta charset="utf-8">
  <style>body{font-family:Arial,sans-serif;color:#0F1C2E;max-width:720px;margin:30px auto;padding:0 24px}
  h1{font-size:18px;border-bottom:2px solid #2B59D6;padding-bottom:10px}.r{display:flex;gap:24px;margin:10px 0}
  .fld{flex:1}.fld span{display:block;font-size:11px;color:#7A8AA0;text-transform:uppercase;letter-spacing:.05em}
  .fld b{font-size:15px}.box{border:1px solid #E6EAF1;border-radius:8px;padding:12px;margin-top:6px;min-height:46px}
  .st{font-weight:bold}.sign{display:flex;gap:40px;margin-top:60px}.sign div{flex:1;text-align:center;border-top:1px solid #333;padding-top:6px;font-size:12px}</style></head><body>
  <h1>Formulário de Ocorrência de Ponto</h1>
  <div class="r"><div class="fld"><span>Loja</span><b>${esc(State.loja.nome)}</b></div><div class="fld"><span>Data</span><b>${o.data ? o.data.split('-').reverse().join('/') : '—'}</b></div></div>
  <div class="r"><div class="fld"><span>Funcionário</span><b>${esc(f ? f.nome : '—')}</b></div><div class="fld"><span>Cargo</span><b>${esc(f && f.cargo || '—')}</b></div></div>
  <div class="r"><div class="fld"><span>Situação</span><b>${esc(o.tipo || '—')}</b></div><div class="fld"><span>Status</span><b class="st">${o.status === 'respondida' ? 'Respondida' : 'Aberta'}</b></div></div>
  <div><span style="font-size:11px;color:#7A8AA0;text-transform:uppercase">Problema apontado</span><div class="box">${esc(probl)}</div></div>
  <div style="margin-top:14px"><span style="font-size:11px;color:#7A8AA0;text-transform:uppercase">Justificativa${o.tipoJustif ? ' (' + esc(o.tipoJustif) + ')' : ''}</span><div class="box">${esc(o.justificativa || '')}</div></div>
  ${o.anexo ? `<p style="font-size:12px;margin-top:8px">Documento anexado: ${esc(o.anexo.nome)}</p>` : ''}
  <div class="sign"><div>Assinatura do funcionário</div><div>Assinatura do gerente</div></div>
  <p style="text-align:center;color:#7A8AA0;font-size:11px;margin-top:40px">Grupo Shalom · gerado em ${new Date().toLocaleString('pt-BR')}</p>
  <script>window.onload=function(){window.print()}<\/script></body></html>`);
  w.document.close();
}

/* ============================================================
   TAB: RELATÓRIOS
============================================================ */
async function renderRel() {
  const funcs = await getFuncs(State.loja.id);
  document.getElementById('page').innerHTML = `
    <div class="ph"><div><h2>Relatórios</h2><p>Previsto x realizado, faltas e ocorrências.</p></div>
      <div class="row noprint">
        <div class="seg"><button class="${State.repMode !== 'loja' ? 'on' : ''}" onclick="State.repMode='func';renderRel()">Por funcionário</button>
        <button class="${State.repMode === 'loja' ? 'on' : ''}" onclick="State.repMode='loja';renderRel()">Por loja</button></div>
        <button class="btn sm" onclick="shiftRep(-1)"><i class="ti ti-chevron-left"></i></button>
        <div style="font-weight:700;min-width:130px;text-align:center">${capWord(State.repMonth.toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' }))}</div>
        <button class="btn sm" onclick="shiftRep(1)"><i class="ti ti-chevron-right"></i></button>
        <button class="btn sm" onclick="window.print()"><i class="ti ti-printer"></i> Imprimir</button>
      </div></div>
    <div id="rel-body"><div class="card"><div class="empty"><i class="ti ti-loader"></i>Carregando…</div></div></div>`;
  if (State.repMode === 'loja') await relLoja(funcs); else await relFunc(funcs);
}
function shiftRep(n) { State.repMonth = new Date(State.repMonth.getFullYear(), State.repMonth.getMonth() + n, 1); renderRel(); }
function realDoDia(rday) {
  const ent = rday.find(r => r.tipo === 'entrada'), sai = rday.find(r => r.tipo === 'saida');
  if (!ent || !sai) return 0;
  const pa = rday.find(r => r.tipo === 'pausa'), vo = rday.find(r => r.tipo === 'volta');
  let real = (sai.ts - ent.ts) / 60000; if (pa && vo) real -= (vo.ts - pa.ts) / 60000;
  return Math.max(0, Math.round(real));
}
/* resumo de um dia: previsto, trabalhado (sem pausa), extras, status */
function computeDia(func, escMes, regs, dateStr) {
  const p = planoDia(func, escMes, dateStr);
  const rday = regs.filter(r => r.funcId === func.id && r.data === dateStr).sort((a, b) => a.ts - b.ts);
  const ent = rday.find(r => r.tipo === 'entrada'), pausa = rday.find(r => r.tipo === 'pausa'),
        volta = rday.find(r => r.tipo === 'volta'), sai = rday.find(r => r.tipo === 'saida');
  const prev = dur(p), trab = realDoDia(rday);
  const TOL = 5; // minutos de tolerância
  const issues = []; let extra = 0, falta = false, status;
  if (!p.on) {
    status = (ent || sai) ? 'extra' : 'folga';
    if (ent && sai) extra = trab;
  } else if (!ent && !sai) {
    status = 'falta'; falta = true; issues.push('Falta');
  } else {
    if (!ent) issues.push('Sem entrada');
    if (!sai) issues.push('Sem saída');
    // horas a menos (só dá pra medir com entrada e saída)
    if (ent && sai) {
      const def = prev - trab;
      if (def > TOL) issues.push('Horas a menos (' + fmtMin(def) + ')');
      else if (trab - prev > TOL) extra = trab - prev;
    }
    // pausa de refeição
    if ((p.interv || 0) > 0) {
      if (!pausa && !volta) issues.push('Pausa não registrada');
      else if (pausa && !volta) issues.push('Pausa em aberto');
      else if (pausa && volta) {
        const pr = Math.round((volta.ts - pausa.ts) / 60000);
        if (pr < p.interv - TOL) issues.push('Pausa curta (' + fmtMin(pr) + ' de ' + fmtMin(p.interv) + ')');
      }
    }
    status = issues.length ? 'problema' : 'ok';
  }
  const ok = status === 'ok';
  return { p, ent, pausa, volta, sai, prev, trab, extra, falta, issues, ok, status };
}
function renderStatus(c) {
  if (c.status === 'folga') return '<span class="badge bd-gy">Folga</span>';
  if (c.status === 'extra') return '<span class="badge bd-bl">Extra (folga)</span>';
  if (c.ok) return '<span class="badge bd-gr">OK</span>';
  return c.issues.map(i => `<span class="badge ${/^(Falta|Sem )/.test(i) ? 'bd-rd' : 'bd-am'}">${i}</span>`).join(' ');
}
async function relFunc(funcs) {
  if (!funcs.length) { document.getElementById('rel-body').innerHTML = emptyCard('Sem funcionários.'); return; }
  if (!State.repFunc || !funcs.find(f => f.id === State.repFunc)) State.repFunc = funcs[0].id;
  const func = funcs.find(f => f.id === State.repFunc);
  const mk = monthKey(State.repMonth);
  const escMes = await getEsc(State.loja.id, mk);
  const regs = await getRegs(State.loja.id, mk);
  const y = State.repMonth.getFullYear(), m = State.repMonth.getMonth(), days = new Date(y, m + 1, 0).getDate();
  let prevTot = 0, trabTot = 0, extraTot = 0, faltas = 0, rows = '';
  const fh = d => d ? d.hora : '—';
  for (let d = 1; d <= days; d++) {
    const dateStr = `${y}-${String(m + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    const c = computeDia(func, escMes, regs, dateStr);
    prevTot += c.prev; trabTot += c.trab; extraTot += c.extra; if (c.falta) faltas++;
    if (!c.p.on && !c.ent) continue;
    rows += `<tr><td class="mono">${String(d).padStart(2, '0')}/${String(m + 1).padStart(2, '0')} ${DOW[parseYmd(dateStr).getDay()]}</td>
      <td class="mono">${c.p.on ? c.p.ini + '–' + c.p.fim : '—'}</td>
      <td class="mono">${fh(c.ent)}</td><td class="mono mut">${fh(c.pausa)}</td><td class="mono mut">${fh(c.volta)}</td><td class="mono">${fh(c.sai)}</td>
      <td class="mono">${c.trab ? fmtMin(c.trab) : '—'}</td>
      <td class="mono" style="color:${c.extra ? 'var(--bl)' : 'var(--mut)'}">${c.extra ? fmtMin(c.extra) : '—'}</td>
      <td>${renderStatus(c)}</td></tr>`;
  }
  const meta = State.cfg.metaHoras * 60;
  document.getElementById('rel-body').innerHTML = `
    <div class="row noprint" style="margin-bottom:14px;justify-content:space-between">
      <select class="inp" style="width:auto" onchange="State.repFunc=this.value;renderRel()">
        ${funcs.map(f => `<option value="${f.id}" ${f.id === State.repFunc ? 'selected' : ''}>${escapeOpt(f.nome)}</option>`).join('')}</select>
      <button class="btn p sm" onclick="gerarFolhaFunc('${func.id}')"><i class="ti ti-file-text"></i> Folha de ponto (assinatura)</button>
    </div>
    <div class="grid" style="grid-template-columns:repeat(auto-fit,minmax(140px,1fr));margin-bottom:14px">
      ${kpi('Previsto', fmtH(prevTot), prevTot >= meta ? 'gr' : 'am')}
      ${kpi('Trabalhado', fmtH(trabTot), 'ink')}
      ${kpi('Horas extras', fmtH(extraTot), extraTot ? 'bl' : 'mut')}
      ${kpi('Faltas', faltas, faltas ? 'rd' : 'gr')}
    </div>
    <div class="card" style="overflow-x:auto"><div class="cpad" style="border-bottom:1px solid var(--line2)"><b>${esc(func.nome)}</b> <span class="mut">· ${esc(func.cargo || '')}</span></div>
    <table class="tbl"><thead><tr><th>Dia</th><th>Turno</th><th>Entrada</th><th>Pausa</th><th>Retorno</th><th>Saída</th><th>Trab.</th><th>Extra</th><th>Status</th></tr></thead>
    <tbody>${rows || `<tr><td colspan="9" class="empty">Sem registros neste mês.</td></tr>`}</tbody></table></div>`;
}
async function relLoja(funcs) {
  const mk = monthKey(State.repMonth);
  const escMes = await getEsc(State.loja.id, mk);
  const regs = await getRegs(State.loja.id, mk);
  const ocs = await getOcor(State.loja.id);
  const y = State.repMonth.getFullYear(), m = State.repMonth.getMonth(), days = new Date(y, m + 1, 0).getDate();
  const meta = State.cfg.metaHoras * 60;
  let rows = '', totPrev = 0, totTrab = 0, totExtra = 0, totFalt = 0;
  for (const func of funcs) {
    let prev = 0, trab = 0, extra = 0, falt = 0;
    for (let d = 1; d <= days; d++) {
      const dateStr = `${y}-${String(m + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      const c = computeDia(func, escMes, regs, dateStr);
      prev += c.prev; trab += c.trab; extra += c.extra; if (c.falta) falt++;
    }
    const noc = ocs.filter(o => o.funcId === func.id && o.data.startsWith(mk)).length;
    totPrev += prev; totTrab += trab; totExtra += extra; totFalt += falt;
    rows += `<tr><td><div class="row" style="gap:8px"><div class="ava" style="background:${avColor(func.nome)};width:30px;height:30px;border-radius:8px;font-size:11px">${initials(func.nome)}</div><b>${esc(func.nome)}</b></div></td>
      <td class="mono">${fmtH(prev)}</td><td class="mono">${fmtH(trab)}</td>
      <td class="mono" style="color:${extra ? 'var(--bl)' : 'var(--mut)'}">${extra ? fmtH(extra) : '—'}</td>
      <td>${falt ? `<span class="badge bd-rd">${falt}</span>` : '<span class="mut">0</span>'}</td>
      <td>${noc ? `<span class="badge bd-gy">${noc}</span>` : '<span class="mut">0</span>'}</td></tr>`;
  }
  document.getElementById('rel-body').innerHTML = `
    <div class="row noprint" style="margin-bottom:14px;justify-content:flex-end">
      <button class="btn p sm" onclick="gerarFolhaLoja()"><i class="ti ti-files"></i> Folhas de ponto da loja (todos)</button>
    </div>
    <div class="grid" style="grid-template-columns:repeat(auto-fit,minmax(140px,1fr));margin-bottom:14px">
      ${kpi('Funcionários', funcs.length, 'ink')}
      ${kpi('Previsto', fmtH(totPrev), 'gr')}
      ${kpi('Trabalhado', fmtH(totTrab), 'ink')}
      ${kpi('Horas extras', fmtH(totExtra), totExtra ? 'bl' : 'mut')}
      ${kpi('Faltas', totFalt, totFalt ? 'rd' : 'gr')}
    </div>
    <div class="card" style="overflow-x:auto"><div class="cpad" style="border-bottom:1px solid var(--line2)"><b>${esc(State.loja.nome)}</b> <span class="mut">· ${capWord(State.repMonth.toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' }))}</span></div>
    <table class="tbl"><thead><tr><th>Funcionário</th><th>Previsto</th><th>Trabalhado</th><th>Extras</th><th>Faltas</th><th>Ocorr.</th></tr></thead>
    <tbody>${rows || `<tr><td colspan="6" class="empty">Sem funcionários.</td></tr>`}</tbody></table></div>`;
}
function kpi(lbl, val, c) { return `<div class="card cpad"><div class="lbl mut" style="font-size:11px;text-transform:uppercase;letter-spacing:.04em">${lbl}</div><div class="mono" style="font-size:24px;font-weight:700;color:var(--${c})">${val}</div></div>`; }
function emptyCard(t) { return `<div class="card"><div class="empty"><i class="ti ti-mood-empty"></i>${t}</div></div>`; }

/* ---------- Folha de ponto (impressão / PDF com assinatura) ---------- */
const FOLHA_CSS = `@page{size:A4;margin:8mm}
*{box-sizing:border-box}
body{font-family:Arial,Helvetica,sans-serif;color:#0F1C2E;margin:0;font-size:11px}
.fp{margin:0 auto}.fp + .fp{page-break-before:always}
.fhead{display:flex;justify-content:space-between;border-bottom:2px solid #2B59D6;padding-bottom:6px;margin-bottom:7px}
.fhead h1{font-size:15px;margin:0}.sub{font-size:10px;color:#5b6b82;margin-top:1px}
.meta{display:flex;gap:26px;margin:7px 0 8px}.meta span{display:block;font-size:8px;color:#7A8AA0;text-transform:uppercase;letter-spacing:.05em}.meta b{font-size:12px}
.ft{width:100%;border-collapse:collapse}
.ft th{background:#f1f4f9;font-size:8px;text-transform:uppercase;letter-spacing:.02em;color:#5b6b82;padding:3px 5px;border:1px solid #e0e6ef;text-align:left}
.ft td{padding:1.5px 5px;border:1px solid #e9edf3;font-variant-numeric:tabular-nums;line-height:1.15}
.ft tr.folga td{color:#9aa7ba}.ft tr.falta td{background:#fdeceb}.ft td.st{font-size:9px;font-weight:bold}
.ft tfoot td{font-weight:bold;background:#f7f9fc;border:1px solid #e0e6ef;padding:4px 5px}
.sign{display:flex;gap:50px;margin-top:24px}.sign div{flex:1;text-align:center;border-top:1px solid #333;padding-top:5px;font-size:10px}`;

function folhaHTML(func, escMes, regs, monthDate) {
  const y = monthDate.getFullYear(), m = monthDate.getMonth(), days = new Date(y, m + 1, 0).getDate();
  const mesNome = capWord(monthDate.toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' }));
  const hh = d => d ? d.hora : '';
  let prevTot = 0, trabTot = 0, extraTot = 0, faltas = 0, rows = '';
  for (let d = 1; d <= days; d++) {
    const dateStr = `${y}-${String(m + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    const c = computeDia(func, escMes, regs, dateStr);
    prevTot += c.prev; trabTot += c.trab; extraTot += c.extra; if (c.falta) faltas++;
    const obs = c.status === 'folga' ? 'Folga' : c.status === 'extra' ? 'Extra' : c.ok ? '' : c.issues.join(' · ');
    rows += `<tr class="${c.falta ? 'falta' : ''} ${!c.p.on ? 'folga' : ''}">
      <td>${String(d).padStart(2, '0')}/${String(m + 1).padStart(2, '0')}</td><td>${DOW[parseYmd(dateStr).getDay()]}</td>
      <td>${c.p.on ? c.p.ini + '-' + c.p.fim : '—'}</td><td>${hh(c.ent)}</td><td>${hh(c.pausa)}</td><td>${hh(c.volta)}</td><td>${hh(c.sai)}</td>
      <td>${c.trab ? fmtMin(c.trab) : ''}</td><td>${c.extra ? fmtMin(c.extra) : ''}</td><td class="st">${obs}</td></tr>`;
  }
  const saldo = trabTot - prevTot;
  return `<div class="fp">
    <div class="fhead"><div><h1>Folha de Ponto</h1><div class="sub">Grupo Shalom · ${esc(State.loja.nome)}</div></div>
      <div style="text-align:right"><div class="sub">${mesNome}</div></div></div>
    <div class="meta">
      <div><span>Funcionário</span><b>${esc(func.nome)}</b></div>
      <div><span>Cargo</span><b>${esc(func.cargo || '—')}</b></div>
      <div><span>Meta mensal</span><b>${State.cfg.metaHoras}h</b></div></div>
    <table class="ft"><thead><tr><th>Dia</th><th>Sem.</th><th>Turno</th><th>Entrada</th><th>Pausa</th><th>Retorno</th><th>Saída</th><th>Trab.</th><th>Extra</th><th>Obs.</th></tr></thead>
      <tbody>${rows}</tbody>
      <tfoot>
        <tr><td colspan="7">Totais — Trabalhadas / Extras / Faltas</td><td>${fmtH(trabTot)}</td><td>${fmtH(extraTot)}</td><td>${faltas}</td></tr>
        <tr><td colspan="10">Previsto no mês: ${fmtH(prevTot)} &nbsp;·&nbsp; Saldo: ${saldo >= 0 ? '+' : '−'}${fmtH(Math.abs(saldo))} ${saldo >= 0 ? '(crédito)' : '(a compensar)'}</td></tr>
      </tfoot></table>
    <p style="font-size:10px;color:#7A8AA0;margin-top:8px">A pausa de refeição (Pausa → Retorno) não é contada nas horas trabalhadas.</p>
    <div class="sign"><div>Assinatura do funcionário</div><div>Assinatura do gerente</div></div>
  </div>`;
}
function abrirImpressao(corpo) {
  const w = window.open('', '_blank');
  if (!w) { toast('Permita pop-ups no navegador para gerar a folha', 'warn'); return; }
  w.document.write(`<html><head><meta charset="utf-8"><title>Folha de Ponto</title><style>${FOLHA_CSS}</style></head><body>${corpo}<script>window.onload=function(){window.print()}<\/script></body></html>`);
  w.document.close();
}
async function gerarFolhaFunc(funcId) {
  try {
    const funcs = await getFuncs(State.loja.id);
    const func = funcs.find(f => f.id === funcId);
    const mk = monthKey(State.repMonth);
    const escMes = await getEsc(State.loja.id, mk), regs = await getRegs(State.loja.id, mk);
    abrirImpressao(folhaHTML(func, escMes, regs, State.repMonth));
  } catch (e) { toast('Erro ao gerar folha: ' + e.message, 'err'); }
}
async function gerarFolhaLoja() {
  try {
    const funcs = await getFuncs(State.loja.id);
    if (!funcs.length) { toast('Sem funcionários', 'warn'); return; }
    const mk = monthKey(State.repMonth);
    const escMes = await getEsc(State.loja.id, mk), regs = await getRegs(State.loja.id, mk);
    abrirImpressao(funcs.map(f => folhaHTML(f, escMes, regs, State.repMonth)).join(''));
  } catch (e) { toast('Erro ao gerar folhas: ' + e.message, 'err'); }
}

/* ============================================================
   TAB: CONFIG
============================================================ */
async function renderCfg() {
  const c = State.cfg;
  let senhas = { senha: '', senhaFunc: '' };
  try { senhas = await api('GET', '/api/config'); } catch (e) {}
  document.getElementById('page').innerHTML = `
    <div class="ph"><div><h2>Configurações</h2><p>Ajustes gerais e senhas de acesso da loja.</p></div></div>
    <div class="card cpad grid" style="max-width:560px;gap:16px">
      <div class="row" style="gap:12px">
        <div style="flex:1"><label class="fl">Meta de horas / mês</label><input id="c-meta" class="inp" type="number" value="${c.metaHoras}"></div>
        <div style="flex:1"><label class="fl">Tolerância (min)</label><input id="c-tol" class="inp" type="number" value="${c.tolerancia}"></div>
        <div style="flex:1"><label class="fl">Intervalo padrão</label><input id="c-int" class="inp" type="number" value="${c.intervaloPadrao}"></div>
      </div>
      <div style="border-top:1px solid var(--line2);padding-top:14px">
        <h3 style="font-size:14px;margin-bottom:10px"><i class="ti ti-key" style="color:var(--bl);vertical-align:-2px"></i> Senhas de acesso desta loja</h3>
        <div class="row" style="gap:12px">
          <div style="flex:1"><label class="fl">Funcionários (só registra ponto)</label><input id="c-senhaf" class="inp" type="text" value="${esc(senhas.senhaFunc || '')}"></div>
          <div style="flex:1"><label class="fl">Gerente (acesso total)</label><input id="c-senha" class="inp" type="text" value="${esc(senhas.senha || '')}"></div>
        </div>
        <p class="mut" style="font-size:11.5px;margin:8px 0 0">A senha dos funcionários abre apenas a tela de registro. A do gerente dá acesso a escala, relatórios, comunicado e configurações.</p>
      </div>
      <div><button class="btn p" onclick="saveCfg()"><i class="ti ti-device-floppy"></i> Salvar configurações</button></div>
    </div>`;
}
async function saveCfg() {
  const meta = +document.getElementById('c-meta').value || 180;
  const tol = +document.getElementById('c-tol').value || 0;
  const intv = +document.getElementById('c-int').value || 0;
  const senha = document.getElementById('c-senha').value.trim();
  const senhaFunc = document.getElementById('c-senhaf').value.trim();
  try {
    await api('PUT', '/api/config', { metaHoras: meta, tolerancia: tol, intervaloPadrao: intv });
    if (senha || senhaFunc) await api('PUT', '/api/loja/senha', { senha, senhaFunc });
    State.cfg.metaHoras = meta; State.cfg.tolerancia = tol; State.cfg.intervaloPadrao = intv;
    SESS.config = State.cfg; saveSess();
    toast('Configurações salvas', 'ok');
  } catch (e) { toast('Erro ao salvar: ' + e.message, 'err'); }
}

/* ============================================================
   MODAL
============================================================ */
function openModal(title, body, actions) {
  document.getElementById('modal-root').innerHTML = `<div class="ovl" onclick="if(event.target===this)closeModal()">
    <div class="modal"><div class="m-head"><h3>${title}</h3><button class="iconbtn" onclick="closeModal()"><i class="ti ti-x"></i></button></div>
    <div class="m-body">${body}</div>
    <div class="m-foot">${actions.map(a => `<button class="btn ${a.cls}" onclick="${a.fn}">${a.lbl}</button>`).join('')}</div></div></div>`;
}
function closeModal() { document.getElementById('modal-root').innerHTML = ''; }
function noFuncs(msg) {
  document.getElementById('page').innerHTML = `<div class="ph"><div><h2>${TABS.find(t => t.k === State.tab).lbl}</h2></div></div><div class="card"><div class="empty"><i class="ti ti-users"></i>${msg}</div></div>`;
}


/* ============================================================
   TAB: ESCALA 5×2  —  Calendário Mensal
   escala[funcId][YYYY-MM-DD] = { tipo:'t1'|'t2'|'folga', ini, fim }
   Regras:
     - 5 dias trabalhados por semana (Dom–Sáb)
     - Domingo fecha → folga automática (conta como 1 das 2 folgas)
     - Nunca folgar sábado
     - Folgas preferencialmente Seg/Ter
     - Sempre ≥1 T1 e ≥1 T2 cobrindo cada dia
     - Se abre domingo: nunca 2 domingos seguidos para a mesma pessoa
============================================================ */
const E5 = { funcs:[], escala:{}, mes: new Date(), lojaId:'', carregados:new Set() };

const E5_COR = ['#2563EB','#059669','#D97706','#7C3AED','#DC2626','#0891B2','#9333EA','#EA580C','#16A34A','#D946EF'];
const E5_D   = ['Dom','Seg','Ter','Qua','Qui','Sex','Sáb'];
const e5cor  = n => E5_COR[[...n].reduce((a,c)=>a+c.charCodeAt(0),0)%E5_COR.length];
const e5ini  = n => n.trim().split(/\s+/).slice(0,2).map(w=>w[0]).join('').toUpperCase();
const e5ymd  = d => `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
const e5mk   = d => `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}`;

function e5Cfg() {
  const v = id => document.getElementById(id)?.value;
  return {
    domFecha : (v('e5-dom')||'fecha') === 'fecha',
    t1ini    : v('e5-t1i') || '10:00',
    t1fim    : v('e5-t1f') || '19:00',
    t2ini    : v('e5-t2i') || '13:00',
    t2fim    : v('e5-t2f') || '22:00',
    domIni   : v('e5-di')  || '14:00',
    domFim   : v('e5-df')  || '20:00',
  };
}

/* retorna todos os dias do mês como objetos Date */
function e5DiasMes(mes) {
  const y = mes.getFullYear(), m = mes.getMonth();
  const total = new Date(y, m+1, 0).getDate();
  return Array.from({length:total}, (_,i) => new Date(y, m, i+1));
}

function e5CfgSalvar() {
  try { localStorage.setItem('e52_'+E5.lojaId, JSON.stringify(e5Cfg())); } catch(e){}
}
function e5CfgCarregar() {
  try { const s=localStorage.getItem('e52_'+E5.lojaId); if(s) return JSON.parse(s); } catch(e){}
  return null;
}
function e5CfgAplicar(c) {
  if(!c) return;
  const sel = document.getElementById('e5-dom');
  if(sel){ sel.value = c.domFecha?'fecha':'abre'; e5DomToggle(sel); }
  const sv = (id,v)=>{ const el=document.getElementById(id); if(el&&v) el.value=v; };
  sv('e5-t1i',c.t1ini); sv('e5-t1f',c.t1fim);
  sv('e5-t2i',c.t2ini); sv('e5-t2f',c.t2fim);
  sv('e5-di',c.domIni); sv('e5-df',c.domFim);
}
function e5DomToggle(sel) {
  const abre = sel.value==='abre';
  sel.className = 'e5-sel'+(abre?' aberto':'');
  document.getElementById('e5-dom-h').style.display = abre?'':'none';
  e5CfgSalvar();
}

async function renderEscala5x2() {
  if(E5.lojaId !== State.loja.id) {
    E5.funcs=[]; E5.escala={}; E5.carregados=new Set();
    E5.mes = new Date(new Date().getFullYear(), new Date().getMonth(), 1);
  }
  E5.lojaId = State.loja.id;

  /* carrega config salva ANTES de gerar o HTML para já injetar valores corretos */
  const _cfg = e5CfgCarregar() || { domFecha:true, t1ini:'10:00', t1fim:'19:00', t2ini:'13:00', t2fim:'22:00', domIni:'14:00', domFim:'20:00' };
  const _domAbre = !_cfg.domFecha;

  document.getElementById('page').innerHTML = `
  <style>
    .e5w{display:flex;flex-direction:column;gap:14px}
    .e5bar{display:flex;gap:8px;flex-wrap:wrap;align-items:center;padding:14px 16px;background:var(--surface);border-radius:12px;border:1px solid var(--line2)}
    .e5bar h2{margin:0;font-size:16px;font-weight:800;flex:1;min-width:120px}
    .e5cfgr{display:flex;gap:8px;flex-wrap:wrap;align-items:flex-end}
    .e5-sel{border:2px solid #16a34a;border-radius:8px;padding:5px 10px;font-size:13px;font-weight:700;background:#dcfce7;color:#15803d;cursor:pointer}
    .e5-sel.aberto{border-color:#dc2626;background:#fee2e2;color:#b91c1c}
    .e5h{width:70px;border:1px solid var(--line2);border-radius:6px;padding:4px 6px;font-size:12px;background:var(--surface);color:var(--ink)}
    .e5lb{font-size:11px;color:var(--mut);font-weight:600;display:block;margin-bottom:3px}
    /* grade mensal por funcionário */
    .e5-cal-wrap{background:var(--surface);border:1px solid var(--line2);border-radius:12px;overflow-x:auto}
    .e5-cal{border-collapse:collapse;width:100%}
    .e5-cal th{padding:6px 4px;border-bottom:2px solid var(--line2);text-align:center;font-size:10px;font-weight:800;text-transform:uppercase;white-space:nowrap;min-width:36px}
    .e5-cal td{padding:2px;border-bottom:1px solid var(--line2);border-right:1px solid var(--line2);vertical-align:middle}
    .e5-cal td:last-child{border-right:none}
    .e5-cal tr:last-child td{border-bottom:none}
    .e5-cal .th-dom{color:#d97706}
    .e5-cal .th-sab{color:#2563eb}
    .e5-fn-col{min-width:130px;padding:6px 10px!important;border-right:2px solid var(--line2)!important}
    .e5fc{display:flex;align-items:center;gap:7px}
    .e5av{width:28px;height:28px;border-radius:50%;display:flex;align-items:center;justify-content:center;font-size:10px;font-weight:800;color:#fff;flex-shrink:0}
    .e5fn{font-size:11px;font-weight:700;line-height:1.2}
    .e5fi{font-size:9px;color:var(--mut)}
    /* células do calendário */
    .e5c{border-radius:5px;width:34px;height:46px;display:flex;flex-direction:column;justify-content:center;align-items:center;gap:1px;cursor:pointer;transition:.1s;font-size:9px}
    .e5c:hover{opacity:.75}
    .e5c.t1{background:#EFF6FF;border:2px solid #93C5FD;color:#1D4ED8}
    .e5c.t2{background:#F5F3FF;border:2px solid #C4B5FD;color:#6D28D9}
    .e5c.folga{background:#F9FAFB;border:1px dashed #D1D5DB;color:#9CA3AF}
    .e5c.hoje{outline:2px solid var(--bl);outline-offset:1px}
    .e5c .hr{font-weight:700;font-size:9px;line-height:1.1}
    .e5c .tp{font-size:8px;opacity:.7;font-weight:800}
    /* linha de cobertura */
    .e5-cob td{background:var(--surface2);font-size:9px;text-align:center;padding:2px}
    .e5-cob .ok{color:#16a34a;font-weight:800}
    .e5-cob .bad{color:#dc2626;font-weight:800}
    /* stats */
    .e5st{display:flex;gap:10px;flex-wrap:wrap}
    .e5sc{flex:1;min-width:100px;background:var(--surface);border:1px solid var(--line2);border-radius:10px;padding:12px;text-align:center}
    .e5sc .v{font-size:22px;font-weight:800}.e5sc .l{font-size:11px;color:var(--mut);margin-top:2px}
    .e5vl{border-radius:10px;padding:12px 16px;font-size:13px;font-weight:600}
    .e5vl.ok{background:#f0fdf4;border:1px solid #86efac;color:#15803d}
    .e5vl.err{background:#fef2f2;border:1px solid #fca5a5;color:#991b1b}
  </style>
  <div class="e5w">
    <div class="e5bar">
      <h2><i class="ti ti-calendar-month"></i> Escala 5×2</h2>
      <div class="e5cfgr">
        <div>
          <span class="e5lb">Domingo</span>
          <select id="e5-dom" class="${'e5-sel'+(_domAbre?' aberto':'')}" onchange="e5DomToggle(this)">
            <option value="fecha" ${_domAbre?'':'selected'}>✅ Fecha</option>
            <option value="abre"  ${_domAbre?'selected':''}>🔴 Abre</option>
          </select>
        </div>
        <div>
          <span class="e5lb">T1</span>
          <div style="display:flex;gap:3px">
            <input id="e5-t1i" type="time" class="e5h" value="${_cfg.t1ini}" onchange="e5CfgSalvar()">
            <input id="e5-t1f" type="time" class="e5h" value="${_cfg.t1fim}" onchange="e5CfgSalvar()">
          </div>
        </div>
        <div>
          <span class="e5lb">T2</span>
          <div style="display:flex;gap:3px">
            <input id="e5-t2i" type="time" class="e5h" value="${_cfg.t2ini}" onchange="e5CfgSalvar()">
            <input id="e5-t2f" type="time" class="e5h" value="${_cfg.t2fim}" onchange="e5CfgSalvar()">
          </div>
        </div>
        <div id="e5-dom-h" style="display:${_domAbre?'':'none'}">
          <span class="e5lb">Dom. horário</span>
          <div style="display:flex;gap:3px">
            <input id="e5-di" type="time" class="e5h" value="${_cfg.domIni}" onchange="e5CfgSalvar()">
            <input id="e5-df" type="time" class="e5h" value="${_cfg.domFim}" onchange="e5CfgSalvar()">
          </div>
        </div>
      </div>
      <div style="display:flex;gap:6px;flex-wrap:wrap;margin-left:auto;align-items:center">
        <button class="btn sm" onclick="e5NavMes(-1)"><i class="ti ti-chevron-left"></i></button>
        <span id="e5-tit" style="font-weight:700;font-size:14px;min-width:160px;text-align:center"></span>
        <button class="btn sm" onclick="e5NavMes(1)"><i class="ti ti-chevron-right"></i></button>
        <button class="btn sm" onclick="e5Sugestao()"><i class="ti ti-wand"></i> Sugestão</button>
        <button class="btn p sm" id="e5-salvar" disabled onclick="e5Salvar()"><i class="ti ti-device-floppy"></i> Salvar</button>
      </div>
    </div>
    <div class="e5st">
      <div class="e5sc"><div class="v" id="e5s-n">0</div><div class="l">Colaboradores</div></div>
      <div class="e5sc"><div class="v" id="e5s-ok" style="color:#16a34a">0</div><div class="l">Semanas OK</div></div>
      <div class="e5sc"><div class="v" id="e5s-al" style="color:#dc2626">0</div><div class="l">Alertas</div></div>
      <div class="e5sc"><div class="v" id="e5s-he" style="color:#c2410c">0</div><div class="l">Hora extra</div></div>
    </div>
    <div class="e5-cal-wrap"><table class="e5-cal" id="e5-grade"></table></div>
    <div id="e5-vld"></div>
  </div>`;

  if(!E5.funcs.length) {
    try {
      E5.funcs = await getFuncs(State.loja.id);
      E5.funcs.forEach(f => { if(!E5.escala[f.id]) E5.escala[f.id]={}; });
    } catch(e) { toast('Erro ao carregar: '+e.message,'err'); return; }
  }

  await e5CarregarMes();
  e5Grade();
}

async function e5NavMes(dir) {
  E5.mes = new Date(E5.mes.getFullYear(), E5.mes.getMonth()+dir, 1);
  await e5CarregarMes();
  e5Grade();
}

/* lê a escala já salva (mesma da aba Escala) para o mês exibido */
async function e5CarregarMes() {
  const sem = e5Semanas(E5.mes);
  const mks = new Set([e5mk(E5.mes), e5mk(sem[0][0]), e5mk(sem[sem.length-1][6])]);
  for(const mk of mks) await e5CarregarMk(mk);
}
async function e5CarregarMk(mk) {
  if(E5.carregados.has(mk)) return;
  try {
    cacheClear(`escala:${E5.lojaId}:${mk}`);
    const escMes = await getEsc(E5.lojaId, mk);
    const cfg = e5Cfg();
    E5.funcs.forEach(f => {
      if(!E5.escala[f.id]) E5.escala[f.id] = {};
      Object.entries(escMes[f.id] || {}).forEach(([ds, p]) => {
        E5.escala[f.id][ds] = (p && p.on)
          ? { tipo: p.tipo || (p.ini===cfg.t2ini ? 't2' : 't1'), ini:p.ini, fim:p.fim, interv:p.interv }
          : { tipo:'folga' };
      });
    });
    E5.carregados.add(mk);
  } catch(e) { toast('Erro ao carregar escala salva: '+e.message,'err'); }
}

/* ---- RENDER GRADE MENSAL ---- */
function e5Grade() {
  const tit = document.getElementById('e5-tit');
  if(tit) { const s=E5.mes.toLocaleDateString('pt-BR',{month:'long',year:'numeric'}); tit.textContent=s.charAt(0).toUpperCase()+s.slice(1); }

  const gr = document.getElementById('e5-grade');
  if(!gr) return;
  if(!E5.funcs.length) {
    gr.innerHTML = `<tr><td style="padding:30px;text-align:center;color:var(--mut)">Nenhum colaborador cadastrado.</td></tr>`;
    return;
  }

  const dias = e5DiasMes(E5.mes);
  const hj   = e5ymd(new Date());

  /* cabeçalho: nome-col + 1 col por dia */
  const thDias = dias.map(d => {
    const dw = d.getDay();
    const cls = dw===0?'th-dom':dw===6?'th-sab':'';
    const isHj = e5ymd(d)===hj;
    const bg = isHj ? 'background:var(--bl);color:#fff;border-radius:4px;padding:1px 3px' : '';
    return `<th class="${cls}"><div>${E5_D[dw]}</div><div style="${bg}">${d.getDate()}</div></th>`;
  }).join('');

  /* linhas por funcionário */
  const linhas = E5.funcs.map(f => {
    const cor = e5cor(f.nome);
    const ab  = e5ini(f.nome);
    const semOk = e5ValidMes(f.id);
    const cells = dias.map(d => {
      const ds = e5ymd(d);
      const s  = E5.escala[f.id]?.[ds];
      const isHj = ds===hj;
      let cls='folga', html='<span style="font-size:8px;opacity:.6">F</span>';
      if(s?.tipo==='t1'){ cls='t1'; html=`<span class="hr">${s.ini}<br>${s.fim}</span><span class="tp">T1</span>`; }
      else if(s?.tipo==='t2'){ cls='t2'; html=`<span class="hr">${s.ini}<br>${s.fim}</span><span class="tp">T2</span>`; }
      return `<td><div class="e5c ${cls}${isHj?' hoje':''}" onclick="e5Click('${f.id}','${ds}')">${html}</div></td>`;
    }).join('');

    return `<tr>
      <td class="e5-fn-col">
        <div class="e5fc">
          <div class="e5av" style="background:${cor}">${ab}</div>
          <div>
            <div class="e5fn">${f.nome}</div>
            <div class="e5fi">${semOk.erros===0?'✅ Mês OK':'❌ '+semOk.erros+' problema(s)'}</div>
            ${semOk.extras.length?`<div class="e5fi" style="color:#c2410c;font-weight:700">⏰ Hora extra (${semOk.extras.length} sem.)</div>`:''}
          </div>
        </div>
      </td>${cells}</tr>`;
  }).join('');

  /* linha de cobertura */
  const cobCells = dias.map(d => {
    const ds = e5ymd(d);
    const t1 = E5.funcs.filter(f=>E5.escala[f.id]?.[ds]?.tipo==='t1').length;
    const t2 = E5.funcs.filter(f=>E5.escala[f.id]?.[ds]?.tipo==='t2').length;
    return `<td><div class="${t1>=1?'ok':'bad'}">${t1}</div><div style="font-size:8px;opacity:.6">T1</div><div class="${t2>=1?'ok':'bad'}" style="margin-top:1px">${t2}</div><div style="font-size:8px;opacity:.6">T2</div></td>`;
  }).join('');

  gr.innerHTML = `
    <thead><tr><th class="e5-fn-col" style="text-align:left">Colaborador</th>${thDias}</tr></thead>
    <tbody>${linhas}</tbody>
    <tfoot><tr class="e5-cob"><td style="padding:4px 10px;font-size:10px;font-weight:700;color:var(--mut)">Cobertura</td>${cobCells}</tr></tfoot>`;

  e5Stats();
}

/*
  Semanas SEG→DOM que tocam o mês.
  Dezembro/2026: semana 1 = Seg 30/Nov … Dom 6/Dez
*/
function e5Semanas(mes) {
  const y = mes.getFullYear(), m = mes.getMonth();
  const primeiro = new Date(y, m, 1);
  const ultimo   = new Date(y, m+1, 0);
  /* segunda-feira da semana que contém o dia 1 */
  const dow1 = primeiro.getDay(); // 0=dom,1=seg,...
  const diasAteSeg = dow1===0 ? 6 : dow1-1;
  const inicioSem = new Date(primeiro);
  inicioSem.setDate(primeiro.getDate() - diasAteSeg);
  /* domingo da semana que contém o último dia */
  const dowU = ultimo.getDay();
  const diasAteDom = dowU===0 ? 0 : 7-dowU;
  const fimSem = new Date(ultimo);
  fimSem.setDate(ultimo.getDate() + diasAteDom);

  const semanas = [];
  let cur = new Date(inicioSem);
  while(cur <= fimSem) {
    const sem = [];
    for(let i=0;i<7;i++){
      sem.push(new Date(cur));
      cur.setDate(cur.getDate()+1);
    }
    semanas.push(sem); // sem[0]=Seg, sem[6]=Dom
  }
  return semanas;
}

/*
  Valida semana SEG→DOM para um funcionário.
  Conta os 7 dias da semana, inclusive os do mês vizinho que já estiverem salvos.
  - mais de 5 dias trabalhados  -> HORA EXTRA (aviso, não impede salvar)
  - semana completa no mês: sábado de folga ou menos de 5 dias -> erro (impede salvar)
  Domingo com loja fechada não conta.
*/
function e5ValidSemana(funcId, semana) {
  const cfg = e5Cfg();
  const y = E5.mes.getFullYear(), m = E5.mes.getMonth();
  const noMes = d => d.getFullYear()===y && d.getMonth()===m;
  const completa = semana.every(noMes);

  let trab = 0;
  semana.forEach(d => {
    if(d.getDay()===0 && cfg.domFecha) return;
    const s = E5.escala[funcId]?.[e5ymd(d)];
    if(s && s.tipo !== 'folga') trab++;
  });

  const r = { ok:true, extra:false, trab, msg:'' };
  if(trab > 5) { r.extra = true; r.msg = `${trab} dias trabalhados`; }
  if(completa) {
    const ss = E5.escala[funcId]?.[e5ymd(semana[5])];
    if(!ss || ss.tipo==='folga') { r.ok = false; r.msg = 'Sábado sem turno'; }
    else if(trab < 5) { r.ok = false; r.msg = `só ${trab} de 5 dias`; }
  }
  return r;
}

function e5ValidMes(funcId) {
  const cfg = e5Cfg();
  const fmt = d => `${String(d.getDate()).padStart(2,'0')}/${String(d.getMonth()+1).padStart(2,'0')}`;
  let erros = 0;
  const extras = [], problemas = [];
  e5Semanas(E5.mes).forEach(sem => {
    const v = e5ValidSemana(funcId, sem);
    const per = `${fmt(sem[0])} a ${fmt(sem[6])}`;
    if(!v.ok) { erros++; problemas.push(`semana ${per}: ${v.msg}`); }
    if(v.extra) extras.push(`semana ${per}: ${v.trab} dias trabalhados`);
  });

  /* nunca 2 domingos seguidos trabalhados (só se abre domingo) */
  if(!cfg.domFecha) {
    const doms = e5DiasMes(E5.mes).filter(d=>d.getDay()===0);
    for(let i=1; i<doms.length; i++) {
      const s1 = E5.escala[funcId]?.[e5ymd(doms[i-1])];
      const s2 = E5.escala[funcId]?.[e5ymd(doms[i])];
      if(s1 && s1.tipo!=='folga' && s2 && s2.tipo!=='folga') { erros++; problemas.push(`domingos ${fmt(doms[i-1])} e ${fmt(doms[i])} seguidos`); }
    }
  }
  return { erros, extras, problemas };
}

function e5Stats() {
  if(!E5.funcs.length) return;
  const res = E5.funcs.map(f => ({ f, r:e5ValidMes(f.id) }));
  const oks = res.filter(x=>x.r.erros===0).length;
  const totalErros = res.reduce((a,x)=>a+x.r.erros,0);
  const totalExtra = res.reduce((a,x)=>a+x.r.extras.length,0);
  document.getElementById('e5s-n').textContent  = E5.funcs.length;
  document.getElementById('e5s-ok').textContent = oks;
  document.getElementById('e5s-al').textContent = totalErros;
  const he = document.getElementById('e5s-he'); if(he) he.textContent = totalExtra;

  const vd = document.getElementById('e5-vld');
  if(!vd) return;
  let html = '';
  if(totalErros===0) html += `<div class="e5vl ok">✅ Escala do mês válida — pode salvar!</div>`;
  else html += `<div class="e5vl err"><b>⚠️ Corrija antes de salvar</b>${res.filter(x=>x.r.erros).map(x =>
      `<div style="margin-top:5px"><b>${esc(x.f.nome)}</b>: ${x.r.problemas.join('; ')}</div>`).join('')}</div>`;
  if(totalExtra) html += `<div class="e5vl" style="margin-top:8px;background:#fff7ed;border:1px solid #fdba74;color:#9a3412">
      <b>⏰ Hora extra</b> — trabalha mais de 5 dias na semana (Seg a Dom)${res.filter(x=>x.r.extras.length).map(x =>
      `<div style="margin-top:5px"><b>${esc(x.f.nome)}</b>: ${x.r.extras.join('; ')}</div>`).join('')}</div>`;
  vd.innerHTML = html;
  const b = document.getElementById('e5-salvar'); if(b) b.disabled = totalErros>0;
}

/* ---- EDIÇÃO: CLIQUE NA CÉLULA ABRE JANELA (turno, horário e intervalo) ---- */
let _e5Edit = null;
function e5Horario(tipo, d, cfg) {
  if(d.getDay()===0) return { ini:cfg.domIni, fim:cfg.domFim };
  return tipo==='t2' ? { ini:cfg.t2ini, fim:cfg.t2fim } : { ini:cfg.t1ini, fim:cfg.t1fim };
}
function e5Click(funcId, ds) {
  const cfg = e5Cfg();
  const d   = new Date(ds+'T12:00:00');
  if(d.getDay()===0 && cfg.domFecha) { toast('Domingo está como "Fecha". Mude para "Abre" no topo para escalar domingo.','warn'); return; }
  const f = E5.funcs.find(x => x.id===funcId);
  const s = E5.escala[funcId]?.[ds] || { tipo:'folga' };
  _e5Edit = { funcId, ds, tipo:s.tipo };
  const h = s.tipo==='folga' ? e5Horario('t1', d, cfg) : { ini:s.ini, fim:s.fim };
  const interv = s.interv!=null ? s.interv : (State.cfg.intervaloPadrao ?? 60);
  openModal(`${esc(f ? f.nome : '')} · ${d.toLocaleDateString('pt-BR',{weekday:'long',day:'2-digit',month:'long'})}`, `
    <div class="seg" id="e5-seg">
      ${['t1','t2','folga'].map(t => `<button class="${s.tipo===t?'on':''}" onclick="e5SegTipo('${t}')">${t==='folga'?'Folga':t.toUpperCase()}</button>`).join('')}
    </div>
    <div id="e5-campos" class="${s.tipo==='folga'?'hide':''}" style="display:flex;flex-direction:column;gap:13px">
      <div class="row" style="gap:12px">
        <div style="flex:1"><label class="fl">Entrada</label><input id="e5-ini" class="inp" type="time" value="${h.ini}"></div>
        <div style="flex:1"><label class="fl">Saída</label><input id="e5-fim" class="inp" type="time" value="${h.fim}"></div>
      </div>
      <div><label class="fl">Intervalo (min)</label><input id="e5-int" class="inp" type="number" min="0" step="5" value="${interv}"></div>
    </div>`,
    [{ lbl:'Cancelar', cls:'', fn:'closeModal()' }, { lbl:'Aplicar', cls:'p', fn:'e5AplicarDia()' }]);
}
function e5SegTipo(t) {
  if(!_e5Edit) return;
  _e5Edit.tipo = t;
  const ordem = ['t1','t2','folga'];
  document.querySelectorAll('#e5-seg button').forEach((b,i) => b.classList.toggle('on', ordem[i]===t));
  document.getElementById('e5-campos').classList.toggle('hide', t==='folga');
  if(t!=='folga') { // preenche com o horário padrão do turno escolhido
    const h = e5Horario(t, new Date(_e5Edit.ds+'T12:00:00'), e5Cfg());
    document.getElementById('e5-ini').value = h.ini;
    document.getElementById('e5-fim').value = h.fim;
  }
}
function e5AplicarDia() {
  if(!_e5Edit) return;
  const { funcId, ds, tipo } = _e5Edit;
  if(!E5.escala[funcId]) E5.escala[funcId] = {};
  if(tipo==='folga') E5.escala[funcId][ds] = { tipo:'folga' };
  else {
    const ini = document.getElementById('e5-ini').value, fim = document.getElementById('e5-fim').value;
    if(!ini || !fim) { toast('Informe entrada e saída','warn'); return; }
    E5.escala[funcId][ds] = { tipo, ini, fim, interv: +document.getElementById('e5-int').value || 0 };
  }
  _e5Edit = null; closeModal(); e5Grade();
}

/* ---- SUGESTÃO AUTOMÁTICA MENSAL ----
   Regras:
   - 5 dias de trabalho por semana (Seg→Dom), sábado nunca é folga.
   - Cada dia (Seg–Sáb, e domingo se abre) com pelo menos 1 T1 e 1 T2.
   - Domingo aberto: cada um trabalha domingo sim, domingo não (nunca 2 seguidos),
     metade de cada turno por domingo.
   - Folgas espalhadas na semana (não concentra todo mundo na segunda).
   - O plano de cada semana depende só da data da segunda-feira, então a semana que
     atravessa a virada do mês sai igual nos dois meses (sem 6–7 dias seguidos).
*/
function e5Sugestao() {
  if(!E5.funcs.length) { toast('Sem colaboradores','warn'); return; }
  const cfg = e5Cfg();
  const y = E5.mes.getFullYear(), m = E5.mes.getMonth();
  const noMes = d => d.getFullYear()===y && d.getMonth()===m;

  /* já existe escala no mês? pede confirmação antes de sobrescrever */
  const temAlgo = E5.funcs.some(f => e5DiasMes(E5.mes).some(d => {
    const s = E5.escala[f.id]?.[e5ymd(d)]; return s && s.tipo!=='folga';
  }));
  if(temAlgo && typeof confirm==='function' && !confirm('Substituir a escala atual deste mês pela sugestão?')) return;

  /* turno fixo por posição + índice dentro do turno */
  const turno = {}, pos = {};
  const grupos = { t1:[], t2:[] };
  E5.funcs.forEach((f,i) => { const t = i%2===0 ? 't1' : 't2'; turno[f.id]=t; pos[f.id]=grupos[t].length; grupos[t].push(f); });

  const slot = (f, d) => {
    const t = turno[f.id];
    if(d.getDay()===0) return { tipo:t, ini:cfg.domIni, fim:cfg.domFim };
    return t==='t2' ? { tipo:'t2', ini:cfg.t2ini, fim:cfg.t2fim } : { tipo:'t1', ini:cfg.t1ini, fim:cfg.t1fim };
  };
  /* número absoluto da semana (estável entre meses) */
  const numSemana = seg => Math.round(Date.UTC(seg.getFullYear(), seg.getMonth(), seg.getDate()) / (7*86400000));

  const alertas = new Set();

  e5Semanas(E5.mes).forEach(semana => {
    const seg = semana[0], dom = semana[6];
    const w = numSemana(seg);
    const plano = {}; // funcId -> [7 slots] (calculado para a semana inteira)

    /* domingo: alterna dentro de cada turno */
    const trabDom = {};
    E5.funcs.forEach(f => {
      trabDom[f.id] = !cfg.domFecha && ((w + pos[f.id]) % 2 === 0);
    });
    if(!cfg.domFecha) ['t1','t2'].forEach(t => {
      if(grupos[t].length && !grupos[t].some(f=>trabDom[f.id])) { trabDom[grupos[t][0].id] = true; alertas.add('domingo'); }
    });

    /* todos trabalham Seg–Sáb; domingo conforme acima */
    E5.funcs.forEach(f => {
      plano[f.id] = semana.map((d,i) => i<6 ? slot(f,d) : (trabDom[f.id] ? slot(f,d) : { tipo:'folga' }));
    });

    /* folgas em Seg–Sex: escolhe o dia com menos folgas do mesmo turno, mantendo cobertura */
    const folgasDia = { t1:[0,0,0,0,0], t2:[0,0,0,0,0] };
    ['t1','t2'].forEach(t => {
      const tamanho = grupos[t].length;
      grupos[t].forEach(f => {
        const nFolgas = trabDom[f.id] ? 2 : 1;
        for(let k=0; k<nFolgas; k++) {
          const inicio = (w + pos[f.id]*2 + k*3) % 5; // rotação semanal
          let melhor = -1;
          for(let j=0; j<5; j++) {
            const i = (inicio + j) % 5;
            if(plano[f.id][i].tipo==='folga') continue;
            if(tamanho - folgasDia[t][i] - 1 < 1) continue;            // deixaria o turno sem ninguém
            if(melhor<0 || folgasDia[t][i] < folgasDia[t][melhor]) melhor = i;
          }
          if(melhor<0) { // sem como manter cobertura: folga mesmo assim e avisa
            alertas.add('cobertura');
            for(let j=0;j<5;j++){ const i=(inicio+j)%5; if(plano[f.id][i].tipo!=='folga'){ melhor=i; break; } }
          }
          plano[f.id][melhor] = { tipo:'folga' };
          folgasDia[t][melhor]++;
        }
      });
    });

    /* grava só os dias deste mês (domingo fechado é sempre folga) */
    E5.funcs.forEach(f => {
      if(!E5.escala[f.id]) E5.escala[f.id] = {};
      semana.forEach((d,i) => {
        if(!noMes(d)) return;
        E5.escala[f.id][e5ymd(d)] = (i===6 && cfg.domFecha) ? { tipo:'folga' } : plano[f.id][i];
      });
    });
  });

  e5Grade();
  if(alertas.size) {
    const msgs = [];
    if(alertas.has('cobertura')) msgs.push('poucos colaboradores para cobrir T1 e T2 todos os dias');
    if(alertas.has('domingo'))   msgs.push('alguém precisou trabalhar 2 domingos seguidos');
    toast('Sugestão gerada, mas: '+msgs.join('; ')+'. Ajuste manualmente.','warn');
  } else toast('Sugestão gerada!','ok');
}

/* ---- SALVAR: grava na escala oficial (aba Escala e registro de ponto usam ela) ---- */
async function e5Salvar() {
  const mk = e5mk(E5.mes);
  const intervPadrao = State.cfg.intervaloPadrao ?? 60;
  const btn = document.getElementById('e5-salvar'); if(btn) btn.disabled = true;
  try {
    cacheClear(`escala:${E5.lojaId}:${mk}`);
    const escMes = { ...(await getEsc(E5.lojaId, mk)) }; // mantém quem não está na 5x2
    E5.funcs.forEach(f => {
      const dias = { ...(escMes[f.id] || {}) };
      e5DiasMes(E5.mes).forEach(d => {
        const ds = e5ymd(d);
        const s  = E5.escala[f.id]?.[ds];
        dias[ds] = (!s || s.tipo==='folga') ? { on:false }
          : { on:true, ini:s.ini, fim:s.fim, interv: s.interv!=null ? s.interv : intervPadrao, tipo:s.tipo };
      });
      escMes[f.id] = dias;
    });
    await setEsc(E5.lojaId, mk, escMes);
    E5.carregados.add(mk);
    toast('Escala salva! Já vale na aba Escala e no registro de ponto.','ok');
  } catch(e) {
    toast('Erro ao salvar: '+e.message,'err');
    if(btn) btn.disabled = false;
  }
}


/* ============================================================
   BOOT
============================================================ */
bootLogin();
tickClocks();
if (SESS && SESS.token) enterApp();
