/* ==========================================================================
   VISITAS DE PROSPECÇÃO & CONVERSÃO PARA LEAD (v20261221prosp2)
   Melhorias: chips rápidos, normalização de cidade, idade da visita,
   proteção contra duplo clique, aviso de duplicidade, salvar e gerar lead.
   ========================================================================== */

let prospQuickFilter = 'todos';

function normalizeCityName(val) {
  const raw = String(val || '').trim();
  if (!raw) return '';
  return raw
    .replace(/\s*\/\s*[A-Za-z]{2}$/i, '')
    .replace(/\s+/g, ' ')
    .toLowerCase()
    .replace(/(^|\s|-)\S/g, l => l.toUpperCase());
}

function escapeJsStr(val) {
  return String(val ?? '')
    .replace(/\\/g, '\\\\')
    .replace(/'/g, "\\'")
    .replace(/"/g, '&quot;')
    .replace(/\r?\n/g, ' ');
}

function escapeHtmlSafe(val) {
  return String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function getDaysSinceVisit(dateStr) {
  if (!dateStr) return 0;
  const d = new Date(`${dateStr}T12:00:00`);
  const now = new Date();
  now.setHours(12, 0, 0, 0);
  const diff = Math.floor((now - d) / 86400000);
  return Math.max(0, diff);
}

function syncProspeccaoCityDatalist() {
  const dl = document.getElementById('prospCityDatalist');
  if (!dl) return;
  const set = new Set(['Mineiros', 'Jataí']);
  (allProspeccoes || []).forEach(p => {
    const c = normalizeCityName(p.cidade);
    if (c) set.add(c);
  });
  (allLeads || []).forEach(l => {
    const c = normalizeCityName(l.cidade);
    if (c) set.add(c);
  });
  dl.innerHTML = Array.from(set).sort((a, b) => a.localeCompare(b, 'pt-BR'))
    .map(c => `<option value="${escapeHtmlSafe(c)}"></option>`).join('');
}

function setProspQuickFilter(filter, btnEl) {
  prospQuickFilter = filter || 'todos';
  document.querySelectorAll('#prospQuickPills .quick-filter-pill').forEach(b => b.classList.remove('active'));
  if (btnEl) btnEl.classList.add('active');
  renderProspeccoesTable();
}

function getFilteredProspeccoes() {
  const q = (document.getElementById('pBusca')?.value || '').trim().toLowerCase();
  const qDigits = typeof normalizeSearchDigits === 'function' ? normalizeSearchDigits(q) : q.replace(/\D/g, '');
  const cid = (document.getElementById('pCidade')?.value || '').trim().toLowerCase();
  const cntId = document.getElementById('pContadorFilter')?.value || '';
  const stConv = document.getElementById('pStatusConv')?.value || '';
  const di = document.getElementById('pDataIni')?.value || '';
  const df = document.getElementById('pDataFim')?.value || '';
  const today = typeof todayStr === 'function' ? todayStr() : new Date().toISOString().slice(0, 10);

  return (allProspeccoes || []).filter(p => {
    const isConv = Boolean(p.convertido_lead_id);
    const days = getDaysSinceVisit(p.data_visita);

    if (prospQuickFilter === 'pendentes' && isConv) return false;
    if (prospQuickFilter === 'convertidas' && !isConv) return false;
    if (prospQuickFilter === 'contador' && !p.contador_id) return false;
    if (prospQuickFilter === 'hoje' && (p.data_visita || '') !== today) return false;
    if (prospQuickFilter === 'antigas' && (isConv || days < 7)) return false;

    if (cid && !(p.cidade || '').toLowerCase().includes(cid)) return false;
    if (cntId && String(p.contador_id || '') !== String(cntId)) return false;
    if (stConv === 'PENDENTE' && isConv) return false;
    if (stConv === 'CONVERTIDA' && !isConv) return false;
    if (di && (p.data_visita || '') < di) return false;
    if (df && (p.data_visita || '') > df) return false;

    if (q) {
      const cntName = getContadorNameById(p.contador_id) || '';
      const textMatch = [p.nome_empresa, p.contato, p.cidade, p.endereco, p.observacao, cntName]
        .some(v => String(v || '').toLowerCase().includes(q));
      const phoneMatch = qDigits.length >= 2 && (typeof normalizeSearchDigits === 'function'
        ? normalizeSearchDigits(p.telefone)
        : String(p.telefone || '').replace(/\D/g, '')).includes(qDigits);
      if (!textMatch && !phoneMatch) return false;
    }
    return true;
  });
}

function clearProspeccoesFilters() {
  if (document.getElementById('pBusca')) document.getElementById('pBusca').value = '';
  if (document.getElementById('pCidade')) document.getElementById('pCidade').value = '';
  if (document.getElementById('pContadorFilter')) document.getElementById('pContadorFilter').value = '';
  if (document.getElementById('pStatusConv')) document.getElementById('pStatusConv').value = '';
  if (document.getElementById('pDataIni')) document.getElementById('pDataIni').value = '';
  if (document.getElementById('pDataFim')) document.getElementById('pDataFim').value = '';
  prospQuickFilter = 'todos';
  document.querySelectorAll('#prospQuickPills .quick-filter-pill').forEach(b => {
    b.classList.toggle('active', b.dataset.pqf === 'todos');
  });
  renderProspeccoesTable();
}

function updateProspQuickCounts() {
  const list = allProspeccoes || [];
  const today = typeof todayStr === 'function' ? todayStr() : new Date().toISOString().slice(0, 10);
  const counts = {
    todos: list.length,
    pendentes: list.filter(p => !p.convertido_lead_id).length,
    convertidas: list.filter(p => Boolean(p.convertido_lead_id)).length,
    contador: list.filter(p => Boolean(p.contador_id)).length,
    hoje: list.filter(p => (p.data_visita || '') === today).length,
    antigas: list.filter(p => !p.convertido_lead_id && getDaysSinceVisit(p.data_visita) >= 7).length
  };
  const set = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v; };
  set('pqfCountTodos', counts.todos);
  set('pqfCountPendentes', counts.pendentes);
  set('pqfCountConvertidas', counts.convertidas);
  set('pqfCountContador', counts.contador);
  set('pqfCountHoje', counts.hoje);
  set('pqfCountAntigas', counts.antigas);
}

function renderProspeccoesTable() {
  syncProspeccaoCityDatalist();
  updateProspQuickCounts();

  const totalVisitas = (allProspeccoes || []).length;
  const convertidas = (allProspeccoes || []).filter(p => Boolean(p.convertido_lead_id)).length;
  const pendentes = totalVisitas - convertidas;
  const taxaConv = totalVisitas > 0 ? ((convertidas / totalVisitas) * 100).toFixed(1) : '0.0';

  const kpiEl = document.getElementById('prospSummaryKpis');
  if (kpiEl) {
    kpiEl.innerHTML = `
      <div class="kpi-card cyber-glow"><div class="kpi-head"><span class="kpi-title">Total de Visitas</span><span>🚶</span></div><div class="kpi-val">${totalVisitas}</div><div class="kpi-sub">Prospecções registradas</div></div>
      <div class="kpi-card amber cyber-glow"><div class="kpi-head"><span class="kpi-title">Aguardando Conversão</span><span>⏳</span></div><div class="kpi-val">${pendentes}</div><div class="kpi-sub">Prontas para virar Lead</div></div>
      <div class="kpi-card green cyber-glow"><div class="kpi-head"><span class="kpi-title">Convertidas em Lead</span><span>🚀</span></div><div class="kpi-val">${convertidas}</div><div class="kpi-sub">Enviadas para o funil</div></div>
      <div class="kpi-card purple cyber-glow"><div class="kpi-head"><span class="kpi-title">Conversão Visita → Lead</span><span>🎯</span></div><div class="kpi-val">${taxaConv}%</div><div class="kpi-sub">Aproveitamento de campo</div></div>
    `;
  }

  const filtered = getFilteredProspeccoes();
  const cntInd = document.getElementById('prospCountIndicator');
  if (cntInd) cntInd.textContent = `${filtered.length} visita(s) exibida(s)`;

  const tbody = document.getElementById('prospTableBody');
  if (!tbody) return;

  tbody.innerHTML = filtered.length ? filtered.map(p => {
    const isConv = Boolean(p.convertido_lead_id);
    const linkedLead = isConv ? (allLeads || []).find(l => l.id === p.convertido_lead_id) : null;
    const cntName = getContadorNameById(p.contador_id);
    const days = getDaysSinceVisit(p.data_visita);
    const ageClass = days >= 14 ? 'danger' : (days >= 7 ? 'warn' : 'ok');
    const ageBadge = !isConv ? `<span class="urgency-pill ${ageClass}" style="margin-top:4px;">${days === 0 ? 'Hoje' : `há ${days}d`}</span>` : '';

    const statusBadge = isConv
      ? `<span class="badge st-Fechado" style="cursor:pointer;" title="Abrir Ficha do Lead" onclick="${linkedLead ? `openClientProfile(${linkedLead.id})` : ''}">✅ Lead #${p.convertido_lead_id}</span>`
      : `<span class="badge st-Negociando">⏳ Em Prospecção</span>${ageBadge}`;

    const safeTelJs = escapeJsStr(p.telefone || '');
    const safeContatoJs = escapeJsStr(p.contato || '');

    return `
      <tr class="prosp-row-clickable ${isConv ? 'prosp-row-convertida' : 'prosp-row-pendente'}" onclick="handleProspRowClick(event, ${p.id})" title="Clique na linha para abrir a Ficha 360º">
        <td style="white-space:nowrap;"><strong>${fmtBR(p.data_visita)}</strong></td>
        <td>
          <div class="lead-client-cell">
            <div class="lead-avatar">${getInitials(p.nome_empresa || p.contato)}</div>
            <div>
              <strong>${escapeHtmlSafe(p.nome_empresa)}</strong><br>
              <small style="color:var(--text-secondary)">👤 ${escapeHtmlSafe(p.contato)}</small>
              ${p.endereco ? `<br><small class="prosp-addr-sub">📍 ${escapeHtmlSafe(p.endereco)}</small>` : ''}
            </div>
          </div>
        </td>
        <td style="white-space:nowrap;">
          <div>${escapeHtmlSafe(p.telefone || '—')}</div>
          ${p.telefone ? `<button type="button" class="prosp-whats-inline" onclick="openWhatsApp('${safeTelJs}','${safeContatoJs}')">💬 WhatsApp</button>` : ''}
        </td>
        <td><strong>${escapeHtmlSafe(normalizeCityName(p.cidade) || '—')}</strong></td>
        <td>${cntName ? `<span class="tag-pill">🧮 ${escapeHtmlSafe(cntName)}</span>` : '<span style="color:var(--text-muted)">Direto</span>'}</td>
        <td style="max-width:240px;">${p.observacao ? escapeHtmlSafe(p.observacao) : '<span style="color:var(--text-muted)">—</span>'}</td>
        <td>${statusBadge}</td>
        <td style="white-space:nowrap;">
          <div class="prosp-actions-group">
            ${!isConv
              ? `<button type="button" class="btn btn-primary btn-sm" title="Gerar Lead a partir desta prospecção" onclick="convertProspeccaoToLead(${p.id})">🚀 Gerar Lead</button>`
              : `<button type="button" class="btn btn-outline btn-sm" title="Ver Lead Gerado" onclick="${linkedLead ? `openClientProfile(${linkedLead.id})` : `notify('Lead #${p.convertido_lead_id} não encontrado na lista ativa.','info')`}">👁️ Ver Lead</button>`
            }
            <button type="button" class="btn btn-outline btn-sm" title="Editar Visita" onclick="openProspeccaoModal(${p.id})">✏️</button>
            <button type="button" class="btn btn-danger btn-sm" title="Excluir Visita" onclick="deleteProspeccao(${p.id})">🗑️</button>
          </div>
        </td>
      </tr>
    `;
  }).join('') : '<tr><td colspan="8" style="text-align:center;color:var(--text-secondary);padding:20px;">Nenhuma visita de prospecção encontrada.</td></tr>';
}

function openProspeccaoModal(id = null) {
  syncProspeccaoCityDatalist();
  document.getElementById('prospeccaoForm').reset();
  document.getElementById('prospId').value = '';
  document.getElementById('p_data_visita').value = todayStr();
  document.getElementById('p_contador_id').value = '';
  document.getElementById('prospModalTitle').textContent = '🚶 Nova Visita de Prospecção';
  const btnAndLead = document.getElementById('btnSaveProspAndLead');
  if (btnAndLead) btnAndLead.style.display = id ? 'none' : 'inline-flex';

  if (id) {
    const p = allProspeccoes.find(x => x.id === id);
    if (p) {
      document.getElementById('prospModalTitle').textContent = `✏️ Editar Visita — ${p.nome_empresa}`;
      document.getElementById('prospId').value = p.id;
      document.getElementById('p_data_visita').value = p.data_visita || todayStr();
      document.getElementById('p_contato').value = p.contato || '';
      document.getElementById('p_nome_empresa').value = p.nome_empresa || '';
      document.getElementById('p_telefone').value = p.telefone || '';
      document.getElementById('p_cidade').value = normalizeCityName(p.cidade || '');
      document.getElementById('p_contador_id').value = p.contador_id || '';
      document.getElementById('p_endereco').value = p.endereco || '';
      document.getElementById('p_observacao').value = p.observacao || '';
    }
  }
  document.getElementById('prospeccaoModal').classList.add('open');
}

function closeProspeccaoModal() {
  document.getElementById('prospeccaoModal').classList.remove('open');
}

function findPossibleDuplicateProsp(nomeEmpresa, telefone, ignoreId = null) {
  const digits = String(telefone || '').replace(/\D/g, '');
  const empNorm = String(nomeEmpresa || '').trim().toLowerCase();
  const dupProsp = (allProspeccoes || []).find(p => {
    if (ignoreId && Number(p.id) === Number(ignoreId)) return false;
    const pDigits = String(p.telefone || '').replace(/\D/g, '');
    const sameTel = digits.length >= 8 && pDigits.endsWith(digits.slice(-8));
    const sameName = empNorm.length >= 4 && String(p.nome_empresa || '').trim().toLowerCase() === empNorm;
    return sameTel || sameName;
  });
  return dupProsp || null;
}

async function saveProspeccao(e, convertAfter = false) {
  if (e && typeof e.preventDefault === 'function') e.preventDefault();
  const btnSave = document.getElementById('btnSaveProsp');
  const btnLead = document.getElementById('btnSaveProspAndLead');
  if (btnSave) btnSave.disabled = true;
  if (btnLead) btnLead.disabled = true;

  try {
    const id = document.getElementById('prospId').value;
    const nomeEmpresa = document.getElementById('p_nome_empresa').value.trim();
    const telefone = document.getElementById('p_telefone').value.trim();

    const dup = findPossibleDuplicateProsp(nomeEmpresa, telefone, id || null);
    if (dup) {
      const ok = confirm(`Possível visita duplicada encontrada: "${dup.nome_empresa}" (${fmtBR(dup.data_visita)}). Deseja salvar mesmo assim?`);
      if (!ok) return;
    }

    const payload = {
      user_id: currentUser.id,
      data_visita: document.getElementById('p_data_visita').value || todayStr(),
      contato: document.getElementById('p_contato').value.trim(),
      nome_empresa: nomeEmpresa,
      telefone,
      cidade: normalizeCityName(document.getElementById('p_cidade').value),
      contador_id: Number(document.getElementById('p_contador_id')?.value) || null,
      endereco: document.getElementById('p_endereco').value.trim() || null,
      observacao: document.getElementById('p_observacao').value.trim() || null
    };

    let savedId = id ? Number(id) : null;
    if (id) {
      const { error } = await sbClient.from('prospeccoes').update(payload).eq('id', Number(id));
      if (error) return notify('Erro ao atualizar prospecção: ' + error.message, 'error', 6000);
      notify('Visita de prospecção atualizada!', 'success');
    } else {
      const { data, error } = await sbClient.from('prospeccoes').insert(payload).select('id').single();
      if (error) return notify('Erro ao salvar prospecção: ' + error.message, 'error', 6000);
      savedId = data?.id || null;
      notify('Visita de prospecção registrada com sucesso!', 'success');
    }

    closeProspeccaoModal();
    await loadData();
    if (convertAfter && savedId) convertProspeccaoToLead(savedId);
  } finally {
    if (btnSave) btnSave.disabled = false;
    if (btnLead) btnLead.disabled = false;
  }
}

async function saveProspeccaoAndConvert() {
  const form = document.getElementById('prospeccaoForm');
  if (form && !form.reportValidity()) return;
  await saveProspeccao(null, true);
}

async function deleteProspeccao(id) {
  if (!confirm('Deseja realmente excluir este registro de prospecção?')) return;
  const { error } = await sbClient.from('prospeccoes').delete().eq('id', id);
  if (error) return notify('Erro ao excluir prospecção: ' + error.message, 'error');
  notify('Prospecção excluída.', 'info');
  await loadData();
}

function convertProspeccaoToLead(prospId) {
  const p = allProspeccoes.find(x => x.id === prospId);
  if (!p) return;

  openLeadModal(null, 1);

  document.getElementById('sourceProspeccaoId').value = p.id;
  document.getElementById('modalTitle').textContent = `🚀 Gerar Lead — ${p.nome_empresa}`;
  document.getElementById('modalSubTitle').textContent = `Dados importados da visita de prospecção (${fmtBR(p.data_visita)}). Complete os demais dados comerciais.`;

  document.getElementById('f_data_cadastro').value = p.data_visita || todayStr();
  document.getElementById('f_nome_lead').value = p.contato || '';
  document.getElementById('f_empresa').value = p.nome_empresa || '';
  document.getElementById('f_telefone').value = p.telefone || '';
  document.getElementById('f_whatsapp').value = p.telefone || '';
  document.getElementById('f_cidade').value = normalizeCityName(p.cidade || '');
  document.getElementById('f_endereco').value = p.endereco || '';
  document.getElementById('f_observacoes').value = p.observacao || '';
  document.getElementById('f_origem').value = p.contador_id ? 'Contador' : 'Prospecção';
  document.getElementById('f_contador_id').value = p.contador_id || '';

  notify('Dados da prospecção carregados! Complete as informações do Lead e clique em Salvar.', 'info', 4500);
}

function exportProspeccoesCSV() {
  const headers = ['Data_Visita','Contato','Nome_Empresa','Telefone','Cidade','Contador_Indicador','Endereco','Observacao','Status_Conversao'];
  const rows = getFilteredProspeccoes().map(p => [
    p.data_visita, p.contato, p.nome_empresa, p.telefone, normalizeCityName(p.cidade),
    getContadorNameById(p.contador_id) || 'Direto',
    p.endereco || '', p.observacao || '', p.convertido_lead_id ? `Convertido (Lead #${p.convertido_lead_id})` : 'Pendente'
  ]);
  downloadCSV('visitas_prospeccao_crm.csv', headers, rows);
}

/* ==========================================================================
   IMPRESSÃO INTELIGENTE DE PROSPECÇÕES (A4 / PDF)
   ========================================================================== */
function syncProspeccoesPrintContadorOptions() {
  const src = document.getElementById('pContadorFilter');
  const dst = document.getElementById('pp_contador');
  if (!src || !dst) return;
  const current = dst.value;
  dst.innerHTML = src.innerHTML;
  if (current) dst.value = current;
}

function openProspeccoesPrintModal() {
  const modal = document.getElementById('prospeccoesPrintModal');
  if (!modal) return;
  syncProspeccoesPrintContadorOptions();

  const setIfEmpty = (dstId, srcId) => {
    const dst = document.getElementById(dstId);
    const src = document.getElementById(srcId);
    if (dst && src && !dst.value && src.value) dst.value = src.value;
  };
  setIfEmpty('pp_busca', 'pBusca');
  setIfEmpty('pp_cidade', 'pCidade');
  setIfEmpty('pp_contador', 'pContadorFilter');
  setIfEmpty('pp_status', 'pStatusConv');
  setIfEmpty('pp_data_ini', 'pDataIni');
  setIfEmpty('pp_data_fim', 'pDataFim');

  updateProspeccoesPrintPreview();
  modal.classList.add('open');
}

function closeProspeccoesPrintModal() {
  const modal = document.getElementById('prospeccoesPrintModal');
  if (modal) modal.classList.remove('open');
}

function resetProspeccoesPrintFilters() {
  ['pp_data_ini', 'pp_data_fim', 'pp_cidade', 'pp_status', 'pp_origem', 'pp_contador', 'pp_busca'].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.value = '';
  });
  if (document.getElementById('pp_ordem')) document.getElementById('pp_ordem').value = 'data_desc';
  if (document.getElementById('pp_agrupar')) document.getElementById('pp_agrupar').value = 'flat';
  if (document.getElementById('pp_sec_kpis')) document.getElementById('pp_sec_kpis').checked = true;
  if (document.getElementById('pp_col_tel')) document.getElementById('pp_col_tel').checked = true;
  if (document.getElementById('pp_col_cnt')) document.getElementById('pp_col_cnt').checked = true;
  if (document.getElementById('pp_col_end')) document.getElementById('pp_col_end').checked = false;
  if (document.getElementById('pp_col_obs')) document.getElementById('pp_col_obs').checked = true;
  if (document.getElementById('pp_col_status')) document.getElementById('pp_col_status').checked = true;

  document.querySelectorAll('#prospeccoesPrintModal .rep-quick-btn').forEach(b => {
    b.classList.toggle('active', b.dataset.pp === 'tudo');
  });
  updateProspeccoesPrintPreview();
}

