/* ==========================================================================
   GESTÃO DE LEADS & FICHA COMPLETA DO CLIENTE
   ========================================================================== */
let activeLeadsQuickFilter = 'todos';

function setLeadsQuickFilter(qf, btnEl = null) {
  activeLeadsQuickFilter = qf || 'todos';
  document.querySelectorAll('#leadsQuickPills .quick-filter-pill').forEach(b => {
    b.classList.toggle('active', b.dataset.qf === activeLeadsQuickFilter);
  });
  if (btnEl) btnEl.classList.add('active');
  renderLeadsTable();
}

function toggleLeadsAdvancedFilters() {
  const bar = document.getElementById('leadsAdvancedFilters');
  const btn = document.getElementById('btnToggleLeadsAdvFilters');
  if (!bar) return;
  const isHidden = bar.style.display === 'none';
  bar.style.display = isHidden ? 'flex' : 'none';
  if (btn) btn.textContent = isHidden ? '▲ Ocultar filtros' : '⚙️ Mais filtros';
}

function getFilteredLeads(globalOverride = null) {
  const g = globalOverride !== null ? globalOverride : document.getElementById('globalSearch').value;
  const cid = document.getElementById('fCidade').value.trim().toLowerCase();
  const st = document.getElementById('fStatus').value;
  const pr = document.getElementById('fProduto').value;
  const or = document.getElementById('fOrigem').value;
  const cntId = document.getElementById('fContadorFilter')?.value || '';
  const di = document.getElementById('fDataIni').value;
  const df = document.getElementById('fDataFim').value;
  const sort = document.getElementById('fSort').value;
  const showArch = document.getElementById('fShowArchived').checked;
  const hoje = todayStr();

  let list = allLeads.filter(l => {
    if (!showArch && l.arquivado) return false;
    if (!matchesGlobalQuery(l, g)) return false;
    if (cid && !(l.cidade || '').toLowerCase().includes(cid)) return false;
    if (st && l.status !== st) return false;
    if (pr && l.produto !== pr) return false;
    if (or && l.origem !== or) return false;
    if (cntId && String(l.contador_id || '') !== String(cntId)) return false;
    if (di && (l.data_cadastro || '') < di) return false;
    if (df && (l.data_cadastro || '') > df) return false;

    const isOpen = !['Fechado', 'Cancelado', 'Pós-Venda'].includes(l.status);
    if (activeLeadsQuickFilter === 'atrasados') {
      if (!(isOpen && l.proximo_contato && l.proximo_contato < hoje)) return false;
    } else if (activeLeadsQuickFilter === 'hoje') {
      if (!(isOpen && l.proximo_contato === hoje)) return false;
    } else if (activeLeadsQuickFilter === 'parados') {
      if (!isStale(l)) return false;
    } else if (activeLeadsQuickFilter === 'proposta') {
      if (l.status !== 'Proposta') return false;
    } else if (activeLeadsQuickFilter === 'quentes') {
      if (!(isOpen && Number(l.probabilidade ?? 0) >= 70)) return false;
    } else if (activeLeadsQuickFilter === 'contador') {
      if (!(l.origem === 'Contador' || l.contador_id)) return false;
    }
    return true;
  });

  if (sort === 'valor_desc') list.sort((a,b) => (Number(b.valor_fechamento||b.valor_com_perm)||0) - (Number(a.valor_fechamento||a.valor_com_perm)||0));
  else if (sort === 'prox_asc') list.sort((a,b) => (a.proximo_contato || '9999-12-31').localeCompare(b.proximo_contato || '9999-12-31'));
  else if (sort === 'parados_desc') list.sort((a,b) => calcDaysWithoutContact(b.ultimo_contato) - calcDaysWithoutContact(a.ultimo_contato));
  return list;
}

function clearLeadsFilters() {
  activeLeadsQuickFilter = 'todos';
  document.querySelectorAll('#leadsQuickPills .quick-filter-pill').forEach(b => {
    b.classList.toggle('active', b.dataset.qf === 'todos');
  });
  document.getElementById('globalSearch').value = '';
  document.getElementById('fCidade').value = '';
  document.getElementById('fStatus').value = '';
  document.getElementById('fProduto').value = '';
  document.getElementById('fOrigem').value = '';
  if (document.getElementById('fContadorFilter')) document.getElementById('fContadorFilter').value = '';
  document.getElementById('fDataIni').value = '';
  document.getElementById('fDataFim').value = '';
  document.getElementById('fSort').value = 'recente';
  document.getElementById('fShowArchived').checked = false;
  renderLeadsTable();
}

