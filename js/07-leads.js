let currentLeadsQuickFilter = 'todos';
let leadsAdvFiltersOpen = true;

function getLeadDaysWithoutContact(l) {
  const refDate = l.ultimo_contato || l.data_cadastro;
  if (!refDate) return 999;
  const d = new Date(refDate + 'T00:00:00');
  if (isNaN(d.getTime())) return 999;
  const now = new Date();
  now.setHours(0, 0, 0, 0);
  return Math.max(0, Math.floor((now - d) / 86400000));
}

function getLeadContactHealth(l) {
  if (l.status === 'Fechado' || l.status === 'Cancelado' || l.status === 'Pós-Venda') {
    return { label: 'Encerrado', cls: 'muted', days: getLeadDaysWithoutContact(l) };
  }
  const days = getLeadDaysWithoutContact(l);
  if (days >= 15) return { label: `${days}d crítico`, cls: 'danger', days };
  if (days >= 7)  return { label: `${days}d parado`, cls: 'warn', days };
  return { label: `${days}d ativo`, cls: 'ok', days };
}

function getLeadAgendaBadge(l) {
  if (!l.proximo_contato) return `<span class="badge" style="background:var(--bg-input);color:var(--text-muted);">Sem data</span>`;
  const today = todayISO();
  const dtFmt = formatDateBR(l.proximo_contato);
  if (l.status === 'Fechado' || l.status === 'Cancelado' || l.status === 'Pós-Venda') {
    return `<span style="color:var(--text-muted);font-size:12px;">${dtFmt}</span>`;
  }
  if (l.proximo_contato < today) {
    return `<span class="agenda-mini-pill late">🚨 ${dtFmt}</span>`;
  }
  if (l.proximo_contato === today) {
    return `<span class="agenda-mini-pill today">📞 Hoje</span>`;
  }
  return `<span class="agenda-mini-pill future">🗓️ ${dtFmt}</span>`;
}

function setLeadsQuickFilter(qf, btnEl) {
  currentLeadsQuickFilter = qf || 'todos';
  document.querySelectorAll('#leadsQuickPills .quick-filter-pill').forEach(b => b.classList.remove('active'));
  if (btnEl) btnEl.classList.add('active');
  else {
    const target = document.querySelector(`#leadsQuickPills .quick-filter-pill[data-qf="${currentLeadsQuickFilter}"]`);
    if (target) target.classList.add('active');
  }
  renderLeadsTable();
}

function toggleLeadsAdvancedFilters() {
  leadsAdvFiltersOpen = !leadsAdvFiltersOpen;
  const bar = document.getElementById('leadsAdvancedFilters');
  const btn = document.getElementById('btnToggleLeadsAdvFilters');
  if (bar) bar.style.display = leadsAdvFiltersOpen ? 'flex' : 'none';
  if (btn) btn.textContent = leadsAdvFiltersOpen ? '⚙️ Ocultar filtros' : '⚙️ Mais filtros';
}

function updateLeadsQuickCounts(baseLeads) {
  const today = todayISO();
  const openLeads = baseLeads.filter(l => !['Fechado', 'Cancelado', 'Pós-Venda'].includes(l.status));
  const counts = {
    todos: baseLeads.length,
    atrasados: openLeads.filter(l => l.proximo_contato && l.proximo_contato < today).length,
    hoje: openLeads.filter(l => l.proximo_contato === today).length,
    parados: openLeads.filter(l => getLeadDaysWithoutContact(l) >= 7).length,
    proposta: baseLeads.filter(l => l.status === 'Proposta').length,
    quentes: openLeads.filter(l => Number(l.probabilidade || 0) >= 70).length,
    contador: baseLeads.filter(l => l.origem === 'Contador' || l.contador_id).length
  };
  const mapIds = {
    todos: 'qfCountTodos', atrasados: 'qfCountAtrasados', hoje: 'qfCountHoje',
    parados: 'qfCountParados', proposta: 'qfCountProposta', quentes: 'qfCountQuentes',
    contador: 'qfCountContador'
  };
  Object.entries(mapIds).forEach(([k, id]) => {
    const el = document.getElementById(id);
    if (el) el.textContent = counts[k];
  });
}

