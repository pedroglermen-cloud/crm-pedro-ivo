/* ==========================================================================
   COMISSÕES FINANCEIRAS — v20261218com2
   (Apenas Software e Equipamentos • Migração BD não gera comissão)
   ========================================================================== */
function clearCommissionFilters() {
  const ids = ['cSearchFilter', 'cStatusFilter', 'cProdutoFilter', 'cMonthFilter', 'cRecebimentoFilter'];
  ids.forEach(id => {
    const el = document.getElementById(id);
    if (el) el.value = '';
  });
  renderCommissions();
}

function getFilteredCommissionsList() {
  const searchF = (document.getElementById('cSearchFilter')?.value || '').trim().toLowerCase();
  const stF = document.getElementById('cStatusFilter')?.value || '';
  const prF = document.getElementById('cProdutoFilter')?.value || '';
  const moF = document.getElementById('cMonthFilter')?.value || '';
  const recF = document.getElementById('cRecebimentoFilter')?.value || '';

  return allLeads.filter(l => {
    if (!['Fechado', 'Pós-Venda'].includes(l.status)) return false;
    const prod = l.produto_vendido || l.produto;
    // Migração BD não gera comissão — excluir da tela de comissões
    if (prod === 'Migração BD') return false;
    if (stF && l.status !== stF) return false;
    if (prF && prod !== prF) return false;
    if (moF && !(l.data_fechamento || l.data_cadastro || '').startsWith(moF)) return false;

    if (searchF) {
      const hay = `${l.empresa || ''} ${l.nome_lead || ''} ${l.cnpj || ''} ${l.cidade || ''}`.toLowerCase();
      if (!hay.includes(searchF)) return false;
    }

    const c = calcCommissionBreakdown(l);
    if (recF === 'ATRASADO' && !c.atrasado) return false;
    if (recF === 'A_RECEBER' && c.aReceber <= 0) return false;
    if (recF === 'PAGO' && c.aReceber > 0) return false;
    if (recF === 'PARCIAL' && !(c.pago > 0 && c.aReceber > 0)) return false;
    return true;
  });
}

function isDatePast(dateStr) {
  if (!dateStr) return false;
  return dateStr < todayStr();
}