function renderLeadsTable(globalOverride = null) {
  const hoje = todayStr();
  const ativosBase = allLeads.filter(l => !l.arquivado);
  const openBase = ativosBase.filter(l => !['Fechado', 'Cancelado', 'Pós-Venda'].includes(l.status));

  // Atualiza contadores dos chips rápidos
  const setTxt = (id, val) => { const el = document.getElementById(id); if (el) el.textContent = val; };
  setTxt('qfCountTodos', ativosBase.length);
  setTxt('qfCountAtrasados', openBase.filter(l => l.proximo_contato && l.proximo_contato < hoje).length);
  setTxt('qfCountHoje', openBase.filter(l => l.proximo_contato === hoje).length);
  setTxt('qfCountParados', openBase.filter(l => isStale(l)).length);
  setTxt('qfCountProposta', ativosBase.filter(l => l.status === 'Proposta').length);
  setTxt('qfCountQuentes', openBase.filter(l => Number(l.probabilidade ?? 0) >= 70).length);
  setTxt('qfCountContador', ativosBase.filter(l => l.origem === 'Contador' || l.contador_id).length);

  const list = getFilteredLeads(globalOverride);
  const tbody = document.getElementById('leadsTableBody');
  const tfoot = document.getElementById('leadsTableFoot');

  const quentesCount = openBase.filter(l => Number(l.probabilidade ?? 0) >= 70).length;
  const hojeCount = openBase.filter(l => l.proximo_contato === hoje).length;
  const paradosCount = openBase.filter(l => isStale(l)).length;
  const valCarteira = list.filter(l => ['Novo','Negociando','Proposta'].includes(l.status)).reduce((s, l) => s + Number(l.valor_fechamento || l.valor_com_perm || l.valor_sem_perm || 0), 0);

  const summaryEl = document.getElementById('leadsSummaryKpis');
  if (summaryEl) {
    summaryEl.innerHTML = `
      <div class="kpi-card cyber-glow"><div class="kpi-head"><span class="kpi-title">Pipeline em aberto</span><span>💎</span></div><div class="kpi-val">${fmtMoney(valCarteira)}</div><div class="kpi-sub">${list.length} oportunidade(s) exibida(s)</div></div>
      <div class="kpi-card green cyber-glow"><div class="kpi-head"><span class="kpi-title">Leads Quentes (&ge;70%)</span><span>🔥</span></div><div class="kpi-val">${quentesCount}</div><div class="kpi-sub">Alta probabilidade de fechamento</div></div>
      <div class="kpi-card amber cyber-glow"><div class="kpi-head"><span class="kpi-title">Follow-ups de Hoje</span><span>📞</span></div><div class="kpi-val">${hojeCount}</div><div class="kpi-sub">Agendados para contato hoje</div></div>
      <div class="kpi-card danger cyber-glow"><div class="kpi-head"><span class="kpi-title">Sem Contato (&gt;7d)</span><span>⏳</span></div><div class="kpi-val">${paradosCount}</div><div class="kpi-sub">Atenção para resgate imediato</div></div>
    `;
  }
  const countEl = document.getElementById('leadsCountIndicator');
  if (countEl) countEl.textContent = `${list.length} registro(s) encontrado(s)`;

  let sumVal = 0;
  tbody.innerHTML = list.length ? list.map(l => {
    const val = Number(l.valor_fechamento || l.valor_com_perm || l.valor_sem_perm || 0);
    sumVal += val;
    const daysNoContact = calcDaysWithoutContact(l.ultimo_contato);
    const isOpen = !['Fechado','Cancelado','Pós-Venda'].includes(l.status);
    const late = isOpen && l.proximo_contato && l.proximo_contato < hoje;
    const isToday = isOpen && l.proximo_contato === hoje;
    const tags = (l.etiquetas || '').split(',').map(t => t.trim()).filter(Boolean).map(t => `<span class="tag-pill">${t}</span>`).join('');
    const cntName = getContadorNameById(l.contador_id);
    const prob = Math.min(100, Math.max(0, Number(l.probabilidade ?? 30)));
    const probColor = prob >= 70 ? '#10B981' : (prob >= 40 ? '#F59E0B' : '#EF4444');
    const initials = getInitials(l.empresa || l.nome_lead);

    let scBadge = `<span class="urgency-pill ok">${daysNoContact}d</span>`;
    if (isOpen && daysNoContact > 7) scBadge = `<span class="urgency-pill danger">⚠️ ${daysNoContact}d</span>`;
    else if (isOpen && daysNoContact >= 3) scBadge = `<span class="urgency-pill warn">${daysNoContact}d</span>`;

    return `
      <tr class="lead-row-${l.status}" style="cursor:pointer;${l.arquivado ? 'opacity:0.65;' : ''}" onclick="openClientProfile(${l.id})">
        <td>
          <div class="lead-client-cell">
            <div class="lead-avatar">${initials}</div>
            <div>
              <strong>${l.empresa}</strong> ${l.arquivado ? '<span class="tag-pill">Arquivado</span>' : ''}<br>
              <small style="color:var(--text-secondary)">👤 ${l.nome_lead} • ${l.telefone} • <span style="opacity:0.8;">${fmtBR(l.data_cadastro)}</span></small>
              ${tags ? `<br>${tags}` : ''}
            </div>
          </div>
        </td>
        <td><strong>${l.cidade}</strong>/${l.estado}</td>
        <td>
          <strong>${l.produto}</strong><br>
          <small style="color:var(--text-secondary)">${l.origem}</small>
          ${cntName ? `<br><span class="tag-pill">🧮 ${cntName}</span>` : ''}
        </td>
        <td><span class="badge st-${l.status}">${l.status}</span></td>
        <td style="white-space:nowrap;">
          <div class="prob-ring" style="--p:${prob};--c:${probColor};"><span>${prob}%</span></div>
        </td>
        <td>${scBadge}</td>
        <td>${late ? `<span class="urgency-pill danger">${fmtBR(l.proximo_contato)}</span>` : (isToday ? `<span class="urgency-pill warn">HOJE</span>` : fmtBR(l.proximo_contato))}</td>
        <td><strong>${fmtMoney(val)}</strong></td>
        <td style="white-space:nowrap;" onclick="event.stopPropagation()">
          <button type="button" class="btn btn-success btn-sm" title="WhatsApp" onclick="openWhatsApp('${l.whatsapp || l.telefone}','${l.nome_lead}')">💬</button>
          <button type="button" class="btn btn-outline btn-sm" title="Ficha 360°" onclick="openClientProfile(${l.id})">👁️</button>
          <button type="button" class="btn btn-outline btn-sm" title="Editar" onclick="openLeadModal(${l.id})">✏️</button>
          <button type="button" class="btn btn-danger btn-sm" title="Excluir" onclick="deleteLead(${l.id})">🗑️</button>
        </td>
      </tr>
    `;
  }).join('') : '<tr><td colspan="9" style="text-align:center;color:var(--text-secondary);padding:20px;">Nenhum lead encontrado.</td></tr>';

  tfoot.innerHTML = list.length ? `
    <tr>
      <td colspan="7">TOTAL (${list.length} registros exibidos)</td>
      <td>${fmtMoney(sumVal)}</td>
      <td></td>
    </tr>
  ` : '';
}