function getFilteredLeads() {
  const q = (document.getElementById('globalSearch')?.value || '').toLowerCase().trim();
  const cidade = (document.getElementById('fCidade')?.value || '').toLowerCase().trim();
  const status = document.getElementById('fStatus')?.value || '';
  const produto = document.getElementById('fProduto')?.value || '';
  const origem = document.getElementById('fOrigem')?.value || '';
  const contadorId = document.getElementById('fContadorFilter')?.value || '';
  const dIni = document.getElementById('fDataIni')?.value || '';
  const dFim = document.getElementById('fDataFim')?.value || '';
  const showArch = document.getElementById('fShowArchived')?.checked || false;
  const sort = document.getElementById('fSort')?.value || 'recente';
  const today = todayISO();

  const baseForCounts = allLeads.filter(l => showArch ? true : !l.arquivado);
  updateLeadsQuickCounts(baseForCounts);

  let list = baseForCounts.filter(l => {
    if (q) {
      const hay = `${l.nome_lead} ${l.empresa} ${l.razao_social || ''} ${l.cnpj || ''} ${l.telefone} ${l.whatsapp} ${l.cidade} ${l.email} ${l.etiquetas} ${getContadorNome(l.contador_id)}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    if (cidade && !(l.cidade || '').toLowerCase().includes(cidade)) return false;
    if (status && l.status !== status) return false;
    if (produto && l.produto_interesse !== produto) return false;
    if (origem && l.origem !== origem) return false;
    if (contadorId && String(l.contador_id || '') !== String(contadorId)) return false;
    if (dIni && (l.data_cadastro || '') < dIni) return false;
    if (dFim && (l.data_cadastro || '') > dFim) return false;

    const isOpen = !['Fechado', 'Cancelado', 'Pós-Venda'].includes(l.status);
    if (currentLeadsQuickFilter === 'atrasados' && !(isOpen && l.proximo_contato && l.proximo_contato < today)) return false;
    if (currentLeadsQuickFilter === 'hoje' && !(isOpen && l.proximo_contato === today)) return false;
    if (currentLeadsQuickFilter === 'parados' && !(isOpen && getLeadDaysWithoutContact(l) >= 7)) return false;
    if (currentLeadsQuickFilter === 'proposta' && l.status !== 'Proposta') return false;
    if (currentLeadsQuickFilter === 'quentes' && !(isOpen && Number(l.probabilidade || 0) >= 70)) return false;
    if (currentLeadsQuickFilter === 'contador' && !(l.origem === 'Contador' || l.contador_id)) return false;
    return true;
  });

  if (sort === 'valor_desc') list.sort((a,b) => getLeadDisplayValue(b) - getLeadDisplayValue(a));
  else if (sort === 'prox_asc') list.sort((a,b) => (a.proximo_contato || '9999-99-99').localeCompare(b.proximo_contato || '9999-99-99'));
  else if (sort === 'parados_desc') list.sort((a,b) => getLeadDaysWithoutContact(b) - getLeadDaysWithoutContact(a));
  else list.sort((a,b) => (b.data_cadastro || '').localeCompare(a.data_cadastro || '') || b.id - a.id);

  return list;
}

function renderLeadsTable() {
  const list = getFilteredLeads();
  const tbody = document.getElementById('leadsTableBody');
  const tfoot = document.getElementById('leadsTableFoot');
  const kpiBox = document.getElementById('leadsSummaryKpis');
  const countInd = document.getElementById('leadsCountIndicator');

  const totalPipeline = list.filter(l => !['Fechado','Cancelado'].includes(l.status)).reduce((s,l) => s + getLeadDisplayValue(l), 0);
  const totalFechado = list.filter(l => ['Fechado','Pós-Venda'].includes(l.status)).reduce((s,l) => s + getLeadDisplayValue(l), 0);
  const totalPonderado = list.filter(l => !['Fechado','Cancelado','Pós-Venda'].includes(l.status)).reduce((s,l) => s + (getLeadDisplayValue(l) * (Number(l.probabilidade || 0) / 100)), 0);
  const today = todayISO();
  const urgentes = list.filter(l => !['Fechado','Cancelado','Pós-Venda'].includes(l.status) && l.proximo_contato && l.proximo_contato <= today).length;

  if (countInd) countInd.textContent = `${list.length} lead(s) exibido(s)`;
  if (kpiBox) {
    kpiBox.innerHTML = `
      <div class="kpi-card cyan"><div class="kpi-label">Leads Filtrados</div><div class="kpi-value">${list.length}</div><div class="kpi-sub">Carteira selecionada</div></div>
      <div class="kpi-card amber"><div class="kpi-label">Pipeline Aberto</div><div class="kpi-value">${fmtBRL(totalPipeline)}</div><div class="kpi-sub">Ponderado: ${fmtBRL(totalPonderado)}</div></div>
      <div class="kpi-card green"><div class="kpi-label">Fechado / Pós-Venda</div><div class="kpi-value">${fmtBRL(totalFechado)}</div><div class="kpi-sub">Receita convertida</div></div>
      <div class="kpi-card red"><div class="kpi-label">Ação Hoje / Atrasados</div><div class="kpi-value">${urgentes}</div><div class="kpi-sub">Follow-up imediato</div></div>
    `;
  }

  if (!list.length) {
    tbody.innerHTML = `<tr><td colspan="9" style="text-align:center;padding:28px;color:var(--text-muted);">Nenhum lead encontrado com os filtros atuais.</td></tr>`;
    if (tfoot) tfoot.innerHTML = '';
    return;
  }

  tbody.innerHTML = list.map(l => {
    const val = getLeadDisplayValue(l);
    const cntNome = getContadorNome(l.contador_id);
    const health = getLeadContactHealth(l);
    const prob = Number(l.probabilidade || 0);
    const probColor = prob >= 70 ? '#10B981' : prob >= 40 ? '#F59E0B' : '#38BDF8';
    const rowClass = l.arquivado ? 'lead-row-archived' : '';
    return `
      <tr class="clickable-row ${rowClass}" onclick="openClientProfile(${l.id})" title="Clique para abrir a Ficha Completa 360°">
        <td>
          <div class="lead-primary-title">${l.empresa || l.nome_lead}</div>
          <div class="lead-sub-meta">${l.nome_lead}${l.whatsapp ? ` • ${l.whatsapp}` : ''}${l.arquivado ? ' • <span class="badge" style="background:rgba(100,116,139,0.2);color:#94A3B8;">Arquivado</span>' : ''}</div>
        </td>
        <td><span style="font-weight:600;font-size:12.5px;">${l.cidade || '—'}/${l.estado || ''}</span></td>
        <td>
          <div style="font-size:12.5px;font-weight:700;">${l.produto_interesse || '—'}</div>
          <div class="lead-sub-meta">${l.origem || '—'}${cntNome ? ` • 🧮 ${cntNome}` : ''}</div>
        </td>
        <td>${statusBadge(l.status)}</td>
        <td>
          <div class="prob-mini-wrap">
            <span style="font-size:12px;font-weight:800;color:${probColor};">${prob}%</span>
            <div class="prob-mini-bar"><span style="width:${prob}%;background:${probColor};"></span></div>
          </div>
        </td>
        <td><span class="health-pill ${health.cls}">${health.label}</span></td>
        <td>${getLeadAgendaBadge(l)}</td>
        <td style="font-weight:800;white-space:nowrap;">${fmtBRL(val)}</td>
        <td style="white-space:nowrap;" onclick="event.stopPropagation()">
          <div class="lead-actions-group">
            <button type="button" class="action-btn action-whats" title="Abrir WhatsApp" onclick="openWhatsApp('${l.whatsapp || l.telefone}','${l.nome_lead}')">
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z"/></svg>
            </button>
            <button type="button" class="action-btn ${l.arquivado ? 'action-unarchive' : 'action-archive'}" title="${l.arquivado ? 'Desarquivar lead' : 'Arquivar lead'}" onclick="toggleArchiveLead(${l.id}, ${!l.arquivado})">
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><polyline points="21 8 21 21 3 21 3 8"/><rect x="1" y="3" width="22" height="5"/><line x1="10" y1="12" x2="14" y2="12"/></svg>
            </button>
            <button type="button" class="action-btn action-edit" title="Editar lead" onclick="openLeadModal(${l.id})">
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"/></svg>
            </button>
            <button type="button" class="action-btn action-delete" title="Excluir lead" onclick="deleteLead(${l.id})">
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6"/><path d="M14 11v6"/><path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"/></svg>
            </button>
          </div>
        </td>
      </tr>
    `;
  }).join('');

  const somaTotal = list.reduce((s,l) => s + getLeadDisplayValue(l), 0);
  if (tfoot) {
    tfoot.innerHTML = `
      <tr>
        <td colspan="7" style="text-align:right;font-weight:800;">Total Filtrado (${list.length} leads):</td>
        <td style="font-weight:900;color:var(--bema-cyan-bright);">${fmtBRL(somaTotal)}</td>
        <td></td>
      </tr>
    `;
  }
}

function clearLeadsFilters() {
  ['fCidade','fStatus','fProduto','fOrigem','fContadorFilter','fDataIni','fDataFim'].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.value = '';
  });
  const arch = document.getElementById('fShowArchived');
  if (arch) arch.checked = false;
  const gs = document.getElementById('globalSearch');
  if (gs) gs.value = '';
  currentLeadsQuickFilter = 'todos';
  document.querySelectorAll('#leadsQuickPills .quick-filter-pill').forEach(b => b.classList.toggle('active', b.dataset.qf === 'todos'));
  renderLeadsTable();
}

function updateLeadStepperProgress(tabNum) {
  const fill = document.getElementById('leadStepperFill');
  const label = document.getElementById('leadStepCounterLabel');
  const prevBtn = document.getElementById('btnLeadPrevStep');
  const nextBtn = document.getElementById('btnLeadNextStep');
  const pct = ((tabNum - 1) / 3) * 100;
  if (fill) fill.style.width = `${pct}%`;
  if (label) label.textContent = `Etapa ${tabNum} de 4`;
  if (prevBtn) prevBtn.disabled = tabNum <= 1;
  if (nextBtn) nextBtn.disabled = tabNum >= 4;
}

function switchLeadFormTab(tabNum, btnEl) {
  currentLeadTab = tabNum;
  const stepBtns = document.querySelectorAll('#leadModalStepper .lead-step-item');
  stepBtns.forEach((b, idx) => {
    const stepIdx = idx + 1;
    b.classList.toggle('active', stepIdx === tabNum);
    b.classList.toggle('completed', stepIdx < tabNum);
  });
  [1,2,3,4].forEach(n => {
    const pane = document.getElementById(`leadTab${n}`);
    if (pane) pane.classList.toggle('active', n === tabNum);
  });
  updateLeadStepperProgress(tabNum);
}

function stepLeadTab(delta) {
  const next = Math.min(4, Math.max(1, (currentLeadTab || 1) + delta));
  switchLeadFormTab(next);
}

function selectLeadProductCard(productName, cardEl) {
  const sel = document.getElementById('f_produto');
  if (sel) sel.value = productName;
  document.querySelectorAll('#leadProductCards .product-select-card').forEach(c => {
    c.classList.toggle('active', c.dataset.product === productName || c === cardEl);
  });
  autoCalcModalCommission();
}

function syncLeadProductCardsFromSelect() {
  const val = document.getElementById('f_produto')?.value || 'Software';
  document.querySelectorAll('#leadProductCards .product-select-card').forEach(c => {
    c.classList.toggle('active', c.dataset.product === val);
  });
}

function updateProbSliderUI(val) {
  const num = Math.max(0, Math.min(100, Number(val || 0)));
  const badge = document.getElementById('f_prob_badge');
  const slider = document.getElementById('f_probabilidade');
  if (slider && Number(slider.value) !== num) slider.value = num;
  if (!badge) return;
  badge.classList.remove('low', 'mid', 'high');
  if (num >= 70) {
    badge.classList.add('high');
    badge.textContent = `${num}% • Alta`;
  } else if (num >= 40) {
    badge.classList.add('mid');
    badge.textContent = `${num}% • Média`;
  } else {
    badge.classList.add('low');
    badge.textContent = `${num}% • Baixa`;
  }
}

function appendLeadChip(inputId, tagText) {
  const el = document.getElementById(inputId);
  if (!el) return;
  const parts = el.value.split(',').map(s => s.trim()).filter(Boolean);
  if (!parts.some(p => p.toLowerCase() === tagText.toLowerCase())) {
    parts.push(tagText);
    el.value = parts.join(', ');
    el.dispatchEvent(new Event('input', { bubbles: true }));
  }
  el.focus();
}

function setCnpjFeedback(msg, type = '') {
  const box = document.getElementById('cnpjStatusFeedback');
  if (!box) return;
  box.className = 'cnpj-status-feedback' + (type ? ` ${type}` : '');
  box.textContent = msg || '';
}

function setLeadClosingStatus(statusVal) {
  const sel = document.getElementById('f_status');
  if (sel) sel.value = statusVal;
  document.querySelectorAll('#closingStatusGrid .closing-status-btn').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.status === statusVal);
  });
  handleStatusChangeInModal();
}

function handleStatusChangeInModal() {
  const st = document.getElementById('f_status').value;
  const lossGroup = document.getElementById('lossReasonGroup');
  if (lossGroup) lossGroup.style.display = st === 'Cancelado' ? 'flex' : 'none';
  document.querySelectorAll('#closingStatusGrid .closing-status-btn').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.status === st);
  });
  if ((st === 'Fechado' || st === 'Pós-Venda') && !document.getElementById('f_data_fechamento').value) {
    document.getElementById('f_data_fechamento').value = todayISO();
  }
  const btnPedido = document.getElementById('btnModalFichaPedido');
  if (btnPedido) {
    const leadId = document.getElementById('leadId')?.value;
    btnPedido.style.display = (leadId && (st === 'Fechado' || st === 'Pós-Venda')) ? 'inline-flex' : 'none';
  }
  autoCalcModalCommission();
}

function autoCalcModalCommission() {
  const st = document.getElementById('f_status').value;
  if (st !== 'Fechado' && st !== 'Pós-Venda') return;
  const vlr = Number(document.getElementById('f_valor_fechamento').value || 0);
  const prod = document.getElementById('f_produto_vendido').value || document.getElementById('f_produto').value;
  const curCom = Number(document.getElementById('f_comissao_valor').value || 0);
  if (vlr > 0 && curCom === 0) {
    const pct = prod === 'Software' ? 0.15 : prod === 'Equipamentos' ? 0.08 : 0.12;
    document.getElementById('f_comissao_valor').value = (vlr * pct).toFixed(2);
  }
}

function openLeadModal(id = null, defaultStatus = null, prefillFromProsp = null) {
  populateContadorSelects();
  document.getElementById('leadForm').reset();
  document.getElementById('leadId').value = '';
  document.getElementById('sourceProspeccaoId').value = '';
  document.getElementById('f_data_cadastro').value = todayISO();
  document.getElementById('f_responsavel').value = 'Pedro Ivo';
  document.getElementById('f_probabilidade').value = 30;
  updateProbSliderUI(30);
  selectLeadProductCard('Software');
  setCnpjFeedback('');
  document.getElementById('historicoSection').style.display = 'none';
  document.getElementById('btnModalFichaPedido').style.display = 'none';
  switchLeadFormTab(1);

  if (prefillFromProsp) {
    document.getElementById('modalTitle').textContent = 'Converter Prospecção em Lead';
    document.getElementById('modalSubTitle').textContent = 'Dados importados da visita em campo — revise e salve no funil';
    document.getElementById('sourceProspeccaoId').value = prefillFromProsp.id;
    document.getElementById('f_nome_lead').value = prefillFromProsp.contato || '';
    document.getElementById('f_empresa').value = prefillFromProsp.nome_empresa || '';
    document.getElementById('f_telefone').value = prefillFromProsp.telefone || '';
    document.getElementById('f_whatsapp').value = prefillFromProsp.telefone || '';
    document.getElementById('f_cidade').value = prefillFromProsp.cidade || '';
    document.getElementById('f_endereco').value = prefillFromProsp.endereco || '';
    document.getElementById('f_contador_id').value = prefillFromProsp.contador_id || '';
    document.getElementById('f_origem').value = 'Prospecção';
    document.getElementById('f_data_cadastro').value = prefillFromProsp.data_visita || todayISO();
    document.getElementById('f_ultimo_contato').value = prefillFromProsp.data_visita || todayISO();
    document.getElementById('f_observacoes').value = prefillFromProsp.observacao || '';
  } else if (id) {
    const l = allLeads.find(x => x.id === id);
    if (!l) return;
    document.getElementById('modalTitle').textContent = `Editar Lead — ${l.empresa || l.nome_lead}`;
    document.getElementById('modalSubTitle').textContent = 'Atualize dados cadastrais, negociação, histórico e fechamento';
    document.getElementById('leadId').value = l.id;
    document.getElementById('f_nome_lead').value = l.nome_lead || '';
    document.getElementById('f_empresa').value = l.empresa || '';
    document.getElementById('f_razao_social').value = l.razao_social || '';
    document.getElementById('f_cnpj').value = l.cnpj || '';
    document.getElementById('f_email').value = l.email || '';
    document.getElementById('f_telefone').value = l.telefone || '';
    document.getElementById('f_whatsapp').value = l.whatsapp || '';
    document.getElementById('f_cidade').value = l.cidade || '';
    document.getElementById('f_estado').value = l.estado || 'GO';
    document.getElementById('f_endereco').value = l.endereco || '';
    document.getElementById('f_etiquetas').value = l.etiquetas || '';
    const prodVal = l.produto_interesse || 'Software';
    document.getElementById('f_produto').value = prodVal;
    selectLeadProductCard(prodVal);
    document.getElementById('f_origem').value = l.origem || 'Indicação';
    document.getElementById('f_contador_id').value = l.contador_id || '';
    document.getElementById('f_status').value = defaultStatus || l.status || 'Novo';
    document.getElementById('f_valor_sem_perm').value = l.valor_sem_permanencia || 0;
    document.getElementById('f_valor_com_perm').value = l.valor_com_permanencia || 0;
    const probVal = Number(l.probabilidade ?? 30);
    document.getElementById('f_probabilidade').value = probVal;
    updateProbSliderUI(probVal);
    document.getElementById('f_data_prevista_fechamento').value = l.data_prevista_fechamento || '';
    document.getElementById('f_condicoes_comerciais').value = l.condicoes_comerciais || '';
    document.getElementById('f_data_cadastro').value = l.data_cadastro || todayISO();
    document.getElementById('f_ultimo_contato').value = l.ultimo_contato || '';
    document.getElementById('f_proximo_contato').value = l.proximo_contato || '';
    document.getElementById('f_responsavel').value = l.responsavel || 'Pedro Ivo';
    document.getElementById('f_observacoes').value = l.observacoes || '';
    document.getElementById('f_data_fechamento').value = l.data_fechamento || '';
    document.getElementById('f_valor_fechamento').value = l.valor_fechamento || 0;
    document.getElementById('f_produto_vendido').value = l.produto_vendido || '';
    document.getElementById('f_condicoes_pagamento').value = l.condicoes_pagamento || '';
    document.getElementById('f_comissao_valor').value = l.comissao_valor || 0;
    document.getElementById('f_motivo_perda').value = l.motivo_perda || '';
    document.getElementById('f_arquivado').checked = Boolean(l.arquivado);

    document.getElementById('historicoSection').style.display = 'block';
    loadLeadHistory(l.id);
  } else {
    document.getElementById('modalTitle').textContent = 'Cadastrar Novo Lead';
    document.getElementById('modalSubTitle').textContent = 'Preencha as informações do cliente e dados comerciais para o pipeline';
  }

  handleStatusChangeInModal();
  document.getElementById('leadModal').classList.add('open');
}

function closeLeadModal() {
  document.getElementById('leadModal').classList.remove('open');
}

function openFichaPedidoFromModal(e) {
  if (e) { e.preventDefault(); e.stopPropagation(); }
  const leadId = Number(document.getElementById('leadId')?.value || 0);
  if (!leadId) return notify('Salve o lead antes de gerar a Ficha de Pedido.', 'warning');
  closeLeadModal();
  if (typeof openFichaPedidoModal === 'function') {
    openFichaPedidoModal(leadId);
  }
}

async function saveLead(e) {
  e.preventDefault();
  const id = document.getElementById('leadId').value;
  const sourceProspId = document.getElementById('sourceProspeccaoId').value;
  const status = document.getElementById('f_status').value;
  const motivoPerda = document.getElementById('f_motivo_perda').value.trim();

  if (status === 'Cancelado' && !motivoPerda) {
    switchLeadFormTab(4);
    return notify('Informe o motivo da perda/cancelamento na aba Fechamento.', 'warning');
  }

  const contadorVal = document.getElementById('f_contador_id').value;
  const payload = {
    nome_lead: document.getElementById('f_nome_lead').value.trim(),
    empresa: document.getElementById('f_empresa').value.trim(),
    razao_social: document.getElementById('f_razao_social').value.trim() || null,
    cnpj: document.getElementById('f_cnpj').value.trim() || null,
    email: document.getElementById('f_email').value.trim() || null,
    telefone: document.getElementById('f_telefone').value.trim(),
    whatsapp: document.getElementById('f_whatsapp').value.trim() || null,
    cidade: document.getElementById('f_cidade').value.trim(),
    estado: document.getElementById('f_estado').value,
    endereco: document.getElementById('f_endereco').value.trim() || null,
    etiquetas: document.getElementById('f_etiquetas').value.trim() || null,
    produto_interesse: document.getElementById('f_produto').value,
    origem: document.getElementById('f_origem').value,
    contador_id: contadorVal ? Number(contadorVal) : null,
    status,
    valor_sem_permanencia: Number(document.getElementById('f_valor_sem_perm').value || 0),
    valor_com_permanencia: Number(document.getElementById('f_valor_com_perm').value || 0),
    probabilidade: Number(document.getElementById('f_probabilidade').value || 0),
    data_prevista_fechamento: document.getElementById('f_data_prevista_fechamento').value || null,
    condicoes_comerciais: document.getElementById('f_condicoes_comerciais').value.trim() || null,
    data_cadastro: document.getElementById('f_data_cadastro').value || todayISO(),
    ultimo_contato: document.getElementById('f_ultimo_contato').value || null,
    proximo_contato: document.getElementById('f_proximo_contato').value || null,
    responsavel: document.getElementById('f_responsavel').value.trim() || 'Pedro Ivo',
    observacoes: document.getElementById('f_observacoes').value.trim() || null,
    data_fechamento: document.getElementById('f_data_fechamento').value || null,
    valor_fechamento: Number(document.getElementById('f_valor_fechamento').value || 0),
    produto_vendido: document.getElementById('f_produto_vendido').value || null,
    condicoes_pagamento: document.getElementById('f_condicoes_pagamento').value.trim() || null,
    comissao_valor: Number(document.getElementById('f_comissao_valor').value || 0),
    motivo_perda: status === 'Cancelado' ? motivoPerda : null,
    arquivado: document.getElementById('f_arquivado').checked
  };

  let res, savedLeadId = id ? Number(id) : null;
  if (id) {
    res = await sbClient.from('leads').update(payload).eq('id', Number(id));
  } else {
    res = await sbClient.from('leads').insert([payload]).select('id').single();
    if (!res.error && res.data) savedLeadId = res.data.id;
  }
  if (res.error) return notify('Erro ao salvar lead: ' + res.error.message, 'error');

  if (sourceProspId && savedLeadId) {
    await sbClient.from('prospeccoes').update({
      convertido_lead_id: savedLeadId,
      data_conversao: todayISO()
    }).eq('id', Number(sourceProspId));
  }

  notify(id ? 'Lead atualizado na nuvem!' : 'Novo lead cadastrado na nuvem!', 'success');
  closeLeadModal();
  await loadData();
}

async function toggleArchiveLead(id, arquivar = true) {
  const acao = arquivar ? 'arquivar' : 'desarquivar';
  if (!confirm(`Deseja realmente ${acao} este lead?`)) return;

  const { error } = await sbClient
    .from('leads')
    .update({ arquivado: Boolean(arquivar) })
    .eq('id', Number(id));

  if (error) return notify(`Erro ao ${acao} lead: ` + error.message, 'error');
  notify(arquivar ? 'Lead arquivado com sucesso!' : 'Lead restaurado para a lista ativa!', 'success');
  await loadData();
}

async function deleteLead(id) {
  if (!confirm('Excluir permanentemente este lead e seu histórico?')) return;
  const { error } = await sbClient.from('leads').delete().eq('id', id);
  if (error) return notify('Erro ao excluir: ' + error.message, 'error');
  notify('Lead excluído.', 'info');
  await loadData();
}

async function loadLeadHistory(leadId) {
  const box = document.getElementById('historicoList');
  box.innerHTML = '<div style="font-size:12px;color:var(--text-muted);">Carregando histórico...</div>';
  const { data, error } = await sbClient.from('historico').select('*').eq('lead_id', leadId).order('data_hora', { ascending: false });
  if (error) {
    box.innerHTML = `<div style="font-size:12px;color:var(--danger);">Erro: ${error.message}</div>`;
    return;
  }
  if (!data || !data.length) {
    box.innerHTML = '<div style="font-size:12px;color:var(--text-muted);">Nenhuma interação registrada ainda.</div>';
    return;
  }
  box.innerHTML = data.map(h => `
    <div class="timeline-item">
      <div class="timeline-meta">
        <strong>${h.tipo || 'Contato'}</strong> • ${h.resultado || ''}
        <span>${new Date(h.data_hora).toLocaleString('pt-BR')}</span>
      </div>
      <div style="font-size:12.5px;">${h.descricao || ''}</div>
      ${h.proxima_acao ? `<div style="font-size:11.5px;color:var(--bema-cyan-bright);margin-top:3px;">Próxima ação: ${h.proxima_acao}</div>` : ''}
      ${h.observacoes ? `<div style="font-size:11px;color:var(--text-muted);margin-top:2px;">Obs/Anexo: ${h.observacoes}</div>` : ''}
    </div>
  `).join('');
}

async function addHistoryEntry() {
  const leadId = Number(document.getElementById('leadId').value);
  const desc = document.getElementById('h_desc').value.trim();
  if (!leadId) return notify('Salve o lead primeiro.', 'warning');
  if (!desc) return notify('Descreva o resumo da conversa.', 'warning');

  const tipo = document.getElementById('h_tipo').value;
  const resultado = document.getElementById('h_resultado').value;
  const prox = document.getElementById('h_prox').value || null;
  const proxAcao = document.getElementById('h_prox_acao').value.trim() || null;
  const obs = document.getElementById('h_obs').value.trim() || null;

  const { error } = await sbClient.from('historico').insert([{
    lead_id: leadId, tipo, descricao: desc, resultado,
    proxima_acao: proxAcao, observacoes: obs, data_hora: new Date().toISOString()
  }]);
  if (error) return notify('Erro ao salvar interação: ' + error.message, 'error');

  const upd = { ultimo_contato: todayISO() };
  if (prox) upd.proximo_contato = prox;
  await sbClient.from('leads').update(upd).eq('id', leadId);

  document.getElementById('h_desc').value = '';
  document.getElementById('h_prox_acao').value = '';
  document.getElementById('h_obs').value = '';
  if (prox) document.getElementById('f_proximo_contato').value = prox;
  document.getElementById('f_ultimo_contato').value = todayISO();

  notify('Interação registrada no histórico!', 'success');
  await loadLeadHistory(leadId);
  await loadData();
}

function openClientProfile(id) {
  const l = allLeads.find(x => x.id === id);
  if (!l) return;
  const val = getLeadDisplayValue(l);
  const cnt = allContadores.find(c => c.id === l.contador_id);
  const health = getLeadContactHealth(l);
  document.getElementById('profileTitle').textContent = `Ficha 360° — ${l.empresa || l.nome_lead}`;
  document.getElementById('btnProfileWhats').onclick = () => openWhatsApp(l.whatsapp || l.telefone, l.nome_lead);
  document.getElementById('btnProfileEdit').onclick = () => { closeClientProfile(); openLeadModal(l.id); };

  const showPedidoBtn = (l.status === 'Fechado' || l.status === 'Pós-Venda');

  document.getElementById('clientProfileBody').innerHTML = `
    <div class="profile-hero">
      <div>
        <h2 style="font-size:20px;font-weight:900;">${l.empresa || l.nome_lead}</h2>
        <div style="font-size:13px;color:var(--text-secondary);margin-top:4px;">
          Contato: <strong>${l.nome_lead}</strong> • ${l.cidade || ''}/${l.estado || ''} • ${l.telefone || ''}
        </div>
        <div style="margin-top:8px;display:flex;gap:6px;flex-wrap:wrap;">
          ${statusBadge(l.status)}
          <span class="badge" style="background:rgba(0,180,240,0.15);color:var(--bema-cyan-bright);">${l.produto_interesse || ''}</span>
          <span class="badge" style="background:rgba(139,92,246,0.15);color:#A78BFA;">Origem: ${l.origem || ''}</span>
          <span class="health-pill ${health.cls}">${health.label}</span>
          ${l.arquivado ? '<span class="badge" style="background:rgba(100,116,139,0.2);color:#94A3B8;">Arquivado</span>' : ''}
        </div>
      </div>
      <div style="text-align:right;">
        <div style="font-size:11px;color:var(--text-muted);text-transform:uppercase;">Valor de Referência</div>
        <div style="font-size:24px;font-weight:900;color:var(--bema-cyan-bright);">${fmtBRL(val)}</div>
        <div style="font-size:12px;color:var(--text-secondary);">Probabilidade: ${l.probabilidade || 0}%</div>
        ${showPedidoBtn ? `<button type="button" class="btn btn-success btn-sm" style="margin-top:8px;" onclick="closeClientProfile(); openFichaPedidoModal(${l.id});">📄 Gerar Ficha de Pedido</button>` : ''}
      </div>
    </div>

    <div class="grid-2">
      <div class="card">
        <h4 style="margin-bottom:10px;color:var(--bema-cyan-bright);">🏢 Dados Cadastrais &amp; Comercial</h4>
        <p style="font-size:13px;line-height:1.8;">
          <strong>Razão Social:</strong> ${l.razao_social || '—'}<br>
          <strong>CNPJ:</strong> ${l.cnpj || '—'}<br>
          <strong>E-mail:</strong> ${l.email || '—'}<br>
          <strong>Endereço:</strong> ${l.endereco || '—'}<br>
          <strong>Contador Parceiro:</strong> ${cnt ? `${cnt.escritorio} (${cnt.contador_nome})` : 'Nenhum'}<br>
          <strong>Sem Permanência:</strong> ${fmtBRL(l.valor_sem_permanencia)} • <strong>Com Perm.:</strong> ${fmtBRL(l.valor_com_permanencia)}<br>
          <strong>Próximo Contato:</strong> ${formatDateBR(l.proximo_contato)}<br>
          <strong>Condições:</strong> ${l.condicoes_comerciais || '—'}<br>
          <strong>Observações:</strong> ${l.observacoes || '—'}
        </p>
      </div>
      <div class="card">
        <h4 style="margin-bottom:10px;color:var(--bema-cyan-bright);">🕒 Histórico de Interações</h4>
        <div id="profileHistoryBox" style="max-height:260px;overflow-y:auto;">Carregando...</div>
      </div>
    </div>
  `;

  document.getElementById('clientProfileModal').classList.add('open');

  sbClient.from('historico').select('*').eq('lead_id', id).order('data_hora', { ascending: false }).then(({ data }) => {
    const box = document.getElementById('profileHistoryBox');
    if (!box) return;
    if (!data || !data.length) {
      box.innerHTML = '<div style="font-size:12px;color:var(--text-muted);">Nenhuma interação registrada.</div>';
      return;
    }
    box.innerHTML = data.map(h => `
      <div class="timeline-item">
        <div class="timeline-meta"><strong>${h.tipo}</strong> • ${h.resultado || ''}<span>${new Date(h.data_hora).toLocaleDateString('pt-BR')}</span></div>
        <div style="font-size:12.5px;">${h.descricao}</div>
      </div>
    `).join('');
  });
}

function closeClientProfile() {
  document.getElementById('clientProfileModal').classList.remove('open');
}

function openLeadsPrintModal() {
  const modal = document.getElementById('leadsPrintModal');
  if (!modal) return;
  document.getElementById('lp_cidade').value = document.getElementById('fCidade')?.value || '';
  document.getElementById('lp_produto').value = document.getElementById('fProduto')?.value || '';
  document.getElementById('lp_status').value = document.getElementById('fStatus')?.value || '';
  document.getElementById('lp_arquivados').value = document.getElementById('fShowArchived')?.checked ? 'sim' : 'nao';
  document.getElementById('lp_data_ini').value = document.getElementById('fDataIni')?.value || '';
  document.getElementById('lp_data_fim').value = document.getElementById('fDataFim')?.value || '';
  ['lp_cidade','lp_produto','lp_status','lp_arquivados','lp_data_ini','lp_data_fim'].forEach(id => {
    const el = document.getElementById(id);
    if (el) {
      el.oninput = updateLeadsPrintPreviewCount;
      el.onchange = updateLeadsPrintPreviewCount;
    }
  });
  updateLeadsPrintPreviewCount();
  modal.classList.add('open');
}

function closeLeadsPrintModal() {
  const modal = document.getElementById('leadsPrintModal');
  if (modal) modal.classList.remove('open');
}

function resetLeadsPrintFilters() {
  ['lp_cidade','lp_produto','lp_status','lp_data_ini','lp_data_fim'].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.value = '';
  });
  document.getElementById('lp_arquivados').value = 'nao';
  updateLeadsPrintPreviewCount();
}

function getLeadsForPrintReport() {
  const cidade = (document.getElementById('lp_cidade')?.value || '').toLowerCase().trim();
  const produto = document.getElementById('lp_produto')?.value || '';
  const status = document.getElementById('lp_status')?.value || '';
  const incArch = (document.getElementById('lp_arquivados')?.value || 'nao') === 'sim';
  const dIni = document.getElementById('lp_data_ini')?.value || '';
  const dFim = document.getElementById('lp_data_fim')?.value || '';

  return allLeads.filter(l => {
    if (!incArch && l.arquivado) return false;
    if (cidade && !(l.cidade || '').toLowerCase().includes(cidade)) return false;
    if (produto && l.produto_interesse !== produto) return false;
    if (status && l.status !== status) return false;
    if (dIni && (l.data_cadastro || '') < dIni) return false;
    if (dFim && (l.data_cadastro || '') > dFim) return false;
    return true;
  });
}

function updateLeadsPrintPreviewCount() {
  const list = getLeadsForPrintReport();
  const total = list.reduce((s,l) => s + getLeadDisplayValue(l), 0);
  const el = document.getElementById('lp_preview_count');
  if (el) {
    el.textContent = `Prévia do relatório: ${list.length} lead(s) selecionado(s) • Valor total: ${fmtBRL(total)}`;
  }
}

function executeLeadsPrintReport() {
  const list = getLeadsForPrintReport();
  const cidade = document.getElementById('lp_cidade')?.value.trim() || 'Todas';
  const produto = document.getElementById('lp_produto')?.value || 'Todos';
  const status = document.getElementById('lp_status')?.value || 'Todos';
  const dIni = document.getElementById('lp_data_ini')?.value || '';
  const dFim = document.getElementById('lp_data_fim')?.value || '';
  const periodoTxt = (dIni || dFim) ? `${dIni ? formatDateBR(dIni) : 'Início'} até ${dFim ? formatDateBR(dFim) : 'Hoje'}` : 'Todo o período';

  const totalGeral = list.reduce((s,l) => s + getLeadDisplayValue(l), 0);
  const totalFechado = list.filter(l => ['Fechado','Pós-Venda'].includes(l.status)).reduce((s,l) => s + getLeadDisplayValue(l), 0);

  const rowsHtml = list.map((l, idx) => `
    <tr>
      <td>${idx + 1}</td>
      <td><strong>${l.empresa || l.nome_lead}</strong><br><span style="color:#475569;font-size:9px;">${l.nome_lead} • ${l.telefone || ''}</span></td>
      <td>${l.cidade || '—'}/${l.estado || ''}</td>
      <td>${l.produto_interesse || '—'}</td>
      <td>${l.origem || '—'}</td>
      <td>${l.status || '—'}</td>
      <td>${formatDateBR(l.data_cadastro)}</td>
      <td>${formatDateBR(l.proximo_contato)}</td>
      <td style="text-align:right;font-weight:700;">${fmtBRL(getLeadDisplayValue(l))}</td>
    </tr>
  `).join('');

  printModeOverride = `
    <div class="print-header">
      <div>
        <h2>RELATÓRIO GERENCIAL DE LEADS — BEMASOFT</h2>
        <div class="print-meta">
          Filtros: Cidade: <strong>${cidade}</strong> • Produto: <strong>${produto}</strong> • Status: <strong>${status}</strong> • Período: <strong>${periodoTxt}</strong>
        </div>
      </div>
      <div class="print-meta" style="text-align:right;">
        Emitido em: ${new Date().toLocaleString('pt-BR')}<br>
        Vendedor: Pedro Ivo
      </div>
    </div>

    <div class="print-kpi-row">
      <div class="print-kpi"><div class="lbl">Total de Leads</div><div class="val">${list.length}</div></div>
      <div class="print-kpi"><div class="lbl">Valor Total Selecionado</div><div class="val">${fmtBRL(totalGeral)}</div></div>
      <div class="print-kpi"><div class="lbl">Fechado / Pós-Venda</div><div class="val">${fmtBRL(totalFechado)}</div></div>
    </div>

    <table class="print-table">
      <thead>
        <tr>
          <th>#</th>
          <th>Cliente / Empresa</th>
          <th>Cidade/UF</th>
          <th>Produto</th>
          <th>Origem</th>
          <th>Status</th>
          <th>Cadastro</th>
          <th>Próx. Contato</th>
          <th style="text-align:right;">Valor</th>
        </tr>
      </thead>
      <tbody>
        ${rowsHtml || '<tr><td colspan="9" style="text-align:center;">Nenhum lead encontrado para os filtros informados.</td></tr>'}
      </tbody>
    </table>
  `;

  closeLeadsPrintModal();
  setTimeout(() => window.print(), 120);
}

window.toggleArchiveLead = toggleArchiveLead;