function renderCommissions() {
  const list = getFilteredCommissionsList();
  let sumVendas = 0, sumComTotal = 0, sumComPaga = 0, sumComReceber = 0, sumAtrasadas = 0;
  let softPago = 0, softPend = 0, softQtd = 0;
  let equipPago = 0, equipPend = 0, equipQtd = 0;

  const tbody = document.getElementById('commissionsTableBody');
  const countInd = document.getElementById('comCountIndicator');
  if (countInd) countInd.textContent = `${list.length} venda(s) comissionável(is)`;

  tbody.innerHTML = list.length ? list.map(l => {
    const prod = l.produto_vendido || l.produto;
    const c = calcCommissionBreakdown(l);
    sumVendas += c.valorFechamento;
    sumComTotal += c.totalComissao;
    sumComPaga += c.pago;
    sumComReceber += c.aReceber;
    if (c.atrasado) sumAtrasadas += c.aReceber;

    if (prod === 'Software') {
      softPago += c.pago;
      softPend += c.aReceber;
      softQtd++;
    } else if (prod === 'Equipamentos') {
      equipPago += c.pago;
      equipPend += c.aReceber;
      equipQtd++;
    }

    const pctPago = c.totalComissao > 0 ? Math.min(100, Math.round((c.pago / c.totalComissao) * 100)) : 0;

    let parcelasHtml = '—';
    if (prod === 'Software') {
      const p1Late = !l.comissao_1a_paga && isDatePast(c.prev1);
      const p2Late = !l.comissao_2a_paga && isDatePast(c.prev2);
      parcelasHtml = `
        <div class="com-parcelas-stack">
          <label class="check-pill com-check-pill ${l.comissao_1a_paga ? 'checked' : ''} ${p1Late ? 'is-late' : ''}">
            <input type="checkbox" ${l.comissao_1a_paga ? 'checked' : ''} onchange="toggleComCheckbox(${l.id}, 'comissao_1a_paga', this.checked)">
            <span>1ª (100%): <strong>${fmtMoney(c.v1)}</strong> <small class="com-prev-date">(Prev: ${fmtBR(c.prev1)})</small></span>
            ${p1Late ? '<span class="com-late-tag">ATRASADA</span>' : ''}
          </label>
          <label class="check-pill com-check-pill ${l.comissao_2a_paga ? 'checked' : ''} ${p2Late ? 'is-late' : ''}">
            <input type="checkbox" ${l.comissao_2a_paga ? 'checked' : ''} onchange="toggleComCheckbox(${l.id}, 'comissao_2a_paga', this.checked)">
            <span>2ª (50%): <strong>${fmtMoney(c.v2)}</strong> <small class="com-prev-date">(Prev: ${fmtBR(c.prev2)})</small></span>
            ${p2Late ? '<span class="com-late-tag">ATRASADA</span>' : ''}
          </label>
        </div>
      `;
    } else if (prod === 'Equipamentos') {
      const eLate = !l.comissao_equip_paga && isDatePast(c.prevE);
      parcelasHtml = `
        <label class="check-pill com-check-pill ${l.comissao_equip_paga ? 'checked' : ''} ${eLate ? 'is-late' : ''}">
          <input type="checkbox" ${l.comissao_equip_paga ? 'checked' : ''} onchange="toggleComCheckbox(${l.id}, 'comissao_equip_paga', this.checked)">
          <span>3% Equip.: <strong>${fmtMoney(c.ve)}</strong> <small class="com-prev-date">(Prev: ${fmtBR(c.prevE)})</small></span>
          ${eLate ? '<span class="com-late-tag">ATRASADA</span>' : ''}
        </label>
      `;
    }

    const statusBadgeClass = c.atrasado ? 'is-late' : (c.aReceber <= 0 ? 'is-ok' : (c.pago > 0 ? 'is-parcial' : 'is-pend'));

    return `
      <tr class="${c.rowClass}">
        <td>
          <strong>${l.empresa}</strong><br>
          <small class="text-sec">${l.nome_lead} • <span class="badge st-${l.status}">${l.status}</span></small>
        </td>
        <td>
          <strong>${prod}</strong><br>
          <small class="text-sec">Fech.: ${fmtBR(l.data_fechamento)}</small>
        </td>
        <td class="com-num-right"><strong>${fmtMoney(c.valorFechamento)}</strong></td>
        <td>${parcelasHtml}</td>
        <td class="com-num-right">
          <div class="com-pay-summary">
            <strong class="text-success">Pago: ${fmtMoney(c.pago)}</strong>
            <small class="com-pend-val">Pend.: ${fmtMoney(c.aReceber)}</small>
            <div class="com-mini-progress" title="${pctPago}% quitado">
              <div class="com-mini-progress-fill ${pctPago >= 100 ? 'ok' : (c.atrasado ? 'late' : '')}" style="width:${pctPago}%"></div>
            </div>
            <span class="com-sit-pill ${statusBadgeClass}">${c.situacaoLabel}</span>
          </div>
        </td>
        <td class="com-actions-cell">
          <button type="button" class="btn btn-outline btn-sm" onclick="openCommissionDetailModal(${l.id})">📄 Ficha Financeira</button>
        </td>
      </tr>
    `;
  }).join('') : '<tr><td colspan="6" class="cnt-empty-cell">Nenhuma venda comissionável (Software ou Equipamentos) encontrada.</td></tr>';

  const pctGlobal = sumComTotal > 0 ? Math.round((sumComPaga / sumComTotal) * 100) : 0;

  document.getElementById('commissionsKpis').innerHTML = `
    <div class="kpi-card green"><div class="kpi-head"><span class="kpi-title">Total em Vendas</span><span>💵</span></div><div class="kpi-val">${fmtMoney(sumVendas)}</div><div class="kpi-sub">${list.length} venda(s) no filtro</div></div>
    <div class="kpi-card"><div class="kpi-head"><span class="kpi-title">Comissão Total Gerada</span><span>💰</span></div><div class="kpi-val">${fmtMoney(sumComTotal)}</div><div class="kpi-sub">150% Software • 3% Equip.</div></div>
    <div class="kpi-card green"><div class="kpi-head"><span class="kpi-title">Comissão Recebida</span><span>✅</span></div><div class="kpi-val">${fmtMoney(sumComPaga)}</div><div class="kpi-sub">${pctGlobal}% liquidado</div></div>
    <div class="kpi-card amber"><div class="kpi-head"><span class="kpi-title">Comissão Pendente</span><span>⏳</span></div><div class="kpi-val">${fmtMoney(sumComReceber)}</div><div class="kpi-sub">A receber</div></div>
    <div class="kpi-card danger"><div class="kpi-head"><span class="kpi-title">Em Atraso</span><span>🚨</span></div><div class="kpi-val">${fmtMoney(sumAtrasadas)}</div><div class="kpi-sub">Parcelas vencidas</div></div>
  `;

  const prodSummaryEl = document.getElementById('comProdSummaryCards');
  if (prodSummaryEl) {
    const softTot = softPago + softPend;
    const softPct = softTot > 0 ? Math.round((softPago / softTot) * 100) : 0;
    const equipTot = equipPago + equipPend;
    const equipPct = equipTot > 0 ? Math.round((equipPago / equipTot) * 100) : 0;

    prodSummaryEl.innerHTML = `
      <div class="com-prod-card">
        <div class="com-prod-card-head">
          <span>💻 <strong>Software</strong></span>
          <span class="com-prod-qtd">${softQtd} venda(s)</span>
        </div>
        <div class="com-prod-vals">
          <div><small>Pago</small><strong class="text-success">${fmtMoney(softPago)}</strong></div>
          <div><small>Pendente</small><strong class="text-warn">${fmtMoney(softPend)}</strong></div>
        </div>
        <div class="com-mini-progress"><div class="com-mini-progress-fill ${softPct >= 100 ? 'ok' : ''}" style="width:${softPct}%"></div></div>
        <small class="text-sec">${softPct}% recebido</small>
      </div>
      <div class="com-prod-card">
        <div class="com-prod-card-head">
          <span>🛒 <strong>Equipamentos</strong></span>
          <span class="com-prod-qtd">${equipQtd} venda(s)</span>
        </div>
        <div class="com-prod-vals">
          <div><small>Pago</small><strong class="text-success">${fmtMoney(equipPago)}</strong></div>
          <div><small>Pendente</small><strong class="text-warn">${fmtMoney(equipPend)}</strong></div>
        </div>
        <div class="com-mini-progress"><div class="com-mini-progress-fill ${equipPct >= 100 ? 'ok' : ''}" style="width:${equipPct}%"></div></div>
        <small class="text-sec">${equipPct}% recebido</small>
      </div>
    `;
  }

  renderChart('chartComissoes', 'bar', ['Software', 'Equipamentos'], [
    { label: 'Pago (R$)', data: [softPago, equipPago], backgroundColor: '#10B981', borderRadius: 6 },
    { label: 'A Receber (R$)', data: [softPend, equipPend], backgroundColor: '#F59E0B', borderRadius: 6 }
  ], null, false, true);
}