function openClientProfile(id) {
  const l = allLeads.find(x => x.id === id);
  if (!l) return;

  const prob = Math.min(100, Math.max(0, Number(l.probabilidade ?? 30)));
  const propVal = Number(l.valor_fechamento || l.valor_com_perm || l.valor_sem_perm || 0);
  const daysNoContact = calcDaysWithoutContact(l.ultimo_contato);
  const comInfo = calcCommissionBreakdown(l);
  const cntName = getContadorNameById(l.contador_id);
  const tagsHtml = (l.etiquetas || '').split(',').map(t => t.trim()).filter(Boolean)
    .map(t => `<span class="tag-pill">${t}</span>`).join('') || '<span style="color:var(--text-muted);font-size:12px;">Sem etiquetas</span>';

  const pipelineStages = ['Novo', 'Negociando', 'Proposta', 'Fechado', 'Pós-Venda'];
  const currentIdx = pipelineStages.indexOf(l.status);
  const isLost = l.status === 'Cancelado';

  const stageTrackHtml = `
    <div class="profile-stage-track">
      ${pipelineStages.map((st, idx) => {
        let cls = '';
        if (!isLost) {
          if (idx < currentIdx) cls = 'passed';
          else if (idx === currentIdx) cls = 'current';
        }
        return `<div class="stage-step ${cls}">${idx < currentIdx && !isLost ? '✓ ' : ''}${st}</div>`;
      }).join('')}
      <div class="stage-step ${isLost ? 'lost' : ''}">${isLost ? '✕ Cancelado' : 'Cancelado'}</div>
    </div>
  `;

  document.getElementById('profileTitle').textContent = `Ficha 360° — ${l.empresa}`;
  document.getElementById('btnProfileWhats').onclick = () => openWhatsApp(l.whatsapp || l.telefone, l.nome_lead);
  document.getElementById('btnProfileEdit').onclick = () => { closeClientProfile(); openLeadModal(l.id, 1); };

  const histHtml = (l.historico && l.historico.length) ? `<div class="timeline-list">` + l.historico.map(h => `
    <div class="timeline-node">
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:4px;">
        <strong style="color:var(--bema-cyan-bright);font-size:12.5px;">${h.tipo || 'Interação'} • ${h.resultado || ''}</strong>
        <small style="color:var(--text-secondary);">${fmtBR(h.data_hora)}</small>
      </div>
      <div style="font-size:12.5px;color:var(--text-primary);margin-bottom:3px;">${h.descricao}</div>
      ${h.proxima_acao ? `<small style="color:var(--text-secondary);">➡️ Próxima ação: <strong>${h.proxima_acao}</strong></small>` : ''}
      ${h.observacoes ? `<br><small style="color:var(--text-muted);">📎 ${h.observacoes}</small>` : ''}
    </div>
  `).join('') + `</div>` : '<small style="color:var(--text-secondary)">Nenhuma interação registrada neste lead ainda.</small>';

  document.getElementById('clientProfileBody').innerHTML = `
    <div class="profile-hero">
      <div class="profile-hero-left">
        <div class="profile-hero-avatar">${getInitials(l.empresa || l.nome_lead)}</div>
        <div>
          <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
            <h3 style="font-size:18px;font-weight:900;">${l.empresa}</h3>
            <span class="badge st-${l.status}">${l.status}</span>
            ${l.arquivado ? '<span class="tag-pill">Arquivado</span>' : ''}
          </div>
          <p style="font-size:12.5px;color:var(--text-secondary);margin-top:3px;">
            👤 <strong>${l.nome_lead}</strong> • 📞 ${l.telefone} • 📍 ${l.cidade}/${l.estado}
          </p>
          <div style="margin-top:6px;">${tagsHtml}</div>
        </div>
      </div>
      <div style="display:flex;gap:7px;flex-wrap:wrap;">
        ${['Fechado', 'Pós-Venda'].includes(l.status) ? `<button type="button" class="btn btn-success btn-sm" onclick="gerarFichaPedidoSeguro(${l.id})">📄 Gerar Ficha de Pedido</button>` : ''}
        <button type="button" class="btn btn-outline btn-sm" onclick="closeClientProfile(); openLeadModal(${l.id}, 3)">➕ Registrar Interação</button>
        <button type="button" class="btn btn-navy btn-sm" onclick="closeClientProfile(); openLeadModal(${l.id}, 4)">🏆 Fechamento</button>
      </div>
    </div>

    ${stageTrackHtml}

    <div class="profile-mini-kpis">
      <div class="profile-mini-box"><small>Valor Negociado / Fechado</small><strong>${fmtMoney(propVal)}</strong></div>
      <div class="profile-mini-box"><small>Probabilidade</small><strong style="color:var(--bema-cyan-bright);">${prob}%</strong></div>
      <div class="profile-mini-box"><small>Comissão Total</small><strong style="color:var(--success);">${fmtMoney(comInfo.totalComissao)}</strong></div>
      <div class="profile-mini-box"><small>Tempo sem Contato</small><strong style="color:${daysNoContact > 7 ? '#EF4444' : 'var(--text-primary)'};">${daysNoContact} dia(s)</strong></div>
    </div>

    <div class="grid-2">
      <div class="hist-box" style="margin-top:0;">
        <h4 style="color:var(--bema-cyan-bright);margin-bottom:8px;">🏢 Dados Cadastrais</h4>
        <div style="font-size:12.5px;line-height:1.8;">
          <strong>Contato:</strong> ${l.nome_lead}<br>
          <strong>Razão Social:</strong> ${l.razao_social || '—'}<br>
          <strong>CNPJ:</strong> ${l.cnpj || '—'}<br>
          <strong>Telefone / Whats:</strong> ${l.telefone} / ${l.whatsapp || '—'}<br>
          <strong>E-mail:</strong> ${l.email || '—'}<br>
          <strong>Cidade / UF:</strong> ${l.cidade}/${l.estado}<br>
          <strong>Endereço:</strong> ${l.endereco || '—'}
        </div>
      </div>
      <div class="hist-box" style="margin-top:0;">
        <h4 style="color:var(--bema-cyan-bright);margin-bottom:8px;">💼 Dados Comerciais &amp; Fechamento</h4>
        <div style="font-size:12.5px;line-height:1.8;">
          <strong>Produto:</strong> ${l.produto} ${l.produto_vendido ? `(Vendido: ${l.produto_vendido})` : ''}<br>
          <strong>Origem:</strong> ${l.origem} • <strong>Resp.:</strong> ${l.responsavel || 'Pedro Ivo'}<br>
          <strong>Contador Indicador:</strong> ${cntName ? `<span class="tag-pill">🧮 ${cntName}</span>` : 'Nenhum / Direto'}<br>
          <strong>Prop. Sem Perm.:</strong> ${fmtMoney(l.valor_sem_perm)} • <strong>Com Perm.:</strong> ${fmtMoney(l.valor_com_perm)}<br>
          <strong>Valor Fechado:</strong> <strong style="color:var(--success);">${fmtMoney(l.valor_fechamento)}</strong><br>
          <strong>Prev. Fech.:</strong> ${fmtBR(l.data_prevista_fechamento)} • <strong>Data Venda:</strong> ${fmtBR(l.data_fechamento)}<br>
          <strong>Condições:</strong> ${l.condicoes_comerciais || '—'} ${l.condicoes_pagamento ? `(${l.condicoes_pagamento})` : ''}<br>
          <strong>Próx. Contato:</strong> ${fmtBR(l.proximo_contato)}<br>
          <strong>Observações:</strong> ${l.observacoes || '—'}
          ${l.motivo_perda ? `<br><strong style="color:#FCA5A5;">Motivo Perda:</strong> ${l.motivo_perda}` : ''}
        </div>
      </div>
    </div>
    <div class="hist-box">
      <h4 style="color:var(--bema-cyan-bright);margin-bottom:10px;">📜 Linha do Tempo &amp; Histórico de Interações (${(l.historico || []).length})</h4>
      <div style="max-height:240px;overflow-y:auto;">${histHtml}</div>
    </div>
  `;
  document.getElementById('clientProfileModal').classList.add('open');
}
function closeClientProfile() { document.getElementById('clientProfileModal').classList.remove('open'); }