function setProspeccoesPrintQuickPeriod(preset, btnEl) {
  const now = new Date();
  const toISO = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  let ini = '';
  let fim = '';

  if (preset === 'hoje') {
    ini = fim = toISO(now);
  } else if (preset === '7d') {
    fim = toISO(now);
    const d7 = new Date(now);
    d7.setDate(d7.getDate() - 6);
    ini = toISO(d7);
  } else if (preset === 'mes_atual') {
    ini = toISO(new Date(now.getFullYear(), now.getMonth(), 1));
    fim = toISO(new Date(now.getFullYear(), now.getMonth() + 1, 0));
  } else if (preset === 'mes_anterior') {
    ini = toISO(new Date(now.getFullYear(), now.getMonth() - 1, 1));
    fim = toISO(new Date(now.getFullYear(), now.getMonth(), 0));
  }

  if (document.getElementById('pp_data_ini')) document.getElementById('pp_data_ini').value = ini;
  if (document.getElementById('pp_data_fim')) document.getElementById('pp_data_fim').value = fim;

  document.querySelectorAll('#prospeccoesPrintModal .rep-quick-btn').forEach(b => b.classList.remove('active'));
  if (btnEl) btnEl.classList.add('active');
  updateProspeccoesPrintPreview();
}

function getFilteredProspeccoesForPrint() {
  const base = Array.isArray(allProspeccoes) ? allProspeccoes : [];
  const q = (document.getElementById('pp_busca')?.value || '').trim().toLowerCase();
  const qDigits = typeof normalizeSearchDigits === 'function' ? normalizeSearchDigits(q) : q.replace(/\D/g, '');
  const cid = (document.getElementById('pp_cidade')?.value || '').trim().toLowerCase();
  const stConv = document.getElementById('pp_status')?.value || '';
  const origem = document.getElementById('pp_origem')?.value || '';
  const cntId = document.getElementById('pp_contador')?.value || '';
  const di = document.getElementById('pp_data_ini')?.value || '';
  const df = document.getElementById('pp_data_fim')?.value || '';
  const ordem = document.getElementById('pp_ordem')?.value || 'data_desc';

  const list = base.filter(p => {
    if (cid && !(p.cidade || '').toLowerCase().includes(cid)) return false;
    if (cntId && String(p.contador_id || '') !== String(cntId)) return false;
    if (origem === 'CONTADOR' && !p.contador_id) return false;
    if (origem === 'DIRETO' && p.contador_id) return false;
    if (stConv === 'PENDENTE' && p.convertido_lead_id) return false;
    if (stConv === 'CONVERTIDA' && !p.convertido_lead_id) return false;
    if (di && (p.data_visita || '') < di) return false;
    if (df && (p.data_visita || '') > df) return false;
    if (q) {
      const cntName = typeof getContadorNameById === 'function' ? (getContadorNameById(p.contador_id) || '') : '';
      const textMatch = [p.nome_empresa, p.contato, p.cidade, p.endereco, p.observacao, cntName]
        .some(v => String(v || '').toLowerCase().includes(q));
      const phoneMatch = qDigits.length >= 2 && (typeof normalizeSearchDigits === 'function' ? normalizeSearchDigits(p.telefone) : String(p.telefone || '').replace(/\D/g, '')).includes(qDigits);
      if (!textMatch && !phoneMatch) return false;
    }
    return true;
  });

  list.sort((a, b) => {
    if (ordem === 'data_asc') return String(a.data_visita || '').localeCompare(String(b.data_visita || ''));
    if (ordem === 'cidade_asc') return normalizeCityName(a.cidade).localeCompare(normalizeCityName(b.cidade), 'pt-BR');
    if (ordem === 'empresa_asc') return String(a.nome_empresa || '').localeCompare(String(b.nome_empresa || ''), 'pt-BR');
    if (ordem === 'status_asc') return (a.convertido_lead_id ? 1 : 0) - (b.convertido_lead_id ? 1 : 0);
    return String(b.data_visita || '').localeCompare(String(a.data_visita || ''));
  });

  return list;
}