async function toggleComCheckbox(id, field, checked) {
  const updates = { [field]: checked };
  const dateField = field === 'comissao_1a_paga' ? 'comissao_1a_data' : field === 'comissao_2a_paga' ? 'comissao_2a_data' : 'comissao_equip_data';
  updates[dateField] = checked ? todayStr() : null;

  const { error } = await sbClient.from('leads').update(updates).eq('id', id);
  if (error) {
    console.error('Erro ao atualizar comissão:', error);
    if (typeof notify === 'function') notify('Erro ao atualizar parcela no banco.', 'error');
    renderCommissions();
    return;
  }
  if (typeof notify === 'function') notify(checked ? 'Parcela marcada como paga!' : 'Parcela reaberta como pendente.', 'success');
  await loadData();
}

function setCommissionDateToday(inputId) {
  const el = document.getElementById(inputId);
  if (el) el.value = todayStr();
}

function openCommissionDetailModal(id) {
  const l = allLeads.find(x => x.id === id);
  if (!l) return;
  const prod = l.produto_vendido || l.produto;
  const c = calcCommissionBreakdown(l);
  document.getElementById('comModalTitle').textContent = `Ficha Financeira — ${l.empresa}`;
  document.getElementById('comModalBody').innerHTML = `
    <div class="hist-box com-modal-summary">
      <strong>Produto:</strong> ${prod} • <strong>Valor Fechado:</strong> ${fmtMoney(c.valorFechamento)} • <strong>Data Fechamento:</strong> ${fmtBR(l.data_fechamento)}<br>
      <strong>Condições de Pagamento:</strong> ${l.condicoes_pagamento || l.condicoes_comerciais || 'Não informado'}<br>
      <strong>Comissão Total:</strong> ${fmtMoney(c.totalComissao)} • <span class="text-success" style="font-weight:800;">Pago: ${fmtMoney(c.pago)}</span> • <span class="text-warn" style="font-weight:800;">A Receber: ${fmtMoney(c.aReceber)}</span>
    </div>
    <form onsubmit="saveCommissionDates(event, ${l.id})">
      <div class="form-grid com-modal-grid">
        ${prod === 'Software' ? `
          <div class="form-group"><label>Previsão 1ª Parcela (100% = ${fmtMoney(c.v1)})</label><input type="date" id="cd_prev1" value="${c.prev1 || ''}"></div>
          <div class="form-group">
            <label>Data Recebimento 1ª Parcela</label>
            <div class="com-date-row">
              <input type="date" id="cd_data1" value="${l.comissao_1a_data || ''}">
              <button type="button" class="btn btn-outline btn-sm" onclick="setCommissionDateToday('cd_data1')">Hoje</button>
            </div>
          </div>
          <div class="form-group"><label>Previsão 2ª Parcela (50% = ${fmtMoney(c.v2)})</label><input type="date" id="cd_prev2" value="${c.prev2 || ''}"></div>
          <div class="form-group">
            <label>Data Recebimento 2ª Parcela</label>
            <div class="com-date-row">
              <input type="date" id="cd_data2" value="${l.comissao_2a_data || ''}">
              <button type="button" class="btn btn-outline btn-sm" onclick="setCommissionDateToday('cd_data2')">Hoje</button>
            </div>
          </div>
        ` : `
          <div class="form-group"><label>Previsão Comissão Equipamento (3% = ${fmtMoney(c.ve)})</label><input type="date" id="cd_prevE" value="${c.prevE || ''}"></div>
          <div class="form-group">
            <label>Data Recebimento Equipamento</label>
            <div class="com-date-row">
              <input type="date" id="cd_dataE" value="${l.comissao_equip_data || ''}">
              <button type="button" class="btn btn-outline btn-sm" onclick="setCommissionDateToday('cd_dataE')">Hoje</button>
            </div>
          </div>
        `}
      </div>
      <div class="modal-footer-bar">
        <button type="button" class="btn btn-outline" onclick="closeCommissionModal()">Fechar</button>
        <button type="submit" class="btn btn-primary">💾 Salvar Datas Financeiras</button>
      </div>
    </form>
  `;
  document.getElementById('commissionModal').classList.add('open');
}
function closeCommissionModal() { document.getElementById('commissionModal').classList.remove('open'); }