/* ==========================================================================
   MODAL CADASTRO / EDIÇÃO DE LEAD EM 4 ETAPAS (STEPPER, PRODUCT CARDS, SLIDÔMETRO)
   ========================================================================== */
const LEAD_STEP_ICONS = { 1: '👤', 2: '💼', 3: '📅', 4: '🏆' };

function switchLeadFormTab(tabNum, btnEl = null) {
  currentLeadTab = tabNum;
  [1, 2, 3, 4].forEach(n => {
    const pane = document.getElementById('leadTab' + n);
    if (pane) pane.classList.toggle('active', n === tabNum);
  });

  // Atualiza visual stepper com barra de progresso em gradiente e checkmarks
  const items = document.querySelectorAll('#leadModalStepper .lead-step-item');
  items.forEach((item, idx) => {
    const step = idx + 1;
    const circle = item.querySelector('.lead-step-circle');
    item.classList.toggle('active', step === tabNum);
    item.classList.toggle('completed', step < tabNum);
    if (circle) {
      if (step < tabNum) circle.textContent = '✓';
      else circle.textContent = LEAD_STEP_ICONS[step] || step;
    }
  });

  const fill = document.getElementById('leadStepperFill');
  if (fill) {
    const pct = ((tabNum - 1) / 3) * 100;
    fill.style.width = pct + '%';
  }

  const counter = document.getElementById('leadStepCounterLabel');
  if (counter) counter.textContent = `Etapa ${tabNum} de 4`;

  const prevBtn = document.getElementById('btnLeadPrevStep');
  const nextBtn = document.getElementById('btnLeadNextStep');
  if (prevBtn) prevBtn.disabled = tabNum === 1;
  if (nextBtn) nextBtn.style.display = tabNum < 4 ? 'inline-flex' : 'none';
}

function stepLeadTab(delta) {
  const next = Math.min(4, Math.max(1, currentLeadTab + delta));
  switchLeadFormTab(next);
}