function updateProspeccoesPrintPreview() {
  const box = document.getElementById('pp_preview_count');
  if (!box) return;
  const list = getFilteredProspeccoesForPrint();
  const conv = list.filter(p => Boolean(p.convertido_lead_id)).length;
  const pend = list.length - conv;
  const taxa = list.length > 0 ? ((conv / list.length) * 100).toFixed(1) : '0.0';
  box.textContent = `${list.length} visita(s) selecionada(s) • ${pend} pendente(s) • ${conv} convertida(s) (${taxa}%)`;
}

function escapePrintText(v) {
  return escapeHtmlSafe(v);
}

function executeProspeccoesPrintReport() {
  const list = getFilteredProspeccoesForPrint();
  const sheet = document.getElementById('printOnlySheet');
  if (!sheet) return;

  const showKpis = !!document.getElementById('pp_sec_kpis')?.checked;
  const showTel = !!document.getElementById('pp_col_tel')?.checked;
  const showCnt = !!document.getElementById('pp_col_cnt')?.checked;
  const showEnd = !!document.getElementById('pp_col_end')?.checked;
  const showObs = !!document.getElementById('pp_col_obs')?.checked;
  const showStatus = !!document.getElementById('pp_col_status')?.checked;
  const groupByCity = (document.getElementById('pp_agrupar')?.value || 'flat') === 'cidade';

  const total = list.length;
  const conv = list.filter(p => Boolean(p.convertido_lead_id)).length;
  const pend = total - conv;
  const taxa = total > 0 ? ((conv / total) * 100).toFixed(1) : '0.0';

  const filterChips = [];
  const di = document.getElementById('pp_data_ini')?.value || '';
  const df = document.getElementById('pp_data_fim')?.value || '';
  const cid = document.getElementById('pp_cidade')?.value?.trim() || '';
  const stConv = document.getElementById('pp_status')?.value || '';
  const origem = document.getElementById('pp_origem')?.value || '';
  const cntId = document.getElementById('pp_contador')?.value || '';
  const busca = document.getElementById('pp_busca')?.value?.trim() || '';

  if (di || df) filterChips.push(`Período: ${di ? fmtBR(di) : 'Início'} até ${df ? fmtBR(df) : 'Atual'}`);
  if (cid) filterChips.push(`Cidade: ${cid}`);
  if (stConv) filterChips.push(`Status: ${stConv === 'PENDENTE' ? 'Aguardando Conversão' : 'Já Gerou Lead'}`);
  if (origem) filterChips.push(`Origem: ${origem === 'CONTADOR' ? 'Contador' : 'Direto'}`);
  if (cntId && typeof getContadorNameById === 'function') filterChips.push(`Contador: ${getContadorNameById(cntId)}`);
  if (busca) filterChips.push(`Busca: "${busca}"`);

  const headers = [
    '<th>#</th>',
    '<th>Data</th>',
    '<th>Empresa / Contato</th>',
    showTel ? '<th>Telefone</th>' : '',
    '<th>Cidade</th>',
    showCnt ? '<th>Contador</th>' : '',
    showEnd ? '<th>Endereço</th>' : '',
    showObs ? '<th>Observação</th>' : '',
    showStatus ? '<th>Status</th>' : ''
  ].filter(Boolean).join('');

  const renderRow = (p, idx) => {
    const cntName = typeof getContadorNameById === 'function' ? (getContadorNameById(p.contador_id) || 'Direto') : 'Direto';
    const statusTxt = p.convertido_lead_id ? `Convertida (Lead #${p.convertido_lead_id})` : 'Em Prospecção';
    return `
      <tr>
        <td>${idx + 1}</td>
        <td style="white-space:nowrap;">${escapePrintText(typeof fmtBR === 'function' ? fmtBR(p.data_visita) : (p.data_visita || ''))}</td>
        <td><strong>${escapePrintText(p.nome_empresa || '')}</strong><br><span style="font-size:7pt;color:#475569;">${escapePrintText(p.contato || '')}</span></td>
        ${showTel ? `<td style="white-space:nowrap;">${escapePrintText(p.telefone || '—')}</td>` : ''}
        <td>${escapePrintText(normalizeCityName(p.cidade) || '—')}</td>
        ${showCnt ? `<td>${escapePrintText(cntName)}</td>` : ''}
        ${showEnd ? `<td>${escapePrintText(p.endereco || '—')}</td>` : ''}
        ${showObs ? `<td>${escapePrintText(p.observacao || '—')}</td>` : ''}
        ${showStatus ? `<td style="white-space:nowrap;font-weight:700;">${escapePrintText(statusTxt)}</td>` : ''}
      </tr>
    `;
  };

  let bodyHtml = '';
  if (!list.length) {
    const colCount = headers.split('<th>').length - 1;
    bodyHtml = `<table class="print-sheet-table"><thead><tr>${headers}</tr></thead><tbody><tr><td colspan="${colCount}" style="text-align:center;padding:12px;">Nenhuma visita encontrada para os filtros selecionados.</td></tr></tbody></table>`;
  } else if (groupByCity) {
    const groups = new Map();
    list.forEach(p => {
      const key = normalizeCityName(p.cidade) || 'Sem Cidade';
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(p);
    });
    bodyHtml = Array.from(groups.entries()).map(([city, items]) => {
      const cityConv = items.filter(x => Boolean(x.convertido_lead_id)).length;
      const cityPend = items.length - cityConv;
      return `
        <div class="print-sheet-section-title">Cidade: ${escapePrintText(city)} (${items.length} visita(s) • ${cityPend} pendente(s) • ${cityConv} convertida(s))</div>
        <table class="print-sheet-table">
          <thead><tr>${headers}</tr></thead>
          <tbody>${items.map((p, i) => renderRow(p, i)).join('')}</tbody>
        </table>
      `;
    }).join('');
  } else {
    bodyHtml = `
      <table class="print-sheet-table">
        <thead><tr>${headers}</tr></thead>
        <tbody>${list.map((p, i) => renderRow(p, i)).join('')}</tbody>
      </table>
    `;
  }

  const nowStr = new Date().toLocaleString('pt-BR');
  sheet.innerHTML = `
    <div class="print-sheet-header">
      <div>
        <h1>RELATÓRIO DE VISITAS DE PROSPECÇÃO — BEMASOFT</h1>
        <p>${filterChips.length ? escapePrintText(filterChips.join(' • ')) : 'Filtros: Todas as visitas registradas'}</p>
      </div>
      <div class="print-sheet-meta">
        <strong>Emitido em:</strong> ${escapePrintText(nowStr)}<br>
        <strong>Total exibido:</strong> ${total} visita(s)
      </div>
    </div>
    ${showKpis ? `
      <table class="print-sheet-table" style="margin-bottom:8px;">
        <tbody>
          <tr>
            <td><strong>Total de Visitas:</strong> ${total}</td>
            <td><strong>Aguardando Conversão:</strong> ${pend}</td>
            <td><strong>Convertidas em Lead:</strong> ${conv}</td>
            <td><strong>Taxa de Conversão:</strong> ${taxa}%</td>
          </tr>
        </tbody>
      </table>
    ` : ''}
    ${bodyHtml}
  `;

  closeProspeccoesPrintModal();
  setTimeout(() => window.print(), 120);
}