async function saveCommissionDates(e, id) {
  e.preventDefault();
  const l = allLeads.find(x => x.id === id);
  if (!l) return;
  const prod = l.produto_vendido || l.produto;
  const updates = {};
  if (prod === 'Software') {
    updates.comissao_1a_prev = document.getElementById('cd_prev1').value || null;
    updates.comissao_1a_data = document.getElementById('cd_data1').value || null;
    updates.comissao_1a_paga = Boolean(updates.comissao_1a_data);
    updates.comissao_2a_prev = document.getElementById('cd_prev2').value || null;
    updates.comissao_2a_data = document.getElementById('cd_data2').value || null;
    updates.comissao_2a_paga = Boolean(updates.comissao_2a_data);
  } else {
    updates.comissao_equip_prev = document.getElementById('cd_prevE').value || null;
    updates.comissao_equip_data = document.getElementById('cd_dataE').value || null;
    updates.comissao_equip_paga = Boolean(updates.comissao_equip_data);
  }
  const { error } = await sbClient.from('leads').update(updates).eq('id', id);
  if (error) {
    console.error('Erro ao salvar datas financeiras:', error);
    if (typeof notify === 'function') notify('Erro ao salvar datas financeiras.', 'error');
    return;
  }
  closeCommissionModal();
  if (typeof notify === 'function') notify('Datas financeiras atualizadas!', 'success');
  await loadData();
}