function selectLeadProductCard(produto, btnEl = null) {
  const sel = document.getElementById('f_produto');
  if (sel) sel.value = produto;
  document.querySelectorAll('#leadProductCards .product-select-card').forEach(c => {
    c.classList.toggle('active', c.dataset.product === produto);
  });
  if (btnEl) btnEl.classList.add('active');
}

function syncLeadProductCardsFromSelect() {
  const val = document.getElementById('f_produto')?.value || 'Software';
  document.querySelectorAll('#leadProductCards .product-select-card').forEach(c => {
    c.classList.toggle('active', c.dataset.product === val);
  });
}

function updateProbSliderUI(val) {
  const n = Math.min(100, Math.max(0, Number(val) || 0));
  const input = document.getElementById('f_probabilidade');
  if (input && Number(input.value) !== n) input.value = n;

  const badge = document.getElementById('f_prob_badge');
  const color = n >= 70 ? '#10B981' : (n >= 40 ? '#F59E0B' : '#EF4444');
  if (input) {
    input.style.background = `linear-gradient(90deg, ${color} 0%, ${color} ${n}%, var(--border-subtle) ${n}%, var(--border-subtle) 100%)`;
  }
  if (badge) {
    badge.classList.remove('low', 'mid', 'high');
    if (n >= 70) {
      badge.classList.add('high');
      badge.textContent = `${n}% • Alta`;
    } else if (n >= 40) {
      badge.classList.add('mid');
      badge.textContent = `${n}% • Média`;
    } else {
      badge.classList.add('low');
      badge.textContent = `${n}% • Baixa`;
    }
  }
}

function appendLeadChip(inputId, text, sep = ', ') {
  const el = document.getElementById(inputId);
  if (!el) return;
  const cur = el.value.trim();
  if (!cur) {
    el.value = text;
  } else {
    const parts = cur.split(sep.trim()).map(p => p.trim().toLowerCase());
    if (!parts.includes(text.toLowerCase())) {
      el.value = cur + sep + text;
    }
  }
  el.focus();
}

function setLeadClosingStatus(status) {
  const sel = document.getElementById('f_status');
  if (sel) sel.value = status;
  handleStatusChangeInModal();
  if (status === 'Fechado' || status === 'Pós-Venda') {
    updateProbSliderUI(100);
    autoCalcModalCommission();
  } else if (status === 'Cancelado') {
    updateProbSliderUI(0);
  }
}

function handleStatusChangeInModal() {
  const st = document.getElementById('f_status').value;
  if (['Fechado', 'Pós-Venda'].includes(st) && !document.getElementById('f_data_fechamento').value) {
    document.getElementById('f_data_fechamento').value = todayStr();
  }
  const btnFp = document.getElementById('btnModalFichaPedido');
  if (btnFp) {
    btnFp.style.display = ['Fechado', 'Pós-Venda'].includes(st) ? 'inline-flex' : 'none';
  }
  const lossGroup = document.getElementById('lossReasonGroup');
  if (lossGroup) {
    lossGroup.style.display = (st === 'Cancelado') ? 'flex' : 'none';
  }
  // Sincroniza botões visuais da Etapa 4
  document.querySelectorAll('#closingStatusGrid .closing-status-btn').forEach(b => {
    b.classList.toggle('active', b.dataset.status === st);
  });
}

function autoCalcModalCommission() {
  const vf = Number(document.getElementById('f_valor_fechamento').value) || 0;
  const prod = document.getElementById('f_produto_vendido').value || document.getElementById('f_produto').value;
  let com = 0;
  if (prod === 'Software') com = vf * 1.5;
  else if (prod === 'Equipamentos') com = vf * 0.03;
  document.getElementById('f_comissao_valor').value = com.toFixed(2);
}