window.setProspQuickFilter = setProspQuickFilter;
window.saveProspeccaoAndConvert = saveProspeccaoAndConvert;
window.openProspeccoesPrintModal = openProspeccoesPrintModal;
window.closeProspeccoesPrintModal = closeProspeccoesPrintModal;
window.resetProspeccoesPrintFilters = resetProspeccoesPrintFilters;
window.setProspeccoesPrintQuickPeriod = setProspeccoesPrintQuickPeriod;
window.updateProspeccoesPrintPreview = updateProspeccoesPrintPreview;
window.executeProspeccoesPrintReport = executeProspeccoesPrintReport;

/* ==========================================================================
   FICHA 360º DA PROSPECÇÃO — VISUAL INSPIRADO NO LEAD & CONTADOR (v20261221prosp4)
   Aberta ao clicar na linha da prospecção (exceto botões/links/badges).
   ========================================================================== */

function handleProspRowClick(event, prospId) {
  if (!event || !event.target) return;
  if (event.target.closest('button, a, input, select, textarea, .badge, .prosp-actions-group, .prosp-whats-inline')) {
    return;
  }
  openProspeccao360Modal(prospId);
}

function copyProspInfo(text, label = 'Informação') {
  const val = String(text || '').trim();
  if (!val) return notify(`${label} indisponível para copiar.`, 'info');
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(val)
      .then(() => notify(`${label} copiado!`, 'success'))
      .catch(() => notify(`Não foi possível copiar ${label.toLowerCase()}.`, 'info'));
  } else {
    notify(val, 'info');
  }
}