function exportCommissionsCSV() {
  const headers = ['Cliente', 'Empresa', 'Produto', 'Data_Fechamento', 'Valor_Fechado', 'Comissao_Total', 'Comissao_Paga', 'Comissao_Pendente', 'Situacao'];
  const rows = getFilteredCommissionsList().map(l => {
    const c = calcCommissionBreakdown(l);
    return [l.nome_lead, l.empresa, l.produto_vendido || l.produto, l.data_fechamento || '', c.valorFechamento, c.totalComissao, c.pago, c.aReceber, c.situacaoLabel];
  });
  downloadCSV('controle_comissoes_crm.csv', headers, rows);
}

/* ==========================================================================
   IMPRESSÃO / PDF DE COMISSÕES COM FILTROS COMBINÁVEIS (v20261218com2)
   ========================================================================== */
function openCommissionsPrintModal() {
  const m = document.getElementById('commissionsPrintModal');
  if (!m) return;
  const activeSt = document.getElementById('cStatusFilter')?.value || '';
  const activeProd = document.getElementById('cProdutoFilter')?.value || '';
  const activeRec = document.getElementById('cRecebimentoFilter')?.value || '';
  const activeSearch = document.getElementById('cSearchFilter')?.value || '';
  const activeMonth = document.getElementById('cMonthFilter')?.value || '';

  const elSt = document.getElementById('cp_status');
  const elPr = document.getElementById('cp_produto');
  const elSi = document.getElementById('cp_situacao');
  const elBu = document.getElementById('cp_busca');
  const elDi = document.getElementById('cp_data_ini');
  const elDf = document.getElementById('cp_data_fim');

  if (elSt) elSt.value = activeSt;
  if (elPr) elPr.value = activeProd;
  if (elSi) {
    if (activeRec === 'A_RECEBER') elSi.value = 'PENDENTES';
    else if (['ATRASADO', 'PARCIAL', 'PAGO'].includes(activeRec)) elSi.value = activeRec;
    else elSi.value = 'TODOS';
  }
  if (elBu) elBu.value = activeSearch;
  if (activeMonth && elDi && elDf && !elDi.value && !elDf.value) {
    elDi.value = `${activeMonth}-01`;
    const [y, mo] = activeMonth.split('-').map(Number);
    const lastDay = new Date(y, mo, 0).getDate();
    elDf.value = `${activeMonth}-${String(lastDay).padStart(2, '0')}`;
  }

  updateCommissionsPrintPreview();
  m.classList.add('open');
}

function closeCommissionsPrintModal() {
  document.getElementById('commissionsPrintModal')?.classList.remove('open');
}

function resetCommissionsPrintFilters() {
  ['cp_data_ini', 'cp_data_fim', 'cp_produto', 'cp_status', 'cp_cidade', 'cp_busca'].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.value = '';
  });
  const si = document.getElementById('cp_situacao');
  if (si) si.value = 'TODOS';
  const ord = document.getElementById('cp_ordem');
  if (ord) ord.value = 'data_desc';
  updateCommissionsPrintPreview();
}