function openLeadModal(id = null, initialTab = 1) {
  document.getElementById('leadForm').reset();
  document.getElementById('leadId').value = '';
  document.getElementById('sourceProspeccaoId').value = '';
  document.getElementById('f_data_cadastro').value = todayStr();
  document.getElementById('f_ultimo_contato').value = todayStr();
  document.getElementById('f_responsavel').value = 'Pedro Ivo';
  document.getElementById('f_contador_id').value = '';
  document.getElementById('historicoSection').style.display = 'none';
  const cnpjFb = document.getElementById('cnpjStatusFeedback');
  if (cnpjFb) { cnpjFb.className = 'cnpj-status-feedback'; cnpjFb.textContent = ''; }

  document.getElementById('modalTitle').textContent = 'Cadastrar Novo Lead';
  document.getElementById('modalSubTitle').textContent = 'Preencha as etapas comerciais para manter o pipeline sempre atualizado';
  switchLeadFormTab(initialTab);
  selectLeadProductCard('Software');
  updateProbSliderUI(30);

  if (id) {
    const l = allLeads.find(x => x.id === id);
    if (l) {
      document.getElementById('modalTitle').textContent = `Editar Lead — ${l.empresa}`;
      document.getElementById('modalSubTitle').textContent = `${l.nome_lead} • ${l.cidade}/${l.estado} • Etapa: ${l.status}`;
      document.getElementById('leadId').value = l.id;
      document.getElementById('f_nome_lead').value = l.nome_lead || '';
      document.getElementById('f_empresa').value = l.empresa || '';
      document.getElementById('f_razao_social').value = l.razao_social || '';
      document.getElementById('f_cnpj').value = l.cnpj || '';
      document.getElementById('f_telefone').value = l.telefone || '';
      document.getElementById('f_whatsapp').value = l.whatsapp || '';
      document.getElementById('f_email').value = l.email || '';
      document.getElementById('f_cidade').value = l.cidade || '';
      document.getElementById('f_estado').value = l.estado || 'GO';
      document.getElementById('f_etiquetas').value = l.etiquetas || '';
      document.getElementById('f_endereco').value = l.endereco || '';

      document.getElementById('f_produto').value = l.produto || 'Software';
      syncLeadProductCardsFromSelect();
      document.getElementById('f_origem').value = l.origem || 'Indicação';
      document.getElementById('f_contador_id').value = l.contador_id || '';
      document.getElementById('f_status').value = l.status || 'Novo';
      document.getElementById('f_valor_sem_perm').value = l.valor_sem_perm || 0;
      document.getElementById('f_valor_com_perm').value = l.valor_com_perm || 0;
      const prob = l.probabilidade ?? 30;
      document.getElementById('f_probabilidade').value = prob;
      updateProbSliderUI(prob);
      document.getElementById('f_data_prevista_fechamento').value = l.data_prevista_fechamento || '';
      document.getElementById('f_condicoes_comerciais').value = l.condicoes_comerciais || '';

      document.getElementById('f_data_cadastro').value = l.data_cadastro || todayStr();
      document.getElementById('f_ultimo_contato').value = l.ultimo_contato || todayStr();
      document.getElementById('f_proximo_contato').value = l.proximo_contato || '';
      document.getElementById('f_responsavel').value = l.responsavel || 'Pedro Ivo';
      document.getElementById('f_observacoes').value = l.observacoes || '';

      document.getElementById('f_data_fechamento').value = l.data_fechamento || '';
      document.getElementById('f_valor_fechamento').value = l.valor_fechamento || 0;
      document.getElementById('f_produto_vendido').value = l.produto_vendido || '';
      document.getElementById('f_condicoes_pagamento').value = l.condicoes_pagamento || '';
      document.getElementById('f_comissao_valor').value = l.comissao_valor || 0;
      document.getElementById('f_arquivado').checked = Boolean(l.arquivado);
      document.getElementById('f_motivo_perda').value = l.motivo_perda || '';

      document.getElementById('historicoSection').style.display = 'block';
      document.getElementById('h_prox').value = l.proximo_contato || '';
      renderLeadHistoryList(l.historico || []);
    }
  }
  handleStatusChangeInModal();
  document.getElementById('leadModal').classList.add('open');
}

function closeLeadModal() { document.getElementById('leadModal').classList.remove('open'); }

function renderLeadHistoryList(list) {
  document.getElementById('historicoList').innerHTML = list.length ? list.map(h => `
    <div class="hist-item">
      <strong>${fmtBR(h.data_hora)} • ${h.tipo || 'Contato'} (${h.resultado || ''})</strong>: ${h.descricao}
      ${h.proxima_acao ? `<br><span>➡️ Próx.: ${h.proxima_acao}</span>` : ''}
      ${h.observacoes ? `<br><span>📎 ${h.observacoes}</span>` : ''}
    </div>
  `).join('') : '<small style="color:var(--text-secondary)">Nenhuma interação registrada ainda.</small>';
}

async function addHistoryEntry() {
  const leadId = Number(document.getElementById('leadId').value);
  const desc = document.getElementById('h_desc').value.trim();
  const prox = document.getElementById('h_prox').value || null;
  if (!leadId || !desc) return notify('Informe o resumo da conversa.', 'warning');

  const { error } = await sbClient.from('historico').insert({
    lead_id: leadId,
    user_id: currentUser.id,
    data_hora: todayStr(),
    tipo: document.getElementById('h_tipo').value,
    resultado: document.getElementById('h_resultado').value,
    descricao: desc,
    proxima_acao: document.getElementById('h_prox_acao').value.trim() || null,
    observacoes: document.getElementById('h_obs').value.trim() || null
  });
  if (error) return notify('Erro ao salvar histórico: ' + error.message, 'error');

  await sbClient.from('leads').update({ ultimo_contato: todayStr(), proximo_contato: prox }).eq('id', leadId);
  document.getElementById('f_proximo_contato').value = prox || '';
  document.getElementById('h_desc').value = '';
  document.getElementById('h_prox_acao').value = '';
  document.getElementById('h_obs').value = '';
  notify('Interação registrada e agenda atualizada!', 'success');
  await loadData();
  const updated = allLeads.find(x => x.id === leadId);
  if (updated) renderLeadHistoryList(updated.historico || []);
}

/* ==========================================================================
   BUSCA GRATUITA DE CNPJ NO CADASTRO DE LEAD (PUBLICA.CNPJ.WS -> BRASILAPI)
   ========================================================================== */
function formatLeadCnpjMask(val) {
  if (typeof formatCnpjMask === 'function') return formatCnpjMask(val);
  const d = String(val || '').replace(/\D/g, '');
  if (d.length !== 14) return val || '';
  return `${d.slice(0,2)}.${d.slice(2,5)}.${d.slice(5,8)}/${d.slice(8,12)}-${d.slice(12,14)}`;
}

