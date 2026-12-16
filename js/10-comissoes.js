/* ==========================================================================
   COMISSÕES FINANCEIRAS
   ========================================================================== */
function clearCommissionFilters() {
  document.getElementById('cStatusFilter').value = '';
  document.getElementById('cProdutoFilter').value = '';
  document.getElementById('cMonthFilter').value = '';
  document.getElementById('cRecebimentoFilter').value = '';
  renderCommissions();
}

function getFilteredCommissionsList() {
  const stF = document.getElementById('cStatusFilter').value;
  const prF = document.getElementById('cProdutoFilter').value;
  const moF = document.getElementById('cMonthFilter').value;
  const recF = document.getElementById('cRecebimentoFilter').value;

  return allLeads.filter(l => {
    if (!['Fechado','Pós-Venda'].includes(l.status)) return false;
    if (stF && l.status !== stF) return false;
    const prod = l.produto_vendido || l.produto;
    if (prF && prod !== prF) return false;
    if (moF && !(l.data_fechamento || l.data_cadastro || '').startsWith(moF)) return false;
    const c = calcCommissionBreakdown(l);
    if (recF === 'ATRASADO' && !c.atrasado) return false;
    if (recF === 'A_RECEBER' && c.aReceber <= 0) return false;
    if (recF === 'PAGO' && c.aReceber > 0) return false;
    if (recF === 'PARCIAL' && !(c.pago > 0 && c.aReceber > 0)) return false;
    return true;
  });
}

function renderCommissions() {
  const list = getFilteredCommissionsList();
  let sumVendas = 0, sumComTotal = 0, sumComPaga = 0, sumComReceber = 0;
  let softPago = 0, softPend = 0, equipPago = 0, equipPend = 0;

  document.getElementById('commissionsTableBody').innerHTML = list.length ? list.map(l => {
    const prod = l.produto_vendido || l.produto;
    const c = calcCommissionBreakdown(l);
    sumVendas += c.valorFechamento;
    sumComTotal += c.totalComissao;
    sumComPaga += c.pago;
    sumComReceber += c.aReceber;

    if (prod === 'Software') { softPago += c.pago; softPend += c.aReceber; }
    if (prod === 'Equipamentos') { equipPago += c.pago; equipPend += c.aReceber; }

    let parcelasHtml = '—';
    if (prod === 'Software') {
      parcelasHtml = `
        <div style="display:flex;flex-direction:column;gap:4px;">
          <label class="check-pill ${l.comissao_1a_paga ? 'checked' : ''}">
            <input type="checkbox" ${l.comissao_1a_paga ? 'checked' : ''} onchange="toggleComCheckbox(${l.id}, 'comissao_1a_paga', this.checked)">
            1ª (100%): ${fmtMoney(c.v1)} <small style="color:var(--text-secondary)">(Prev: ${fmtBR(c.prev1)})</small>
          </label>
          <label class="check-pill ${l.comissao_2a_paga ? 'checked' : ''}">
            <input type="checkbox" ${l.comissao_2a_paga ? 'checked' : ''} onchange="toggleComCheckbox(${l.id}, 'comissao_2a_paga', this.checked)">
            2ª (50%): ${fmtMoney(c.v2)} <small style="color:var(--text-secondary)">(Prev: ${fmtBR(c.prev2)})</small>
          </label>
        </div>
      `;
    } else if (prod === 'Equipamentos') {
      parcelasHtml = `
        <label class="check-pill ${l.comissao_equip_paga ? 'checked' : ''}">
          <input type="checkbox" ${l.comissao_equip_paga ? 'checked' : ''} onchange="toggleComCheckbox(${l.id}, 'comissao_equip_paga', this.checked)">
          3% Equip.: ${fmtMoney(c.ve)} <small style="color:var(--text-secondary)">(Prev: ${fmtBR(c.prevE)})</small>
        </label>
      `;
    }

    return `
      <tr class="${c.rowClass}">
        <td><strong>${l.empresa}</strong><br><small style="color:var(--text-secondary)">${l.nome_lead} • <span class="badge st-${l.status}">${l.status}</span></small></td>
        <td><strong>${prod}</strong><br><small style="color:var(--text-secondary)">Fech.: ${fmtBR(l.data_fechamento)}</small></td>
        <td><strong>${fmtMoney(c.valorFechamento)}</strong></td>
        <td>${parcelasHtml}</td>
        <td>
          <strong style="color:var(--success);">Pago: ${fmtMoney(c.pago)}</strong><br>
          <small style="color:var(--text-primary);font-weight:700;">Pend.: ${fmtMoney(c.aReceber)}</small><br>
          <small style="font-weight:800;">${c.situacaoLabel}</small>
        </td>
        <td><button type="button" class="btn btn-outline btn-sm" onclick="openCommissionDetailModal(${l.id})">📄 Ficha Financeira</button></td>
      </tr>
    `;
  }).join('') : '<tr><td colspan="6" style="text-align:center;color:var(--text-secondary);padding:20px;">Nenhuma venda encontrada.</td></tr>';

  document.getElementById('commissionsKpis').innerHTML = `
    <div class="kpi-card green"><div class="kpi-head"><span class="kpi-title">Total em Vendas</span><span>💵</span></div><div class="kpi-val">${fmtMoney(sumVendas)}</div><div class="kpi-sub">${list.length} venda(s) no filtro</div></div>
    <div class="kpi-card"><div class="kpi-head"><span class="kpi-title">Comissão Total Gerada</span><span>💰</span></div><div class="kpi-val">${fmtMoney(sumComTotal)}</div><div class="kpi-sub">150% Software • 3% Equip.</div></div>
    <div class="kpi-card green"><div class="kpi-head"><span class="kpi-title">Comissão Recebida</span><span>✅</span></div><div class="kpi-val">${fmtMoney(sumComPaga)}</div><div class="kpi-sub">Já liquidado</div></div>
    <div class="kpi-card amber"><div class="kpi-head"><span class="kpi-title">Comissão Pendente</span><span>⏳</span></div><div class="kpi-val">${fmtMoney(sumComReceber)}</div><div class="kpi-sub">A receber</div></div>
  `;

  renderChart('chartComissoes', 'bar', ['Software', 'Equipamentos'], [
    { label: 'Pago (R$)', data: [softPago, equipPago], backgroundColor: '#10B981', borderRadius: 6 },
    { label: 'A Receber (R$)', data: [softPend, equipPend], backgroundColor: '#F59E0B', borderRadius: 6 }
  ], null, false, true);
}