function getCommissionsForPrint() {
  const di = document.getElementById('cp_data_ini')?.value || '';
  const df = document.getElementById('cp_data_fim')?.value || '';
  const sit = document.getElementById('cp_situacao')?.value || 'TODOS';
  const prodF = document.getElementById('cp_produto')?.value || '';
  const stF = document.getElementById('cp_status')?.value || '';
  const cidF = (document.getElementById('cp_cidade')?.value || '').trim().toLowerCase();
  const buscaF = (document.getElementById('cp_busca')?.value || '').trim().toLowerCase();
  const ordem = document.getElementById('cp_ordem')?.value || 'data_desc';

  const filtered = allLeads.filter(l => {
    if (!['Fechado', 'Pós-Venda'].includes(l.status)) return false;
    const prod = l.produto_vendido || l.produto;
    if (prod === 'Migração BD') return false;
    if (stF && l.status !== stF) return false;
    if (prodF && prod !== prodF) return false;

    const dt = l.data_fechamento || l.data_cadastro || '';
    if (di && dt < di) return false;
    if (df && dt > df) return false;

    if (cidF && !(l.cidade || '').toLowerCase().includes(cidF)) return false;
    if (buscaF) {
      const hay = `${l.empresa || ''} ${l.nome_lead || ''} ${l.cnpj || ''}`.toLowerCase();
      if (!hay.includes(buscaF)) return false;
    }

    const c = calcCommissionBreakdown(l);
    if (sit === 'PENDENTES' && c.aReceber <= 0) return false;
    if (sit === 'ATRASADO' && !c.atrasado) return false;
    if (sit === 'PAGO' && c.aReceber > 0) return false;
    if (sit === 'PARCIAL' && !(c.pago > 0 && c.aReceber > 0)) return false;
    return true;
  });

  filtered.sort((a, b) => {
    const ca = calcCommissionBreakdown(a);
    const cb = calcCommissionBreakdown(b);
    const da = a.data_fechamento || a.data_cadastro || '';
    const db = b.data_fechamento || b.data_cadastro || '';
    if (ordem === 'data_asc') return da.localeCompare(db);
    if (ordem === 'pend_desc') return cb.aReceber - ca.aReceber;
    if (ordem === 'com_desc') return cb.totalComissao - ca.totalComissao;
    if (ordem === 'nome_asc') return (a.empresa || '').localeCompare(b.empresa || '');
    return db.localeCompare(da);
  });

  return filtered;
}

function updateCommissionsPrintPreview() {
  const box = document.getElementById('cp_preview_count');
  if (!box) return;
  const list = getCommissionsForPrint();
  let sumCom = 0, sumPago = 0, sumPend = 0;
  list.forEach(l => {
    const c = calcCommissionBreakdown(l);
    sumCom += c.totalComissao;
    sumPago += c.pago;
    sumPend += c.aReceber;
  });
  box.textContent = `${list.length} registro(s) • Comissão Total: ${fmtMoney(sumCom)} • Pago: ${fmtMoney(sumPago)} • Pendente: ${fmtMoney(sumPend)}`;
}