async function buscarCnpjParaLead() {
  const input = document.getElementById('f_cnpj');
  const btn = document.getElementById('btnBuscarCnpjLead');
  const fb = document.getElementById('cnpjStatusFeedback');
  const cnpjLimpo = String(input?.value || '').replace(/\D/g, '');

  if (cnpjLimpo.length !== 14) {
    if (fb) {
      fb.className = 'cnpj-status-feedback err';
      fb.textContent = '⚠️ Informe um CNPJ válido com 14 dígitos.';
    }
    if (typeof notify === 'function') notify('Informe um CNPJ válido com 14 dígitos.', 'warning');
    return;
  }

  const origText = btn ? btn.innerHTML : '';
  if (btn) {
    btn.disabled = true;
    btn.innerHTML = '<span class="cnpj-spinner"></span> Buscando...';
  }
  if (fb) {
    fb.className = 'cnpj-status-feedback';
    fb.textContent = '';
  }

  const setVal = (id, val) => {
    const el = document.getElementById(id);
    if (el && val !== undefined && val !== null && String(val).trim() !== '') {
      el.value = String(val).trim();
    }
  };

  try {
    let filled = false;
    let fonte = 'Receita Federal';
    try {
      const resp = await fetch(`https://publica.cnpj.ws/cnpj/${cnpjLimpo}`);
      if (resp.ok) {
        const d = await resp.json();
        const est = d.estabelecimento || {};
        setVal('f_cnpj', formatLeadCnpjMask(cnpjLimpo));
        if (d.razao_social) setVal('f_razao_social', d.razao_social.toUpperCase());
        if (est.nome_fantasia) setVal('f_empresa', est.nome_fantasia.toUpperCase());
        if (est.email) setVal('f_email', est.email.toLowerCase());

        const logParts = [est.tipo_logradouro, est.logradouro].filter(Boolean).join(' ');
        const endBase = [logParts, est.numero, est.complemento].filter(Boolean).join(', ');
        const endFull = [endBase, est.bairro ? `BAIRRO ${est.bairro}` : '', est.cep ? `CEP ${est.cep}` : ''].filter(Boolean).join(' - ');
        if (endFull) setVal('f_endereco', endFull.toUpperCase());

        if (est.cidade?.nome) setVal('f_cidade', est.cidade.nome.toUpperCase());
        if (est.estado?.sigla) setVal('f_estado', est.estado.sigla.toUpperCase());

        const fone1 = [est.ddd1, est.telefone1].filter(Boolean).join('');
        if (fone1 && !document.getElementById('f_telefone')?.value.trim()) {
          setVal('f_telefone', fone1);
          const telEl = document.getElementById('f_telefone');
          if (telEl && typeof maskPhone === 'function') maskPhone(telEl);
        }

        filled = true;
        fonte = 'publica.cnpj.ws';
      }
    } catch (e1) {
      console.warn('[CNPJ Lead] publica.cnpj.ws indisponível, tentando BrasilAPI...', e1);
    }

    if (!filled) {
      const resp2 = await fetch(`https://brasilapi.com.br/api/cnpj/v1/${cnpjLimpo}`);
      if (!resp2.ok) throw new Error('CNPJ não encontrado nas bases públicas.');
      const d = await resp2.json();
      setVal('f_cnpj', formatLeadCnpjMask(cnpjLimpo));
      if (d.razao_social) setVal('f_razao_social', d.razao_social.toUpperCase());
      if (d.nome_fantasia) setVal('f_empresa', d.nome_fantasia.toUpperCase());
      if (d.email) setVal('f_email', d.email.toLowerCase());

      const endBase = [d.descricao_tipo_de_logradouro, d.logradouro, d.numero, d.complemento].filter(Boolean).join(' ');
      const endFull = [endBase, d.bairro ? `BAIRRO ${d.bairro}` : '', d.cep ? `CEP ${d.cep}` : ''].filter(Boolean).join(' - ');
      if (endFull) setVal('f_endereco', endFull.toUpperCase());

      if (d.municipio) setVal('f_cidade', d.municipio.toUpperCase());
      if (d.uf) setVal('f_estado', d.uf.toUpperCase());

      if (d.ddd_telefone_1 && !document.getElementById('f_telefone')?.value.trim()) {
        setVal('f_telefone', d.ddd_telefone_1);
        const telEl = document.getElementById('f_telefone');
        if (telEl && typeof maskPhone === 'function') maskPhone(telEl);
      }

      filled = true;
      fonte = 'BrasilAPI';
    }

    if (fb) {
      fb.className = 'cnpj-status-feedback ok';
      fb.textContent = `✓ Dados preenchidos automaticamente (${fonte})`;
    }
    if (typeof notify === 'function') notify('Dados do CNPJ preenchidos com sucesso!', 'success');
  } catch (err) {
    if (fb) {
      fb.className = 'cnpj-status-feedback err';
      fb.textContent = '✕ ' + (err?.message || 'Erro ao consultar CNPJ.');
    }
    if (typeof notify === 'function') notify('Erro ao buscar CNPJ: ' + (err?.message || err), 'error');
  } finally {
    if (btn) { btn.disabled = false; btn.innerHTML = origText; }
  }
}
window.buscarCnpjParaLead = buscarCnpjParaLead;

