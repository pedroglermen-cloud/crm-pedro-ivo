/* ==========================================================================
   05-PROSPECCOES.JS — Módulo Completo de Prospecções de Campo (BemaSoft CRM)
   Inclui:
   - Metadados estruturados [META:...] compatíveis com Supabase (sem quebrar schema)
   - Qualificação em 1 clique (Resultado, Interesse, Segmento, PDVs, Dor, Retorno)
   - Alerta de duplicidade ao vivo e no salvamento
   - Conversão direta para Lead reaproveitando retorno, segmento, interesse e notas
   - Renderização da tabela, KPIs, filtros rápidos, CSV, exclusão e Ficha 360º
   ========================================================================== */

const PROSP_META_PREFIX = '[META:';
let currentProspQuickFilter = 'todos';

function escapeHtmlSafe(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function normalizeTextKey(v) {
  return String(v || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
}

function normalizePhoneDigits(v) {
  return String(v || '').replace(/\D/g, '');
}

function getProspeccoesList() {
  if (Array.isArray(window.allProspeccoes)) return window.allProspeccoes;
  if (typeof allProspeccoes !== 'undefined' && Array.isArray(allProspeccoes)) return allProspeccoes;
  return [];
}

function getLeadsList() {
  if (Array.isArray(window.allLeads)) return window.allLeads;
  if (typeof allLeads !== 'undefined' && Array.isArray(allLeads)) return allLeads;
  return [];
}

function getContadoresList() {
  if (Array.isArray(window.allContadores)) return window.allContadores;
  if (typeof allContadores !== 'undefined' && Array.isArray(allContadores)) return allContadores;
  return [];
}

function getTodayIsoDate() {
  const today = new Date();
  return `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
}

function parseProspMeta(rawObs) {
  const txt = String(rawObs || '');
  const match = txt.match(/^\[META:(.*?)\]\s*(?:\r?\n)?([\s\S]*)$/);
  const meta = {
    resultado: 'Falou com decisor',
    interesse: 'Morno',
    segmento: '',
    pdvs: '',
    dor: '',
    retorno: ''
  };
  if (!match) return { meta, notes: txt };

  match[1].split('|').forEach(pair => {
    const idx = pair.indexOf('=');
    if (idx === -1) return;
    const k = pair.slice(0, idx).trim().toLowerCase();
    const v = pair.slice(idx + 1).trim();
    if (k in meta) meta[k] = v;
  });

  return { meta, notes: (match[2] || '').trim() };
}

function composeProspObservacao(meta, notes) {
  const cleanNotes = String(notes || '').trim();
  const safeMeta = meta || {};
  const parts = [
    `resultado=${safeMeta.resultado || 'Falou com decisor'}`,
    `interesse=${safeMeta.interesse || 'Morno'}`
  ];
  if (safeMeta.segmento) parts.push(`segmento=${safeMeta.segmento}`);
  if (safeMeta.pdvs) parts.push(`pdvs=${safeMeta.pdvs}`);
  if (safeMeta.dor) parts.push(`dor=${safeMeta.dor}`);
  if (safeMeta.retorno) parts.push(`retorno=${safeMeta.retorno}`);

  const header = `${PROSP_META_PREFIX}${parts.join('|')}]`;
  return cleanNotes ? `${header}\n${cleanNotes}` : header;
}

function findPossibleDuplicateProsp(nomeEmpresa, telefone, ignoreId = null) {
  const keyNome = normalizeTextKey(nomeEmpresa);
  const keyTel = normalizePhoneDigits(telefone);
  const list = getProspeccoesList();

  const foundProsp = list.find(p => {
    if (!p || (ignoreId && String(p.id) === String(ignoreId))) return false;
    const pNome = normalizeTextKey(p.nome_empresa);
    const pTel = normalizePhoneDigits(p.telefone);
    const sameNome = keyNome.length >= 4 && pNome === keyNome;
    const sameTel = keyTel.length >= 8 && pTel && pTel === keyTel;
    return sameNome || sameTel;
  });
  if (foundProsp) return foundProsp;

  const leads = getLeadsList();
  const foundLead = leads.find(l => {
    if (!l) return false;
    const lNome = normalizeTextKey(l.empresa || l.nome_empresa);
    const lTel = normalizePhoneDigits(l.telefone || l.celular);
    const sameNome = keyNome.length >= 4 && lNome === keyNome;
    const sameTel = keyTel.length >= 8 && lTel && lTel === keyTel;
    return sameNome || sameTel;
  });

  if (foundLead) {
    return {
      id: foundLead.id,
      nome_empresa: foundLead.empresa || foundLead.nome_empresa || 'Lead existente',
      data_visita: foundLead.created_at || foundLead.data_cadastro || '',
      cidade: foundLead.cidade || 'Base de Leads'
    };
  }
  return null;
}

function selectProspInteresse(val, btnEl) {
  const target = val || 'Morno';
  const hid = document.getElementById('p_interesse');
  if (hid) hid.value = target;
  document.querySelectorAll('#pInteresseChips .prosp-choice-chip').forEach(b => {
    b.classList.toggle('active', b.dataset.val === target || b === btnEl);
  });
}

function selectProspPdvs(val, btnEl) {
  const hid = document.getElementById('p_pdvs');
  const current = hid ? hid.value : '';
  const next = current === val ? '' : (val || '');
  if (hid) hid.value = next;
  document.querySelectorAll('#pPdvsChips .prosp-choice-chip').forEach(b => {
    b.classList.toggle('active', Boolean(next) && (b.dataset.val === next || b === btnEl));
  });
}

function setProspRetornoDays(days) {
  const hid = document.getElementById('p_retorno_data');
  const inp = document.getElementById('p_retorno_input');
  if (!days) {
    if (hid) hid.value = '';
    if (inp) inp.value = '';
    return;
  }
  const d = new Date();
  d.setDate(d.getDate() + Number(days));
  const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  if (hid) hid.value = iso;
  if (inp) inp.value = iso;
}

function checkProspLiveDuplicate() {
  const box = document.getElementById('prospDupAlert');
  if (!box) return;
  const id = document.getElementById('prospId')?.value || null;
  const nome = document.getElementById('p_nome_empresa')?.value || '';
  const tel = document.getElementById('p_telefone')?.value || '';
  const dup = findPossibleDuplicateProsp(nome, tel, id);
  if (dup) {
    box.style.display = 'flex';
    const dt = dup.data_visita && typeof fmtBR === 'function' ? fmtBR(dup.data_visita) : '';
    box.innerHTML = `⚠️ Já existe registro semelhante: <strong>${escapeHtmlSafe(dup.nome_empresa)}</strong>${dt ? ` (${escapeHtmlSafe(dt)}` : ''}${dup.cidade ? `${dt ? ' • ' : ' ('}${escapeHtmlSafe(dup.cidade)}` : ''}${dt || dup.cidade ? ')' : ''}.`;
  } else {
    box.style.display = 'none';
    box.innerHTML = '';
  }
}

function openProspModalWhatsApp() {
  const tel = document.getElementById('p_telefone')?.value || '';
  const contato = document.getElementById('p_contato')?.value || '';
  if (!normalizePhoneDigits(tel)) {
    if (typeof notify === 'function') notify('Informe um telefone válido para abrir o WhatsApp.', 'info');
    return;
  }
  if (typeof openWhatsApp === 'function') {
    openWhatsApp(tel, contato);
  }
}

function populateContadorSelects() {
  const selects = document.querySelectorAll('.contador-select-dinamico, .contador-select-dinamico-filtro');
  const contadores = getContadoresList();
  selects.forEach(sel => {
    const prev = sel.value;
    const isFilter = sel.classList.contains('contador-select-dinamico-filtro');
    const defaultLabel = isFilter ? 'Contador: Todos' : 'Nenhum / Direto';
    sel.innerHTML = '';
    const firstOpt = document.createElement('option');
    firstOpt.value = '';
    firstOpt.textContent = defaultLabel;
    sel.appendChild(firstOpt);

    contadores.forEach(c => {
      const opt = document.createElement('option');
      opt.value = c.id;
      opt.textContent = c.escritorio ? `${c.nome} (${c.escritorio})` : c.nome;
      sel.appendChild(opt);
    });
    if (prev) sel.value = prev;
  });
}

function syncProspCityDatalist() {
  const dl = document.getElementById('prospCityDatalist');
  if (!dl) return;
  const cities = new Set();
  getProspeccoesList().forEach(p => {
    if (p && p.cidade) cities.add(String(p.cidade).trim());
  });
  dl.innerHTML = Array.from(cities)
    .filter(Boolean)
    .sort((a, b) => a.localeCompare(b, 'pt-BR'))
    .map(c => `<option value="${escapeHtmlSafe(c)}"></option>`)
    .join('');
}

function isProspConverted(p) {
  if (!p) return false;
  if (p.lead_id || p.convertido_lead_id) return true;
  if (String(p.status || '').toUpperCase() === 'CONVERTIDA') return true;
  const leads = getLeadsList();
  return leads.some(l => l && (
    String(l.prospeccao_id || '') === String(p.id) ||
    String(l.origem_prospeccao_id || '') === String(p.id)
  ));
}

function getContadorNameById(id) {
  if (!id) return '—';
  const c = getContadoresList().find(item => String(item.id) === String(id));
  if (!c) return '—';
  return c.escritorio || c.nome || '—';
}

function setProspQuickFilter(filterKey, btnEl) {
  currentProspQuickFilter = filterKey || 'todos';
  document.querySelectorAll('#prospQuickPills .quick-filter-pill').forEach(b => {
    b.classList.toggle('active', b === btnEl || b.dataset.pqf === currentProspQuickFilter);
  });
  renderProspeccoesTable();
}

function clearProspeccoesFilters() {
  currentProspQuickFilter = 'todos';
  ['pBusca', 'pCidade', 'pContadorFilter', 'pStatusConv', 'pDataIni', 'pDataFim'].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.value = '';
  });
  document.querySelectorAll('#prospQuickPills .quick-filter-pill').forEach(b => {
    b.classList.toggle('active', b.dataset.pqf === 'todos');
  });
  renderProspeccoesTable();
}

function updateProspeccoesQuickCounts() {
  const list = getProspeccoesList();
  const todayIso = getTodayIsoDate();
  const sevenDaysAgo = new Date();
  sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);
  const cutoffIso = `${sevenDaysAgo.getFullYear()}-${String(sevenDaysAgo.getMonth() + 1).padStart(2, '0')}-${String(sevenDaysAgo.getDate()).padStart(2, '0')}`;

  let pendentes = 0;
  let convertidas = 0;
  let contador = 0;
  let hoje = 0;
  let antigas = 0;

  list.forEach(p => {
    if (!p) return;
    const conv = isProspConverted(p);
    if (conv) convertidas++;
    else pendentes++;
    if (p.contador_id) contador++;
    const dt = String(p.data_visita || '').slice(0, 10);
    if (dt === todayIso) hoje++;
    if (!conv && dt && dt <= cutoffIso) antigas++;
  });

  const setTxt = (id, val) => {
    const el = document.getElementById(id);
    if (el) el.textContent = String(val);
  };

  setTxt('pqfCountTodos', list.length);
  setTxt('pqfCountPendentes', pendentes);
  setTxt('pqfCountConvertidas', convertidas);
  setTxt('pqfCountContador', contador);
  setTxt('pqfCountHoje', hoje);
  setTxt('pqfCountAntigas', antigas);
  setTxt('navTotalProsp', list.length);
}

function renderProspeccoesSummaryKpis() {
  const box = document.getElementById('prospSummaryKpis');
  if (!box) return;
  const list = getProspeccoesList();
  const total = list.length;
  const convertidas = list.filter(isProspConverted).length;
  const pendentes = total - convertidas;
  const viaContador = list.filter(p => p && p.contador_id).length;
  const taxa = total > 0 ? ((convertidas / total) * 100).toFixed(1) : '0.0';

  box.innerHTML = `
    <div class="kpi-card">
      <div class="kpi-head"><span class="kpi-title">Total de Visitas</span><span>🚶</span></div>
      <div class="kpi-val">${total}</div>
      <div class="kpi-sub">${viaContador} via contador parceiro</div>
    </div>
    <div class="kpi-card amber">
      <div class="kpi-head"><span class="kpi-title">Aguardando Conversão</span><span>⏳</span></div>
      <div class="kpi-val">${pendentes}</div>
      <div class="kpi-sub">Prontas para virar Lead</div>
    </div>
    <div class="kpi-card green">
      <div class="kpi-head"><span class="kpi-title">Convertidas em Leads</span><span>✅</span></div>
      <div class="kpi-val">${convertidas}</div>
      <div class="kpi-sub">No funil comercial</div>
    </div>
    <div class="kpi-card purple">
      <div class="kpi-head"><span class="kpi-title">Taxa de Conversão</span><span>🎯</span></div>
      <div class="kpi-val">${taxa}%</div>
      <div class="kpi-sub">Visita → Lead</div>
    </div>
  `;
}

function getFilteredProspeccoes() {
  const list = getProspeccoesList().slice();
  const busca = normalizeTextKey(document.getElementById('pBusca')?.value || '');
  const cidade = normalizeTextKey(document.getElementById('pCidade')?.value || '');
  const contadorId = document.getElementById('pContadorFilter')?.value || '';
  const statusConv = document.getElementById('pStatusConv')?.value || '';
  const dataIni = document.getElementById('pDataIni')?.value || '';
  const dataFim = document.getElementById('pDataFim')?.value || '';
  const todayIso = getTodayIsoDate();

  const sevenDaysAgo = new Date();
  sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);
  const cutoffIso = `${sevenDaysAgo.getFullYear()}-${String(sevenDaysAgo.getMonth() + 1).padStart(2, '0')}-${String(sevenDaysAgo.getDate()).padStart(2, '0')}`;

  return list
    .filter(p => {
      if (!p) return false;
      const conv = isProspConverted(p);
      const dt = String(p.data_visita || '').slice(0, 10);

      if (currentProspQuickFilter === 'pendentes' && conv) return false;
      if (currentProspQuickFilter === 'convertidas' && !conv) return false;
      if (currentProspQuickFilter === 'contador' && !p.contador_id) return false;
      if (currentProspQuickFilter === 'hoje' && dt !== todayIso) return false;
      if (currentProspQuickFilter === 'antigas' && (conv || !dt || dt > cutoffIso)) return false;

      if (statusConv === 'PENDENTE' && conv) return false;
      if (statusConv === 'CONVERTIDA' && !conv) return false;
      if (contadorId && String(p.contador_id || '') !== String(contadorId)) return false;
      if (cidade && !normalizeTextKey(p.cidade).includes(cidade)) return false;
      if (dataIni && dt && dt < dataIni) return false;
      if (dataFim && dt && dt > dataFim) return false;

      if (busca) {
        const hay = normalizeTextKey([
          p.nome_empresa,
          p.contato,
          p.telefone,
          p.endereco,
          p.cidade,
          p.observacao
        ].join(' '));
        if (!hay.includes(busca)) return false;
      }
      return true;
    })
    .sort((a, b) => String(b.data_visita || '').localeCompare(String(a.data_visita || '')));
}

function renderProspeccoesTable() {
  populateContadorSelects();
  syncProspCityDatalist();
  updateProspeccoesQuickCounts();
  renderProspeccoesSummaryKpis();

  const tbody = document.getElementById('prospTableBody');
  const indicator = document.getElementById('prospCountIndicator');
  const filtered = getFilteredProspeccoes();

  if (indicator) {
    indicator.textContent = `${filtered.length} visita(s)`;
  }

  if (!tbody) return;

  if (!filtered.length) {
    tbody.innerHTML = `
      <tr>
        <td colspan="8" style="text-align:center;padding:26px;color:var(--text-secondary);">
          Nenhuma visita de prospecção encontrada para os filtros atuais.
        </td>
      </tr>
    `;
    return;
  }

  tbody.innerHTML = filtered.map(p => {
    const conv = isProspConverted(p);
    const { meta, notes } = parseProspMeta(p.observacao);
    const badges = getProspeccaoSummaryBadges(p.observacao);
    const dtFmt = p.data_visita && typeof fmtBR === 'function' ? fmtBR(p.data_visita) : (p.data_visita || '—');
    const contadorNome = getContadorNameById(p.contador_id);
    const telDigits = normalizePhoneDigits(p.telefone);

    return `
      <tr>
        <td style="white-space:nowrap;font-weight:700;">${escapeHtmlSafe(dtFmt)}</td>
        <td>
          <div style="font-weight:800;color:var(--text-primary);cursor:pointer;" onclick="openProspeccao360Modal('${escapeHtmlSafe(p.id)}')">
            ${escapeHtmlSafe(p.nome_empresa || 'Sem nome')}
          </div>
          <div style="font-size:12px;color:var(--text-secondary);">${escapeHtmlSafe(p.contato || '—')}</div>
        </td>
        <td style="white-space:nowrap;">${escapeHtmlSafe(p.telefone || '—')}</td>
        <td>${escapeHtmlSafe(p.cidade || '—')}</td>
        <td>${escapeHtmlSafe(contadorNome)}</td>
        <td style="max-width:290px;">
          <div style="display:flex;flex-wrap:wrap;gap:4px;margin-bottom:4px;">
            ${badges.slice(0, 3).map(b => `<span class="badge" style="font-size:10.5px;">${escapeHtmlSafe(b)}</span>`).join('')}
          </div>
          ${notes ? `<div style="font-size:12px;color:var(--text-secondary);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;" title="${escapeHtmlSafe(notes)}">${escapeHtmlSafe(notes)}</div>` : (meta.dor ? `<div style="font-size:11.5px;color:var(--text-secondary);">Dor: ${escapeHtmlSafe(meta.dor)}</div>` : '')}
        </td>
        <td>
          ${conv
            ? `<span class="badge" style="background:rgba(16,185,129,0.16);color:#059669;border:1px solid rgba(16,185,129,0.35);">✅ Convertida</span>`
            : `<span class="badge" style="background:rgba(245,158,11,0.16);color:#D97706;border:1px solid rgba(245,158,11,0.35);">⏳ Pendente</span>`
          }
        </td>
        <td style="white-space:nowrap;">
          <div style="display:flex;gap:4px;flex-wrap:wrap;">
            <button type="button" class="btn btn-outline btn-sm" title="Ficha 360º" onclick="openProspeccao360Modal('${escapeHtmlSafe(p.id)}')">👁️</button>
            <button type="button" class="btn btn-outline btn-sm" title="Editar" onclick="openProspeccaoModal('${escapeHtmlSafe(p.id)}')">✏️</button>
            ${telDigits ? `<button type="button" class="btn btn-success btn-sm" title="WhatsApp" onclick="openWhatsApp('${escapeHtmlSafe(p.telefone)}','${escapeHtmlSafe(p.contato || '')}')">💬</button>` : ''}
            ${!conv ? `<button type="button" class="btn btn-primary btn-sm" title="Converter em Lead" onclick="convertProspeccaoToLead('${escapeHtmlSafe(p.id)}')">🚀</button>` : ''}
            <button type="button" class="btn btn-outline btn-sm" style="color:#EF4444;" title="Excluir" onclick="deleteProspeccao('${escapeHtmlSafe(p.id)}')">🗑️</button>
          </div>
        </td>
      </tr>
    `;
  }).join('');
}

function renderProspeccoes() {
  renderProspeccoesTable();
}

function openProspeccaoModal(id = null) {
  populateContadorSelects();
  syncProspCityDatalist();
  const modal = document.getElementById('prospeccaoModal');
  const form = document.getElementById('prospeccaoForm');
  if (!modal || !form) return;

  form.reset();
  document.getElementById('prospId').value = '';
  document.getElementById('prospModalTitle').textContent = '🚶 Nova Visita de Prospecção';
  selectProspInteresse('Morno');
  selectProspPdvs('');
  setProspRetornoDays(0);

  const isoToday = getTodayIsoDate();
  const dataEl = document.getElementById('p_data_visita');
  if (dataEl) dataEl.value = isoToday;

  if (id) {
    const p = getProspeccoesList().find(item => String(item.id) === String(id));
    if (p) {
      document.getElementById('prospModalTitle').textContent = '✏️ Editar Visita de Prospecção';
      document.getElementById('prospId').value = p.id;
      if (dataEl) dataEl.value = (p.data_visita || isoToday).slice(0, 10);
      document.getElementById('p_contato').value = p.contato || '';
      document.getElementById('p_nome_empresa').value = p.nome_empresa || '';
      document.getElementById('p_telefone').value = p.telefone || '';
      document.getElementById('p_cidade').value = p.cidade || '';
      document.getElementById('p_endereco').value = p.endereco || '';
      if (document.getElementById('p_contador_id')) {
        document.getElementById('p_contador_id').value = p.contador_id || '';
      }

      const { meta, notes } = parseProspMeta(p.observacao);
      if (document.getElementById('p_resultado')) {
        document.getElementById('p_resultado').value = meta.resultado || 'Falou com decisor';
      }
      if (document.getElementById('p_segmento')) {
        document.getElementById('p_segmento').value = meta.segmento || '';
      }
      if (document.getElementById('p_dor')) {
        document.getElementById('p_dor').value = meta.dor || '';
      }
      selectProspInteresse(meta.interesse || 'Morno');
      if (meta.pdvs) {
        const hidPdvs = document.getElementById('p_pdvs');
        if (hidPdvs) hidPdvs.value = '';
        selectProspPdvs(meta.pdvs);
      }
      const hidRet = document.getElementById('p_retorno_data');
      const inpRet = document.getElementById('p_retorno_input');
      if (hidRet) hidRet.value = meta.retorno || '';
      if (inpRet) inpRet.value = meta.retorno || '';
      document.getElementById('p_observacao').value = notes;
    }
  }

  checkProspLiveDuplicate();
  modal.classList.add('open');
}

function closeProspeccaoModal() {
  const modal = document.getElementById('prospeccaoModal');
  if (modal) modal.classList.remove('open');
}

function collectProspPayloadFromForm() {
  const id = document.getElementById('prospId')?.value || null;
  const meta = {
    resultado: document.getElementById('p_resultado')?.value || 'Falou com decisor',
    interesse: document.getElementById('p_interesse')?.value || 'Morno',
    segmento: (document.getElementById('p_segmento')?.value || '').trim(),
    pdvs: (document.getElementById('p_pdvs')?.value || '').trim(),
    dor: document.getElementById('p_dor')?.value || '',
    retorno: (document.getElementById('p_retorno_input')?.value || document.getElementById('p_retorno_data')?.value || '').trim()
  };
  const notes = document.getElementById('p_observacao')?.value || '';
  const observacao = composeProspObservacao(meta, notes);

  const payload = {
    data_visita: document.getElementById('p_data_visita')?.value,
    contato: (document.getElementById('p_contato')?.value || '').trim(),
    nome_empresa: (document.getElementById('p_nome_empresa')?.value || '').trim(),
    telefone: (document.getElementById('p_telefone')?.value || '').trim(),
    cidade: (document.getElementById('p_cidade')?.value || '').trim(),
    endereco: (document.getElementById('p_endereco')?.value || '').trim() || null,
    contador_id: document.getElementById('p_contador_id')?.value || null,
    observacao: observacao || null
  };

  return { id, payload, meta, notes };
}

async function saveProspeccao(event, options = {}) {
  if (event && typeof event.preventDefault === 'function') event.preventDefault();
  const { id, payload, meta, notes } = collectProspPayloadFromForm();

  if (!payload.data_visita || !payload.contato || !payload.nome_empresa || !payload.telefone || !payload.cidade) {
    if (typeof notify === 'function') notify('Preencha todos os campos obrigatórios (*).', 'error');
    return null;
  }

  if (!options.skipDuplicateCheck) {
    const dup = findPossibleDuplicateProsp(payload.nome_empresa, payload.telefone, id);
    if (dup) {
      const ok = confirm(`Já existe registro semelhante (${dup.nome_empresa}). Deseja salvar mesmo assim?`);
      if (!ok) return null;
    }
  }

  const btn = document.getElementById('btnSaveProsp');
  if (btn) btn.disabled = true;

  try {
    let savedRecord = null;
    const sb = window.sbClient || (typeof sbClient !== 'undefined' ? sbClient : null);
    if (sb) {
      if (id) {
        const { data, error } = await sb
          .from('prospeccoes')
          .update(payload)
          .eq('id', id)
          .select()
          .single();
        if (error) throw error;
        savedRecord = data;
      } else {
        const { data, error } = await sb
          .from('prospeccoes')
          .insert([payload])
          .select()
          .single();
        if (error) throw error;
        savedRecord = data;
      }
    } else {
      savedRecord = Object.assign({ id: id || `local_${Date.now()}` }, payload);
    }

    if (typeof loadAllData === 'function') {
      await loadAllData();
    } else if (typeof loadData === 'function') {
      await loadData();
    } else {
      renderProspeccoesTable();
    }

    if (!options.keepModalOpen) {
      closeProspeccaoModal();
    }
    if (typeof notify === 'function') {
      notify(id ? 'Prospecção atualizada!' : 'Visita de prospecção salva!', 'success');
    }
    return { record: savedRecord, meta, notes };
  } catch (err) {
    console.error('Erro ao salvar prospecção:', err);
    if (typeof notify === 'function') notify(`Erro ao salvar: ${err.message || err}`, 'error');
    return null;
  } finally {
    if (btn) btn.disabled = false;
  }
}

async function deleteProspeccao(id) {
  const p = getProspeccoesList().find(item => String(item.id) === String(id));
  const label = p?.nome_empresa || 'esta visita';
  if (!confirm(`Excluir a prospecção "${label}"?`)) return;

  try {
    const sb = window.sbClient || (typeof sbClient !== 'undefined' ? sbClient : null);
    if (sb) {
      const { error } = await sb.from('prospeccoes').delete().eq('id', id);
      if (error) throw error;
    }
    if (typeof loadAllData === 'function') await loadAllData();
    else if (typeof loadData === 'function') await loadData();
    else renderProspeccoesTable();
    if (typeof notify === 'function') notify('Prospecção excluída.', 'success');
  } catch (err) {
    console.error('Erro ao excluir prospecção:', err);
    if (typeof notify === 'function') notify(`Erro ao excluir: ${err.message || err}`, 'error');
  }
}

async function saveProspeccaoAndConvert() {
  const result = await saveProspeccao(null, { keepModalOpen: false });
  if (result && result.record && result.record.id) {
    await convertProspeccaoToLead(result.record.id);
  }
}

async function convertProspeccaoToLead(prospId) {
  const p = getProspeccoesList().find(item => String(item.id) === String(prospId));
  if (!p) return;

  const { meta, notes } = parseProspMeta(p.observacao);

  if (typeof openLeadModal === 'function') {
    openLeadModal(null);
  }

  const setVal = (elId, val) => {
    const el = document.getElementById(elId);
    if (el && val !== undefined && val !== null) el.value = val;
  };

  setVal('sourceProspeccaoId', p.id);
  setVal('f_empresa', p.nome_empresa || '');
  setVal('f_nome_lead', p.contato || '');
  setVal('f_telefone', p.telefone || '');
  setVal('f_whatsapp', p.telefone || '');
  setVal('f_cidade', p.cidade || '');
  setVal('f_endereco', p.endereco || '');
  setVal('f_origem', p.contador_id ? 'Contador' : 'Prospecção');
  setVal('f_status', 'Novo');
  setVal('f_proximo_contato', meta.retorno || '');
  if (p.contador_id) setVal('f_contador_id', p.contador_id);

  const tags = ['PROSPECÇÃO'];
  if (meta.segmento) tags.push(meta.segmento.toUpperCase());
  if (meta.interesse) tags.push(meta.interesse.toUpperCase());
  setVal('f_etiquetas', tags.join(', '));

  const obsParts = [];
  if (meta.resultado) obsParts.push(`Resultado da visita: ${meta.resultado}`);
  if (meta.pdvs) obsParts.push(`Porte: ${meta.pdvs} PDVs`);
  if (meta.dor) obsParts.push(`Dor/Sistema: ${meta.dor}`);
  if (notes) obsParts.push(notes);
  setVal('f_observacoes', obsParts.join(' | '));

  if (typeof notify === 'function') {
    notify('Dados da prospecção carregados no novo Lead!', 'info');
  }
}

function getProspeccaoSummaryBadges(rawObs) {
  const { meta } = parseProspMeta(rawObs);
  const iconMap = {
    Quente: '🔥',
    Morno: '🌤️',
    Frio: '❄️',
    Nenhum: '⛔'
  };
  const icon = iconMap[meta.interesse] || '🌤️';
  const badges = [
    `${icon} ${meta.interesse || 'Morno'}`,
    `📌 ${meta.resultado || 'Falou com decisor'}`
  ];
  if (meta.segmento) badges.push(`🏷️ ${meta.segmento}`);
  if (meta.pdvs) badges.push(`🖥️ ${meta.pdvs} PDVs`);
  if (meta.retorno) badges.push(`⏰ Retorno ${typeof fmtBR === 'function' ? fmtBR(meta.retorno) : meta.retorno}`);
  return badges;
}

function openProspeccao360Modal(id) {
  const p = getProspeccoesList().find(item => String(item.id) === String(id));
  const modal = document.getElementById('prospeccao360Modal');
  const title = document.getElementById('p360HeaderTitle');
  const actions = document.getElementById('p360HeaderActions');
  const body = document.getElementById('p360Body');
  if (!p || !modal || !body) return;

  const { meta, notes } = parseProspMeta(p.observacao);
  const badges = getProspeccaoSummaryBadges(p.observacao);
  const conv = isProspConverted(p);
  const dtFmt = p.data_visita && typeof fmtBR === 'function' ? fmtBR(p.data_visita) : (p.data_visita || '—');

  if (title) title.textContent = `Ficha 360º — ${p.nome_empresa || 'Prospecção'}`;
  if (actions) {
    actions.innerHTML = `
      ${!conv ? `<button type="button" class="btn btn-success btn-sm" onclick="closeProspeccao360Modal(); convertProspeccaoToLead('${escapeHtmlSafe(p.id)}');">🚀 Gerar Lead</button>` : ''}
      <button type="button" class="btn btn-primary btn-sm" onclick="closeProspeccao360Modal(); openProspeccaoModal('${escapeHtmlSafe(p.id)}');">✏️ Editar</button>
      <button type="button" class="btn btn-outline btn-sm" onclick="closeProspeccao360Modal()">✕</button>
    `;
  }

  body.innerHTML = `
    <div style="display:flex;flex-wrap:wrap;gap:6px;margin-bottom:14px;">
      ${badges.map(b => `<span class="badge">${escapeHtmlSafe(b)}</span>`).join('')}
      <span class="badge">${conv ? '✅ Convertida em Lead' : '⏳ Aguardando Conversão'}</span>
    </div>
    <div class="form-section-card">
      <div class="form-section-title">📍 Dados da Visita</div>
      <div class="form-grid" style="grid-template-columns:repeat(3,1fr);">
        <div><small style="color:var(--text-secondary);">Data</small><div style="font-weight:700;">${escapeHtmlSafe(dtFmt)}</div></div>
        <div><small style="color:var(--text-secondary);">Contato</small><div style="font-weight:700;">${escapeHtmlSafe(p.contato || '—')}</div></div>
        <div><small style="color:var(--text-secondary);">Telefone</small><div style="font-weight:700;">${escapeHtmlSafe(p.telefone || '—')}</div></div>
        <div><small style="color:var(--text-secondary);">Cidade</small><div style="font-weight:700;">${escapeHtmlSafe(p.cidade || '—')}</div></div>
        <div><small style="color:var(--text-secondary);">Contador</small><div style="font-weight:700;">${escapeHtmlSafe(getContadorNameById(p.contador_id))}</div></div>
        <div><small style="color:var(--text-secondary);">Dor / Sistema</small><div style="font-weight:700;">${escapeHtmlSafe(meta.dor || '—')}</div></div>
        <div style="grid-column:1/-1;"><small style="color:var(--text-secondary);">Endereço</small><div style="font-weight:700;">${escapeHtmlSafe(p.endereco || '—')}</div></div>
      </div>
    </div>
    <div class="form-section-card" style="margin-bottom:0;">
      <div class="form-section-title">📝 Observações</div>
      <div style="white-space:pre-wrap;font-size:13px;line-height:1.5;">${escapeHtmlSafe(notes || 'Sem observações adicionais.')}</div>
    </div>
  `;

  modal.classList.add('open');
}

function closeProspeccao360Modal() {
  const modal = document.getElementById('prospeccao360Modal');
  if (modal) modal.classList.remove('open');
}

function exportProspeccoesCSV() {
  const rows = getFilteredProspeccoes();
  const headers = ['Data', 'Empresa', 'Contato', 'Telefone', 'Cidade', 'Contador', 'Interesse', 'Resultado', 'Segmento', 'PDVs', 'Retorno', 'Status', 'Observacao'];
  const lines = [headers.join(';')];

  rows.forEach(p => {
    const { meta, notes } = parseProspMeta(p.observacao);
    const vals = [
      p.data_visita || '',
      p.nome_empresa || '',
      p.contato || '',
      p.telefone || '',
      p.cidade || '',
      getContadorNameById(p.contador_id),
      meta.interesse || '',
      meta.resultado || '',
      meta.segmento || '',
      meta.pdvs || '',
      meta.retorno || '',
      isProspConverted(p) ? 'Convertida' : 'Pendente',
      notes.replace(/\r?\n/g, ' ')
    ].map(v => `"${String(v).replace(/"/g, '""')}"`);
    lines.push(vals.join(';'));
  });

  const blob = new Blob(['\uFEFF' + lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `prospeccoes_${getTodayIsoDate()}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}