function executeCommissionsPrintReport() {
  const list = getCommissionsForPrint();
  if (!list.length) {
    if (typeof notify === 'function') notify('Nenhum registro encontrado com esses filtros.', 'warning');
    return;
  }

  const di = document.getElementById('cp_data_ini')?.value || '';
  const df = document.getElementById('cp_data_fim')?.value || '';
  const sit = document.getElementById('cp_situacao')?.value || 'TODOS';
  const prodF = document.getElementById('cp_produto')?.value || 'Todos';
  const stF = document.getElementById('cp_status')?.value || 'Fechado e Pós-Venda';
  const cidF = (document.getElementById('cp_cidade')?.value || '').trim();

  const sitLabels = {
    TODOS: 'Todos',
    PENDENTES: 'Com Parcelas Pendentes',
    ATRASADO: 'Apenas Atrasadas',
    PARCIAL: 'Parcial (1 Parcela Paga)',
    PAGO: 'Totalmente Pago (OK)'
  };
  const periodoTxt = (di || df)
    ? `${di ? fmtBR(di) : 'Início'} até ${df ? fmtBR(df) : 'Hoje'}`
    : 'Todo o período';

  let sumVendas = 0, sumCom = 0, sumPago = 0, sumPend = 0;
  const rowsHtml = list.map(l => {
    const prod = l.produto_vendido || l.produto;
    const c = calcCommissionBreakdown(l);
    sumVendas += c.valorFechamento;
    sumCom += c.totalComissao;
    sumPago += c.pago;
    sumPend += c.aReceber;

    let detParcelas = '';
    if (prod === 'Software') {
      detParcelas = `1ª: ${l.comissao_1a_paga ? 'PAGA' : 'PEND.'} (${fmtMoney(c.v1)}) | 2ª: ${l.comissao_2a_paga ? 'PAGA' : 'PEND.'} (${fmtMoney(c.v2)})`;
    } else {
      detParcelas = `3%: ${l.comissao_equip_paga ? 'PAGA' : 'PEND.'} (${fmtMoney(c.ve)})`;
    }

    return `
      <tr>
        <td><strong>${l.empresa || ''}</strong><br><small>${l.nome_lead || ''} ${l.cidade ? '• ' + l.cidade : ''}</small></td>
        <td>${prod}</td>
        <td>${fmtBR(l.data_fechamento)}</td>
        <td>${l.status}</td>
        <td class="num-right">${fmtMoney(c.valorFechamento)}</td>
        <td>${detParcelas}</td>
        <td class="num-right">${fmtMoney(c.totalComissao)}</td>
        <td class="num-right">${fmtMoney(c.pago)}</td>
        <td class="num-right">${fmtMoney(c.aReceber)}</td>
        <td>${c.situacaoLabel}</td>
      </tr>
    `;
  }).join('');

  const sheet = document.getElementById('printOnlySheet');
  if (!sheet) return;
  sheet.innerHTML = `
    <div class="print-sheet-header">
      <div>
        <h1>Relatório de Comissões — CRM Pedro Ivo</h1>
        <p>Período: <strong>${periodoTxt}</strong> • Situação: <strong>${sitLabels[sit] || sit}</strong> • Produto: <strong>${prodF}</strong> • Status: <strong>${stF}</strong>${cidF ? ` • Cidade: <strong>${cidF}</strong>` : ''}</p>
      </div>
      <div class="print-sheet-meta">
        Emitido em: ${new Date().toLocaleDateString('pt-BR')} às ${new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}<br>
        Total de registros: <strong>${list.length}</strong>
      </div>
    </div>
    <table class="print-sheet-table">
      <thead>
        <tr>
          <th>Cliente / Empresa</th>
          <th>Produto</th>
          <th>Fechamento</th>
          <th>Status</th>
          <th class="num-right">Vlr. Venda</th>
          <th>Detalhe Parcelas</th>
          <th class="num-right">Com. Total</th>
          <th class="num-right">Pago</th>
          <th class="num-right">Pendente</th>
          <th>Situação</th>
        </tr>
      </thead>
      <tbody>${rowsHtml}</tbody>
      <tfoot>
        <tr class="subtotal-row">
          <td colspan="4"><strong>TOTAIS CONSOLIDADOS (${list.length} venda(s))</strong></td>
          <td class="num-right"><strong>${fmtMoney(sumVendas)}</strong></td>
          <td>—</td>
          <td class="num-right"><strong>${fmtMoney(sumCom)}</strong></td>
          <td class="num-right"><strong>${fmtMoney(sumPago)}</strong></td>
          <td class="num-right"><strong>${fmtMoney(sumPend)}</strong></td>
          <td>—</td>
        </tr>
      </tfoot>
    </table>
  `;

  closeCommissionsPrintModal();
  setTimeout(() => window.print(), 180);
}