async function saveLead(e) {
  e.preventDefault();
  const id = document.getElementById('leadId').value;
  const sourceProspId = document.getElementById('sourceProspeccaoId').value;
  const status = document.getElementById('f_status').value;
  const prod = document.getElementById('f_produto').value;
  const prodVend = document.getElementById('f_produto_vendido').value || prod;
  let valFech = Number(document.getElementById('f_valor_fechamento').value) || 0;
  if (['Fechado','Pós-Venda'].includes(status) && valFech === 0) {
    valFech = Number(document.getElementById('f_valor_com_perm').value) || Number(document.getElementById('f_valor_sem_perm').value) || 0;
  }

  let dataFech = document.getElementById('f_data_fechamento').value || null;
  if (['Fechado','Pós-Venda'].includes(status) && !dataFech) dataFech = todayStr();

  const tel = document.getElementById('f_telefone').value, zap = document.getElementById('f_whatsapp').value;
  if (!telValido(tel) || (zap.trim() && !telValido(zap))) return notify('Telefone ou WhatsApp incompleto. Confira o DDD e os dígitos.', 'warning', 6000);

  const payload = {
    user_id: currentUser.id,
    data_cadastro: document.getElementById('f_data_cadastro').value || todayStr(),
    nome_lead: document.getElementById('f_nome_lead').value.trim(),
    empresa: document.getElementById('f_empresa').value.trim(),
    razao_social: document.getElementById('f_razao_social').value.trim() || null,
    cnpj: document.getElementById('f_cnpj').value.trim() || null,
    telefone: document.getElementById('f_telefone').value.trim(),
    whatsapp: document.getElementById('f_whatsapp').value.trim() || null,
    email: document.getElementById('f_email').value.trim() || null,
    cidade: normCidade(document.getElementById('f_cidade').value),
    estado: document.getElementById('f_estado').value,
    endereco: document.getElementById('f_endereco').value.trim() || null,
    etiquetas: document.getElementById('f_etiquetas').value.trim() || null,
    produto: prod,
    origem: document.getElementById('f_origem').value,
    contador_id: Number(document.getElementById('f_contador_id')?.value) || null,
    status: status,
    valor_sem_perm: Number(document.getElementById('f_valor_sem_perm').value) || 0,
    valor_com_perm: Number(document.getElementById('f_valor_com_perm').value) || 0,
    probabilidade: ['Fechado','Pós-Venda'].includes(status) ? 100 : status === 'Cancelado' ? 0 : Number(document.getElementById('f_probabilidade').value) || 0,
    data_prevista_fechamento: document.getElementById('f_data_prevista_fechamento').value || null,
    condicoes_comerciais: document.getElementById('f_condicoes_comerciais').value.trim() || null,
    ultimo_contato: document.getElementById('f_ultimo_contato').value || todayStr(),
    proximo_contato: document.getElementById('f_proximo_contato').value || null,
    responsavel: document.getElementById('f_responsavel').value.trim() || 'Pedro Ivo',
    observacoes: document.getElementById('f_observacoes').value.trim() || null,
    data_fechamento: dataFech,
    valor_fechamento: valFech,
    produto_vendido: prodVend,
    condicoes_pagamento: document.getElementById('f_condicoes_pagamento').value.trim() || null,
    comissao_valor: Number(document.getElementById('f_comissao_valor').value) || 0,
    arquivado: document.getElementById('f_arquivado').checked,
    motivo_perda: document.getElementById('f_motivo_perda').value.trim() || null
  };

  if (id) {
    const { data: salvo, error } = await sbClient.from('leads').update(payload).eq('id', Number(id)).select().single();
    if (error) return notify('Erro ao atualizar lead: ' + error.message, 'error', 6000);
    mostrarLeadSalvo(salvo);
    notify('Lead atualizado com sucesso!', 'success');
  } else {
    const { data: insertedLead, error } = await sbClient.from('leads').insert(payload).select().single();
    if (error) return notify('Erro ao cadastrar lead: ' + error.message, 'error', 6000);
    if (insertedLead) {
      await sbClient.from('historico').insert({
        lead_id: insertedLead.id, user_id: currentUser.id, data_hora: todayStr(),
        tipo: sourceProspId ? 'Conversão de Prospecção' : 'Cadastro',
        resultado: 'Lead Criado',
        descricao: sourceProspId ? 'Lead gerado a partir de visita de prospecção em campo.' : 'Lead cadastrado no CRM Pedro Ivo.'
      });
      if (sourceProspId) {
        await sbClient.from('prospeccoes').update({ convertido_lead_id: insertedLead.id }).eq('id', Number(sourceProspId));
      }
    }
    mostrarLeadSalvo(insertedLead);
    notify(sourceProspId ? 'Prospecção convertida em Lead com sucesso!' : 'Novo lead cadastrado com sucesso!', 'success');
  }

  closeLeadModal();
  loadData(); // atualiza o restante em segundo plano
}

function mostrarLeadSalvo(salvo) {
  if (!salvo) return;
  limpar([salvo]);
  const i = allLeads.findIndex(l => l.id === salvo.id);
  if (i >= 0) allLeads[i] = { ...salvo, historico: allLeads[i].historico };
  else allLeads.unshift({ ...salvo, historico: [] });
  renderLeadsTable();
}

async function deleteLead(id) {
  if (!confirm('Deseja realmente excluir este lead e seu histórico?')) return;
  const { error } = await sbClient.from('leads').delete().eq('id', id);
  if (error) return notify('Erro ao excluir: ' + error.message, 'error');
  notify('Lead excluído.', 'info');
  await loadData();
}

function gerarFichaPedidoSeguro(leadId) {
  try {
    if (typeof openFichaPedidoModal === 'function') {
      openFichaPedidoModal(leadId);
    } else if (typeof window.openFichaPedidoModal === 'function') {
      window.openFichaPedidoModal(leadId);
    } else {
      console.error('[Ficha 360] openFichaPedidoModal não encontrada. Verifique se js/14-print-pedido.js foi carregado.');
      if (typeof notify === 'function') {
        notify('Erro: módulo da Ficha de Pedido (14-print-pedido.js) não está carregado.', 'error', 6000);
      }
    }
  } catch (err) {
    console.error('[Ficha 360] Erro ao abrir Ficha de Pedido:', err);
    if (typeof notify === 'function') {
      notify('Erro ao abrir Ficha de Pedido: ' + (err?.message || err), 'error', 6000);
    }
  }
}
window.gerarFichaPedidoSeguro = gerarFichaPedidoSeguro;