async function toggleComCheckbox(id, field, checked) {
  const updates = { [field]: checked };
  const dateField = field === 'comissao_1a_paga' ? 'comissao_1a_data' : field === 'comissao_2a_paga' ? 'comissao_2a_data' : 'comissao_equip_data';
  updates[dateField] = checked ? todayStr() : null;
  await sbClient.from('leads').update(updates).eq('id', id);
  await loadData();
}

function openCommissionDetailModal(id) {
  const l = allLeads.find(x => x.id === id);
  if (!l) return;
  const prod = l.produto_vendido || l.produto;
  const c = calcCommissionBreakdown(l);
  document.getElementById('comModalTitle').textContent = `Ficha Financeira — ${l.empresa}`;
  document.getElementById('comModalBody').innerHTML = `
    <div class="hist-box" style="margin-bottom:14px;">
      <strong>Produto:</strong> ${prod} • <strong>Valor Fechado:</strong> ${fmtMoney(c.valorFechamento)} • <strong>Data Fechamento:</strong> ${fmtBR(l.data_fechamento)}<br>
      <strong>Condições de Pagamento:</strong> ${l.condicoes_pagamento || l.condicoes_comerciais || 'Não informado'}<br>
      <strong>Comissão Total:</strong> ${fmtMoney(c.totalComissao)} • <span style="color:var(--success);font-weight:800;">Pago: ${fmtMoney(c.pago)}</span> • <span style="color:var(--warning);font-weight:800;">A Receber: ${fmtMoney(c.aReceber)}</span>
    </div>
    <form onsubmit="saveCommissionDates(event, ${l.id})">
      <div class="form-grid" style="grid-template-columns:1fr 1fr;">
        ${prod === 'Software' ? `
          <div class="form-group"><label>Previsão 1ª Parcela (100% = ${fmtMoney(c.v1)})</label><input type="date" id="cd_prev1" value="${c.prev1 || ''}"></div>
          <div class="form-group"><label>Data Recebimento 1ª Parcela</label><input type="date" id="cd_data1" value="${l.comissao_1a_data || ''}"></div>
          <div class="form-group"><label>Previsão 2ª Parcela (50% = ${fmtMoney(c.v2)})</label><input type="date" id="cd_prev2" value="${c.prev2 || ''}"></div>
          <div class="form-group"><label>Data Recebimento 2ª Parcela</label><input type="date" id="cd_data2" value="${l.comissao_2a_data || ''}"></div>
        ` : `
          <div class="form-group"><label>Previsão Comissão Equipamento (3% = ${fmtMoney(c.ve)})</label><input type="date" id="cd_prevE" value="${c.prevE || ''}"></div>
          <div class="form-group"><label>Data Recebimento Equipamento</label><input type="date" id="cd_dataE" value="${l.comissao_equip_data || ''}"></div>
        `}
      </div>
      <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:16px;">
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
  await sbClient.from('leads').update(updates).eq('id', id);
  closeCommissionModal();
  notify('Datas financeiras atualizadas!', 'success');
  await loadData();
}

function exportCommissionsCSV() {
  const headers = ['Cliente','Empresa','Produto','Data_Fechamento','Valor_Fechado','Comissao_Total','Comissao_Paga','Comissao_Pendente','Situacao'];
  const rows = getFilteredCommissionsList().map(l => {
    const c = calcCommissionBreakdown(l);
    return [l.nome_lead, l.empresa, l.produto_vendido || l.produto, l.data_fechamento || '', c.valorFechamento, c.totalComissao, c.pago, c.aReceber, c.situacaoLabel];
  });
  downloadCSV('controle_comissoes_crm.csv', headers, rows);
}