function copyProspResumo(prospId) {
  const p = (allProspeccoes || []).find(x => Number(x.id) === Number(prospId));
  if (!p) return;
  const cntName = typeof getContadorNameById === 'function' ? (getContadorNameById(p.contador_id) || 'Direto') : 'Direto';
  const resumo = [
    `Empresa: ${p.nome_empresa || '—'}`,
    `Contato: ${p.contato || '—'}`,
    `Telefone: ${p.telefone || '—'}`,
    `Cidade: ${normalizeCityName(p.cidade) || '—'}`,
    `Endereço: ${p.endereco || '—'}`,
    `Origem: ${cntName}`,
    `Data da Visita: ${fmtBR(p.data_visita)}`,
    p.observacao ? `Observações: ${p.observacao}` : ''
  ].filter(Boolean).join('\n');
  copyProspInfo(resumo, 'Resumo da visita');
}

function openProspeccao360Modal(prospId) {
  const modal = document.getElementById('prospeccao360Modal');
  if (!modal) return;
  const p = (allProspeccoes || []).find(x => Number(x.id) === Number(prospId));
  if (!p) return notify('Visita de prospecção não encontrada.', 'error');

  const isConv = Boolean(p.convertido_lead_id);
  const linkedLead = isConv ? (allLeads || []).find(l => Number(l.id) === Number(p.convertido_lead_id)) : null;
  const cntName = typeof getContadorNameById === 'function' ? getContadorNameById(p.contador_id) : '';
  const days = getDaysSinceVisit(p.data_visita);
  const cidadeNorm = normalizeCityName(p.cidade) || '—';

  const headerTitle = document.getElementById('p360HeaderTitle');
  const headerActions = document.getElementById('p360HeaderActions');
  const bodyEl = document.getElementById('p360Body');

  const safeTelJs = escapeJsStr(p.telefone || '');
  const safeContatoJs = escapeJsStr(p.contato || '');
  const mapsQuery = encodeURIComponent([p.endereco, cidadeNorm, 'GO, Brasil'].filter(Boolean).join(', '));
  const mapsUrl = `https://www.google.com/maps/search/?api=1&query=${mapsQuery}`;

  if (headerTitle) {
    headerTitle.textContent = `Ficha 360º — ${String(p.nome_empresa || 'PROSPECÇÃO').toUpperCase()}`;
  }

  if (headerActions) {
    headerActions.innerHTML = `
      ${p.telefone ? `<button type="button" class="btn btn-success btn-sm" onclick="openWhatsApp('${safeTelJs}','${safeContatoJs}')">💬 WhatsApp</button>` : ''}
      <button type="button" class="btn btn-primary btn-sm" onclick="closeProspeccao360Modal();openProspeccaoModal(${p.id})">✏️ Editar Visita</button>
      <button type="button" class="btn btn-outline btn-sm p360-close-btn" onclick="closeProspeccao360Modal()" aria-label="Fechar">✕</button>
    `;
  }

  // Stepper visual de status (inspirado na Ficha 360º do Lead)
  const step1Class = 'done';
  const step2Class = isConv ? 'done' : 'current';
  const step3Class = isConv ? 'current' : '';

  // Timeline simples construída com os dados reais da visita (e do lead se houver)
  const timelineItems = [];
  timelineItems.push({
    date: fmtBR(p.data_visita),
    title: 'Visita de Prospecção Realizada',
    desc: `${p.observacao ? escapeHtmlSafe(p.observacao).replace(/\r?\n/g, '<br>') : 'Registro de visita de campo salvo no CRM Pedro Ivo.'}`
  });
  if (isConv) {
    timelineItems.unshift({
      date: linkedLead && linkedLead.data_cadastro ? fmtBR(linkedLead.data_cadastro) : fmtBR(p.data_visita),
      title: `Convertida em Lead #${p.convertido_lead_id}`,
      desc: linkedLead
        ? `Status atual no funil: <strong>${escapeHtmlSafe(linkedLead.status || 'Novo')}</strong>${linkedLead.produto ? ` • Produto: ${escapeHtmlSafe(linkedLead.produto)}` : ''}`
        : 'Prospecção convertida e enviada para o funil de leads.'
    });
  }

  const timelineHtml = timelineItems.map(item => `
    <div class="p360-tl-item">
      <div class="p360-tl-dot"></div>
      <div class="p360-tl-card">
        <div class="p360-tl-head">
          <strong>${item.title}</strong>
          <span>${item.date}</span>
        </div>
        <div class="p360-tl-desc">${item.desc}</div>
      </div>
    </div>
  `).join('');

  if (bodyEl) {
    bodyEl.innerHTML = `
      <!-- HERO CARD (inspirado na Ficha 360º do Lead) -->
      <div class="p360-hero-card">
        <div class="p360-hero-top">
          <div class="p360-avatar-lg">${escapeHtmlSafe(getInitials(p.nome_empresa || p.contato))}</div>
          <div class="p360-hero-info">
            <div class="p360-hero-title-row">
              <h3>${escapeHtmlSafe(String(p.nome_empresa || '—').toUpperCase())}</h3>
              <span class="p360-status-pill ${isConv ? 'converted' : 'pending'}">
                ${isConv ? `✅ Lead #${p.convertido_lead_id}` : '⏳ Em Prospecção'}
              </span>
            </div>
            <div class="p360-hero-meta">
              <span>👤 ${escapeHtmlSafe(p.contato || '—')}</span>
              <span>•</span>
              <span>📞 ${escapeHtmlSafe(p.telefone || '—')}</span>
              <span>•</span>
              <span>📍 ${escapeHtmlSafe(cidadeNorm)}</span>
              <span>•</span>
              <span>📅 Visita: ${fmtBR(p.data_visita)} (${days === 0 ? 'hoje' : `há ${days} dia(s)`})</span>
            </div>
          </div>
        </div>
        <div class="p360-hero-actions">
          ${!isConv
            ? `<button type="button" class="btn btn-success btn-sm" onclick="closeProspeccao360Modal();convertProspeccaoToLead(${p.id})">🚀 Gerar Lead (Converter)</button>`
            : (linkedLead ? `<button type="button" class="btn btn-success btn-sm" onclick="closeProspeccao360Modal();openClientProfile(${linkedLead.id})">👁️ Abrir Ficha do Lead</button>` : '')
          }
          <a class="btn btn-outline btn-sm" target="_blank" rel="noopener" href="${mapsUrl}">🧭 Abrir no Maps</a>
          <button type="button" class="btn btn-outline btn-sm" onclick="copyProspResumo(${p.id})">📋 Copiar Dados</button>
          <button type="button" class="btn btn-danger btn-sm" style="margin-left:auto;" onclick="closeProspeccao360Modal();deleteProspeccao(${p.id})">🗑️ Excluir</button>
        </div>
      </div>

      <!-- STEPPER HORIZONTAL DE STATUS -->
      <div class="p360-stepper">
        <div class="p360-step ${step1Class}">${step1Class === 'done' ? '✓ ' : ''}Visita Realizada</div>
        <div class="p360-step ${step2Class}">${step2Class === 'done' ? '✓ ' : ''}Aguardando Conversão</div>
        <div class="p360-step ${step3Class}">${isConv ? '✓ ' : ''}Lead Gerado</div>
        <div class="p360-step">Sem Interesse</div>
        <div class="p360-step">Arquivado</div>
      </div>

      <!-- 4 MINI-KPIs COM CORES SUAVES NO TOPO -->
      <div class="p360-kpi-row">
        <div class="p360-kpi-box kpi-green">
          <span class="p360-kpi-label">TEMPO DESDE A VISITA</span>
          <strong class="p360-kpi-val">${days === 0 ? 'Hoje' : `${days} dia(s)`}</strong>
          <small>Registrada em ${fmtBR(p.data_visita)}</small>
        </div>
        <div class="p360-kpi-box kpi-blue">
          <span class="p360-kpi-label">ORIGEM DA PROSPECÇÃO</span>
          <strong class="p360-kpi-val">${cntName ? 'Contador' : 'Direto'}</strong>
          <small>${escapeHtmlSafe(cntName || 'Prospecção ativa em campo')}</small>
        </div>
        <div class="p360-kpi-box kpi-amber">
          <span class="p360-kpi-label">STATUS</span>
          <strong class="p360-kpi-val">${isConv ? 'Convertida' : 'Pendente'}</strong>
          <small>${isConv ? `Lead #${p.convertido_lead_id} no funil` : 'Aguardando conversão para lead'}</small>
        </div>
        <div class="p360-kpi-box kpi-purple">
          <span class="p360-kpi-label">CONTATO / TELEFONE</span>
          <strong class="p360-kpi-val p360-kpi-val-sm">${escapeHtmlSafe(p.telefone || '—')}</strong>
          <small>${escapeHtmlSafe(p.contato || 'Não informado')}</small>
        </div>
      </div>

      <!-- DOIS CARDS LADO A LADO -->
      <div class="p360-two-col">
        <div class="p360-section-card">
          <div class="p360-section-title">📋 Dados da Visita &amp; Contato</div>
          <div class="p360-line"><strong>Contato:</strong> ${escapeHtmlSafe(p.contato || '—')}</div>
          <div class="p360-line"><strong>Empresa:</strong> ${escapeHtmlSafe(p.nome_empresa || '—')}</div>
          <div class="p360-line"><strong>Telefone / WhatsApp:</strong> ${escapeHtmlSafe(p.telefone || '—')}</div>
          <div class="p360-line"><strong>Cidade:</strong> ${escapeHtmlSafe(cidadeNorm)}</div>
          <div class="p360-line"><strong>Endereço:</strong> ${escapeHtmlSafe(p.endereco || '—')}</div>
          <div class="p360-line">
            <strong>Indicado por:</strong>
            ${cntName ? `<span class="p360-chip-cnt">🧮 ${escapeHtmlSafe(cntName)}</span>` : 'Nenhum / Direto'}
          </div>
        </div>

        <div class="p360-section-card">
          <div class="p360-section-title">📝 Detalhes de Campo &amp; Observações</div>
          <div class="p360-notes-box">
            ${p.observacao
              ? escapeHtmlSafe(p.observacao).replace(/\r?\n/g, '<br>')
              : '<span style="color:var(--text-muted)">Nenhuma observação registrada nesta visita.</span>'
            }
          </div>
          ${isConv && linkedLead ? `
            <div class="p360-lead-inline-info">
              <strong>Lead vinculado:</strong> #${linkedLead.id} — ${escapeHtmlSafe(linkedLead.empresa || linkedLead.nome_lead || '')}<br>
              <span>Status: ${escapeHtmlSafe(linkedLead.status || '—')} • Produto: ${escapeHtmlSafe(linkedLead.produto || '—')}</span>
            </div>
          ` : ''}
        </div>
      </div>

      <!-- LINHA DO TEMPO & HISTÓRICO -->
      <div class="p360-section-card" style="margin-top:14px;">
        <div class="p360-section-title">🕒 Linha do Tempo &amp; Histórico (${timelineItems.length})</div>
        <div class="p360-timeline">
          ${timelineHtml}
        </div>
      </div>
    `;
  }

  modal.classList.add('open');
}

function closeProspeccao360Modal() {
  const modal = document.getElementById('prospeccao360Modal');
  if (modal) modal.classList.remove('open');
}

window.handleProspRowClick = handleProspRowClick;
window.openProspeccao360Modal = openProspeccao360Modal;
window.closeProspeccao360Modal = closeProspeccao360Modal;
window.copyProspInfo = copyProspInfo;
window.copyProspResumo = copyProspResumo;
