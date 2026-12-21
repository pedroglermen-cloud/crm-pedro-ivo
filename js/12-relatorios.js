/* ==========================================================================
   RELATÓRIOS GERENCIAIS & COMPARATIVO ENTRE PERÍODOS (v20261221rep)
   - Exclui "Migração BD" de todos os indicadores, gráficos, tabelas e exportações
   - Comparativo completo (Faturamento, Vendas, Conversão e Comissões)
   - Filtros inteligentes (Período, Comparativo, Produto, Cidade, Contador)
   - Impressão A4 / PDF seletiva e Exportação CSV alinhada aos filtros
   ========================================================================== */

function repEscapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function getReportLeadProduct(l) {
  return (l.produto_vendido || l.produto || '').trim();
}

function isReportEligibleLead(l) {
  const prod = getReportLeadProduct(l);
  return prod !== 'Migração BD';
}

function getReportFilterValues() {
  return {
    di: document.getElementById('rDataIni')?.value || '',
    df: document.getElementById('rDataFim')?.value || '',
    cdi: document.getElementById('rCompIni')?.value || '',
    cdf: document.getElementById('rCompFim')?.value || '',
    pr: (document.getElementById('rProduto')?.value || '').trim(),
    cid: (document.getElementById('rCidade')?.value || '').trim(),
    cntId: document.getElementById('rContador')?.value || ''
  };
}

function getReportDataset(di, df, overrides = null) {
  const f = overrides || getReportFilterValues();
  const pr = (f.pr || '').trim();
  const cid = (f.cid || '').trim().toLowerCase();
  const cntId = f.cntId ? String(f.cntId) : '';

  return (allLeads || []).filter(l => {
    if (!isReportEligibleLead(l)) return false;
    const prod = getReportLeadProduct(l);
    if (pr && prod !== pr) return false;
    if (cid && !(l.cidade || '').toLowerCase().includes(cid)) return false;
    if (cntId && String(l.contador_id || '') !== cntId) return false;

    const refDate = ['Fechado', 'Pós-Venda'].includes(l.status)
      ? (l.data_fechamento || l.data_cadastro)
      : l.data_cadastro;
    if (di && (refDate || '') < di) return false;
    if (df && (refDate || '') > df) return false;
    return true;
  });
}

function setReportQuickPeriod(preset, btnEl = null) {
  const now = new Date();
  const pad = n => String(n).padStart(2, '0');
  const fmt = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

  let di = '', df = '', cdi = '', cdf = '';

  if (preset === 'mes_atual') {
    const start = new Date(now.getFullYear(), now.getMonth(), 1);
    const end = new Date(now.getFullYear(), now.getMonth() + 1, 0);
    const prevStart = new Date(now.getFullYear(), now.getMonth() - 1, 1);
    const prevEnd = new Date(now.getFullYear(), now.getMonth(), 0);
    di = fmt(start); df = fmt(end); cdi = fmt(prevStart); cdf = fmt(prevEnd);
  } else if (preset === 'mes_anterior') {
    const start = new Date(now.getFullYear(), now.getMonth() - 1, 1);
    const end = new Date(now.getFullYear(), now.getMonth(), 0);
    const prevStart = new Date(now.getFullYear(), now.getMonth() - 2, 1);
    const prevEnd = new Date(now.getFullYear(), now.getMonth() - 1, 0);
    di = fmt(start); df = fmt(end); cdi = fmt(prevStart); cdf = fmt(prevEnd);
  } else if (preset === 'trimestre') {
    const qStartMonth = Math.floor(now.getMonth() / 3) * 3;
    const start = new Date(now.getFullYear(), qStartMonth, 1);
    const end = new Date(now.getFullYear(), qStartMonth + 3, 0);
    const prevStart = new Date(now.getFullYear(), qStartMonth - 3, 1);
    const prevEnd = new Date(now.getFullYear(), qStartMonth, 0);
    di = fmt(start); df = fmt(end); cdi = fmt(prevStart); cdf = fmt(prevEnd);
  } else if (preset === 'ano') {
    const start = new Date(now.getFullYear(), 0, 1);
    const end = new Date(now.getFullYear(), 11, 31);
    const prevStart = new Date(now.getFullYear() - 1, 0, 1);
    const prevEnd = new Date(now.getFullYear() - 1, 11, 31);
    di = fmt(start); df = fmt(end); cdi = fmt(prevStart); cdf = fmt(prevEnd);
  }

  document.getElementById('rDataIni').value = di;
  document.getElementById('rDataFim').value = df;
  document.getElementById('rCompIni').value = cdi;
  document.getElementById('rCompFim').value = cdf;

  document.querySelectorAll('.rep-quick-btn').forEach(b => b.classList.remove('active'));
  if (btnEl) btnEl.classList.add('active');

  renderReports();
}

function clearReportFilters() {
  document.getElementById('rDataIni').value = '';
  document.getElementById('rDataFim').value = '';
  document.getElementById('rCompIni').value = '';
  document.getElementById('rCompFim').value = '';
  document.getElementById('rProduto').value = '';
  document.getElementById('rCidade').value = '';
  const rCnt = document.getElementById('rContador');
  if (rCnt) rCnt.value = '';
  document.querySelectorAll('.rep-quick-btn').forEach(b => b.classList.remove('active'));
  const allBtn = document.querySelector('.rep-quick-btn[data-preset="tudo"]');
  if (allBtn) allBtn.classList.add('active');
  renderReports();
}

function syncRegionalCheckboxes(group, changedKey) {
  const prefix = group === 'rank' ? 'Rank' : 'Table';
  const chkEquip = document.getElementById(`chk${prefix}Equip`);
  const chkSoft = document.getElementById(`chk${prefix}Soft`);
  const chkAmbos = document.getElementById(`chk${prefix}Ambos`);

  if (changedKey === 'ambos') {
    chkEquip.checked = chkAmbos.checked;
    chkSoft.checked = chkAmbos.checked;
  } else {
    chkAmbos.checked = chkEquip.checked && chkSoft.checked;
  }

  document.getElementById(`lbl${prefix}Equip`).classList.toggle('active', chkEquip.checked);
  document.getElementById(`lbl${prefix}Soft`).classList.toggle('active', chkSoft.checked);
  document.getElementById(`lbl${prefix}Ambos`).classList.toggle('active', chkAmbos.checked);

  renderReports();
}

function filterLeadsByRegionalGroup(leadsList, group) {
  const prefix = group === 'rank' ? 'Rank' : 'Table';
  const allowEquip = document.getElementById(`chk${prefix}Equip`)?.checked ?? true;
  const allowSoft = document.getElementById(`chk${prefix}Soft`)?.checked ?? true;

  if (!allowEquip && !allowSoft) return [];
  return leadsList.filter(l => {
    const prod = getReportLeadProduct(l);
    if (prod === 'Migração BD') return false;
    if (prod === 'Equipamentos') return allowEquip;
    return allowSoft;
  });
}

function formatDeltaBadge(curr, prev, isPct = false) {
  if (prev === 0 && curr === 0) return '0,0%';
  if (prev === 0 && curr > 0) return 'Novo (+100%)';
  if (isPct) {
    const diffPts = curr - prev;
    return `${diffPts >= 0 ? '+' : ''}${diffPts.toFixed(1)} p.p.`;
  }
  const diff = ((curr - prev) / prev) * 100;
  return `${diff >= 0 ? '+' : ''}${diff.toFixed(1)}%`;
}

function renderReportActiveChips(f) {
  const box = document.getElementById('reportActiveFilters');
  if (!box) return;
  const chips = [];
  if (f.di || f.df) chips.push(`Período: ${f.di ? fmtBR(f.di) : 'Início'} → ${f.df ? fmtBR(f.df) : 'Hoje'}`);
  if (f.cdi || f.cdf) chips.push(`Comparativo: ${f.cdi ? fmtBR(f.cdi) : 'Início'} → ${f.cdf ? fmtBR(f.cdf) : 'Hoje'}`);
  if (f.pr) chips.push(`Produto: ${repEscapeHtml(f.pr)}`);
  if (f.cid) chips.push(`Cidade: ${repEscapeHtml(f.cid)}`);
  if (f.cntId) {
    const cnt = (allContadores || []).find(c => String(c.id) === String(f.cntId));
    chips.push(`Contador: ${repEscapeHtml(cnt ? cnt.escritorio : f.cntId)}`);
  }
  chips.push('Sem Migração BD');

  box.innerHTML = chips.map(c => `<span class="rep-filter-chip">${c}</span>`).join('');
}

function renderReports() {
  const f = getReportFilterValues();
  renderReportActiveChips(f);

  const mainList = getReportDataset(f.di, f.df, f);
  const vendas = mainList.filter(l => ['Fechado', 'Pós-Venda'].includes(l.status));
  const cancelados = mainList.filter(l => l.status === 'Cancelado');
  const fat = vendas.reduce((s, l) => s + (Number(l.valor_fechamento) || 0), 0);
  const com = vendas.reduce((s, l) => s + calcCommissionBreakdown(l).totalComissao, 0);
  const convNum = mainList.length ? (vendas.length / mainList.length) * 100 : 0;
  const conv = convNum.toFixed(1);

  let compFatText = 'Defina período comparativo acima';
  let compVendasText = `Conversão: ${conv}%`;
  let compComText = `Ticket médio: ${fmtMoney(vendas.length ? fat / vendas.length : 0)}`;

  if (f.cdi || f.cdf) {
    const compList = getReportDataset(f.cdi, f.cdf, f);
    const compVendas = compList.filter(l => ['Fechado', 'Pós-Venda'].includes(l.status));
    const compFat = compVendas.reduce((s, l) => s + (Number(l.valor_fechamento) || 0), 0);
    const compCom = compVendas.reduce((s, l) => s + calcCommissionBreakdown(l).totalComissao, 0);
    const compConvNum = compList.length ? (compVendas.length / compList.length) * 100 : 0;

    compFatText = `Ant.: ${fmtMoney(compFat)} (${formatDeltaBadge(fat, compFat)})`;
    compVendasText = `Conv.: ${conv}% • Ant.: ${compVendas.length} v. (${formatDeltaBadge(convNum, compConvNum, true)})`;
    compComText = `Ant.: ${fmtMoney(compCom)} (${formatDeltaBadge(com, compCom)})`;
  }

  document.getElementById('reportKpis').innerHTML = `
    <div class="kpi-card green cyber-glow"><div class="kpi-head"><span class="kpi-title">Faturamento no Período</span><span>💵</span></div><div class="kpi-val">${fmtMoney(fat)}</div><div class="kpi-sub">${compFatText}</div></div>
    <div class="kpi-card cyber-glow"><div class="kpi-head"><span class="kpi-title">Leads / Vendas</span><span>🎯</span></div><div class="kpi-val">${mainList.length} / ${vendas.length}</div><div class="kpi-sub">${compVendasText}</div></div>
    <div class="kpi-card purple cyber-glow"><div class="kpi-head"><span class="kpi-title">Comissões Geradas</span><span>💰</span></div><div class="kpi-val">${fmtMoney(com)}</div><div class="kpi-sub">${compComText}</div></div>
    <div class="kpi-card danger cyber-glow"><div class="kpi-head"><span class="kpi-title">Negócios Perdidos</span><span>⚠️</span></div><div class="kpi-val">${cancelados.length}</div><div class="kpi-sub">Taxa perda: ${mainList.length ? ((cancelados.length / mainList.length) * 100).toFixed(1) : '0.0'}%</div></div>
  `;

  const monthFat = {}, monthCom = {};
  vendas.forEach(l => {
    const ym = (l.data_fechamento || l.data_cadastro || todayStr()).slice(0, 7);
    monthFat[ym] = (monthFat[ym] || 0) + (Number(l.valor_fechamento) || 0);
    monthCom[ym] = (monthCom[ym] || 0) + calcCommissionBreakdown(l).totalComissao;
  });
  const mKeys = Object.keys(monthFat).sort();
  renderChart('chartVendasMes', 'bar', mKeys.length ? mKeys : ['Sem dados'], [
    { label: 'Faturamento (R$)', data: mKeys.map(k => monthFat[k]), backgroundColor: '#00B4F0', borderRadius: 6 },
    { label: 'Comissão Gerada (R$)', data: mKeys.map(k => monthCom[k]), backgroundColor: '#10B981', borderRadius: 6 }
  ], null, false, true);

  // Mix de produtos sem Migração BD
  const prods = ['Software', 'Equipamentos'];
  const fatProd = prods.map(p =>
    vendas.filter(l => getReportLeadProduct(l) === p)
      .reduce((s, l) => s + (Number(l.valor_fechamento) || 0), 0)
  );
  renderChart('chartRepProduto', 'doughnut', prods, fatProd, ['#00B4F0', '#10B981'], false, true);

  const origens = ['Indicação', 'Contador', 'Instagram', 'WhatsApp', 'Prospecção'];
  renderChart('chartRepOrigem', 'bar', origens, [
    { label: 'Total Leads', data: origens.map(o => mainList.filter(l => l.origem === o).length), backgroundColor: 'rgba(139, 92, 246, 0.5)', borderColor: '#A78BFA', borderWidth: 1.5, borderRadius: 6 },
    { label: 'Vendas Fechadas', data: origens.map(o => vendas.filter(l => l.origem === o).length), backgroundColor: '#10B981', borderRadius: 6 }
  ], null, false, false);

  const lossMap = {};
  cancelados.forEach(l => {
    const mot = (l.motivo_perda || 'Não informado').trim();
    lossMap[mot] = (lossMap[mot] || 0) + 1;
  });
  const lKeys = Object.keys(lossMap);
  renderChart('chartRepPerdas', 'bar', lKeys.length ? lKeys : ['Sem perdas'], lKeys.length ? lKeys.map(k => lossMap[k]) : [0], ['#EF4444', '#F59E0B', '#8B5CF6', '#64748B'], true, false);

  const buildCityStats = (subsetLeads) => {
    const map = {};
    subsetLeads.forEach(l => {
      const k = `${(l.cidade || 'Não inf.').trim()}/${l.estado || ''}`;
      if (!map[k]) map[k] = { leads: 0, vendas: 0, fat: 0 };
      map[k].leads++;
      if (['Fechado', 'Pós-Venda'].includes(l.status)) {
        map[k].vendas++;
        map[k].fat += Number(l.valor_fechamento) || 0;
      }
    });
    return Object.entries(map).sort((a, b) => b[1].fat - a[1].fat || b[1].leads - a[1].leads);
  };

  const rankCitySorted = buildCityStats(filterLeadsByRegionalGroup(mainList, 'rank'));
  const topCities = rankCitySorted.slice(0, 8);
  renderChart('chartRepRegional', 'bar',
    topCities.length ? topCities.map(c => c[0]) : ['Sem dados'],
    [
      { label: 'Faturamento Fechado (R$)', data: topCities.length ? topCities.map(c => c[1].fat) : [0], backgroundColor: '#00B4F0', borderRadius: 7 },
      { label: 'Vendas Fechadas (Qtd)', data: topCities.length ? topCities.map(c => c[1].vendas) : [0], backgroundColor: '#10B981', borderRadius: 7, yAxisID: 'y1' }
    ],
    null, false, true
  );

  const tableCitySorted = buildCityStats(filterLeadsByRegionalGroup(mainList, 'table'));
  const totalTableFat = tableCitySorted.reduce((s, [, d]) => s + d.fat, 0);
  const cityBadge = document.getElementById('repCityTotalBadge');
  if (cityBadge) cityBadge.textContent = `${tableCitySorted.length} praça(s) • ${fmtMoney(totalTableFat)}`;

  document.getElementById('reportCityBody').innerHTML = tableCitySorted.length ? tableCitySorted.map(([cidade, d]) => {
    const cv = d.leads ? ((d.vendas / d.leads) * 100).toFixed(1) : '0.0';
    const share = totalTableFat > 0 ? Math.min(100, (d.fat / totalTableFat) * 100) : 0;
    return `
      <tr>
        <td><strong>${repEscapeHtml(cidade)}</strong></td>
        <td>${d.leads}</td>
        <td><strong>${d.vendas}</strong></td>
        <td><span class="tag-pill">${cv}%</span></td>
        <td>
          <div class="rep-fat-cell">
            <strong style="color:var(--success);">${fmtMoney(d.fat)}</strong>
            <div class="rep-mini-bar" title="${share.toFixed(1)}% do faturamento"><div class="rep-mini-bar-fill" style="width:${share.toFixed(1)}%;"></div></div>
          </div>
        </td>
      </tr>
    `;
  }).join('') : '<tr><td colspan="5" style="text-align:center;color:var(--text-secondary);padding:18px;">Nenhum dado para os filtros selecionados.</td></tr>';

  // RELATÓRIO GERENCIAL DE CONTADORES PARCEIROS
  const cidLower = f.cid.toLowerCase();
  const prospPeriodList = (allProspeccoes || []).filter(p => {
    if (cidLower && !(p.cidade || '').toLowerCase().includes(cidLower)) return false;
    if (f.cntId && String(p.contador_id || '') !== String(f.cntId)) return false;
    if (f.di && (p.data_visita || '') < f.di) return false;
    if (f.df && (p.data_visita || '') > f.df) return false;
    return true;
  });

  const cntSource = f.cntId
    ? (allContadores || []).filter(c => String(c.id) === String(f.cntId))
    : (allContadores || []);

  const cntStats = cntSource.map(c => {
    const leadsC = mainList.filter(l => Number(l.contador_id) === Number(c.id));
    const prospC = prospPeriodList.filter(p => Number(p.contador_id) === Number(c.id));
    const vendasC = leadsC.filter(l => ['Fechado', 'Pós-Venda'].includes(l.status));
    const fatC = vendasC.reduce((s, l) => s + (Number(l.valor_fechamento) || 0), 0);
    const totalInd = leadsC.length + prospC.length;
    const convC = leadsC.length > 0 ? ((vendasC.length / leadsC.length) * 100) : 0;
    const ultimaVisita = (c.visitas && c.visitas.length) ? fmtBR(c.visitas[0].data_visita) : (c.ultimo_contato ? fmtBR(c.ultimo_contato) : 'Sem visita');

    return {
      ...c,
      qtdProsp: prospC.length,
      qtdLeads: leadsC.length,
      totalInd,
      qtdVendas: vendasC.length,
      fatC,
      convC,
      ultimaVisita
    };
  }).sort((a, b) => b.totalInd - a.totalInd || b.fatC - a.fatC || b.qtdVendas - a.qtdVendas);

  const contadoresAtivosIndicando = cntStats.filter(c => c.totalInd > 0).length;
  const totalIndGeral = cntStats.reduce((s, c) => s + c.totalInd, 0);
  const totalVendasCnt = cntStats.reduce((s, c) => s + c.qtdVendas, 0);
  const totalFatCnt = cntStats.reduce((s, c) => s + c.fatC, 0);
  const topContador = cntStats.length && cntStats[0].totalInd > 0 ? cntStats[0] : null;

  const repCntKpis = document.getElementById('reportContadoresKpis');
  if (repCntKpis) {
    repCntKpis.innerHTML = `
      <div class="kpi-card purple cyber-glow"><div class="kpi-head"><span class="kpi-title">Contador Líder (Indicações)</span><span>🥇</span></div><div class="kpi-val" style="font-size:17px;">${topContador ? repEscapeHtml(topContador.escritorio) : '—'}</div><div class="kpi-sub">${topContador ? `${topContador.totalInd} indicações (${topContador.qtdLeads} leads / ${topContador.qtdProsp} prosp.)` : 'Nenhuma indicação no período'}</div></div>
      <div class="kpi-card cyber-glow"><div class="kpi-head"><span class="kpi-title">Indicações via Contadores</span><span>🤝</span></div><div class="kpi-val">${totalIndGeral}</div><div class="kpi-sub">${contadoresAtivosIndicando} de ${cntSource.length} escritórios indicando</div></div>
      <div class="kpi-card green cyber-glow"><div class="kpi-head"><span class="kpi-title">Vendas Convertidas (Parceiros)</span><span>🏆</span></div><div class="kpi-val">${totalVendasCnt}</div><div class="kpi-sub">Participação no faturamento: ${fat > 0 ? ((totalFatCnt / fat) * 100).toFixed(1) : '0.0'}%</div></div>
      <div class="kpi-card amber cyber-glow"><div class="kpi-head"><span class="kpi-title">Receita Gerada p/ Parceiros</span><span>💰</span></div><div class="kpi-val">${fmtMoney(totalFatCnt)}</div><div class="kpi-sub">Faturamento fechado de indicações</div></div>
    `;
  }

  const topCntChart = cntStats.slice(0, 8);
  renderChart('chartRepContadoresQtd', 'bar',
    topCntChart.length ? topCntChart.map(c => c.escritorio) : ['Sem contadores'],
    [
      { label: 'Leads Indicados', data: topCntChart.length ? topCntChart.map(c => c.qtdLeads) : [0], backgroundColor: '#00B4F0', borderRadius: 6 },
      { label: 'Prospecções Indicadas', data: topCntChart.length ? topCntChart.map(c => c.qtdProsp) : [0], backgroundColor: '#8B5CF6', borderRadius: 6 },
      { label: 'Vendas Fechadas', data: topCntChart.length ? topCntChart.map(c => c.qtdVendas) : [0], backgroundColor: '#10B981', borderRadius: 6 }
    ],
    null, false, false
  );

  const topCntFat = [...cntStats].sort((a, b) => b.fatC - a.fatC).slice(0, 8);
  renderChart('chartRepContadoresFat', 'bar',
    topCntFat.length ? topCntFat.map(c => c.escritorio) : ['Sem contadores'],
    [
      {
        label: 'Faturamento Fechado (R$)',
        data: topCntFat.length ? topCntFat.map(c => c.fatC) : [0],
        backgroundColor: '#10B981',
        borderRadius: 6
      }
    ],
    null, false, true
  );

  const cntTotalBadge = document.getElementById('repCntTotalBadge');
  if (cntTotalBadge) cntTotalBadge.textContent = `${cntStats.length} escritório(s) • ${fmtMoney(totalFatCnt)}`;

  const repCntBody = document.getElementById('reportContadoresBody');
  if (repCntBody) {
    repCntBody.innerHTML = cntStats.length ? cntStats.map((c, idx) => {
      const share = totalFatCnt > 0 ? Math.min(100, (c.fatC / totalFatCnt) * 100) : 0;
      return `
      <tr style="cursor:pointer;" onclick="openContadorModal(${Number(c.id)}, 3)">
        <td><strong>#${idx + 1}</strong></td>
        <td><strong>${repEscapeHtml(c.escritorio)}</strong><br><small style="color:var(--text-secondary)">👤 ${repEscapeHtml(c.contador_nome)}</small></td>
        <td>${repEscapeHtml(c.cidade || '—')}/${repEscapeHtml(c.estado || '')}</td>
        <td><span class="tag-pill">${repEscapeHtml(c.nivel_parceria)}</span></td>
        <td>${c.qtdProsp}</td>
        <td>${c.qtdLeads}</td>
        <td><strong style="color:var(--bema-cyan-bright);">${c.totalInd}</strong></td>
        <td><strong style="color:var(--success);">${c.qtdVendas}</strong></td>
        <td><span class="tag-pill">${c.convC.toFixed(1)}%</span></td>
        <td>
          <div class="rep-fat-cell">
            <strong style="color:var(--success);">${fmtMoney(c.fatC)}</strong>
            <div class="rep-mini-bar" title="${share.toFixed(1)}% da receita de parceiros"><div class="rep-mini-bar-fill is-emerald" style="width:${share.toFixed(1)}%;"></div></div>
          </div>
        </td>
        <td>${repEscapeHtml(c.ultimaVisita)}</td>
      </tr>`;
    }).join('') : '<tr><td colspan="11" style="text-align:center;color:var(--text-secondary);padding:18px;">Nenhum contador cadastrado.</td></tr>';
  }
}

/* ==========================================================================
   MODAL DE IMPRESSÃO INTELIGENTE (PDF / A4) & EXPORTAÇÃO CSV
   ========================================================================== */
function openReportsPrintModal() {
  const f = getReportFilterValues();
  document.getElementById('rp_data_ini').value = f.di;
  document.getElementById('rp_data_fim').value = f.df;
  document.getElementById('rp_comp_ini').value = f.cdi;
  document.getElementById('rp_comp_fim').value = f.cdf;
  document.getElementById('rp_produto').value = f.pr;
  document.getElementById('rp_cidade').value = f.cid;

  const rpCnt = document.getElementById('rp_contador');
  if (rpCnt) {
    rpCnt.innerHTML = '<option value="">Todos os Contadores</option>' +
      (allContadores || []).map(c => `<option value="${c.id}">${repEscapeHtml(c.escritorio)}</option>`).join('');
    rpCnt.value = f.cntId;
  }

  updateReportsPrintPreview();
  const m = document.getElementById('reportsPrintModal');
  if (m) m.classList.add('open');
}

function closeReportsPrintModal() {
  const m = document.getElementById('reportsPrintModal');
  if (m) m.classList.remove('open');
}

function resetReportsPrintFilters() {
  document.getElementById('rp_data_ini').value = '';
  document.getElementById('rp_data_fim').value = '';
  document.getElementById('rp_comp_ini').value = '';
  document.getElementById('rp_comp_fim').value = '';
  document.getElementById('rp_produto').value = '';
  document.getElementById('rp_cidade').value = '';
  const rpCnt = document.getElementById('rp_contador');
  if (rpCnt) rpCnt.value = '';
  document.getElementById('rp_sec_kpis').checked = true;
  document.getElementById('rp_sec_cidades').checked = true;
  document.getElementById('rp_sec_contadores').checked = true;
  document.getElementById('rp_sec_leads').checked = false;
  updateReportsPrintPreview();
}

function getReportsPrintFilterValues() {
  return {
    di: document.getElementById('rp_data_ini')?.value || '',
    df: document.getElementById('rp_data_fim')?.value || '',
    cdi: document.getElementById('rp_comp_ini')?.value || '',
    cdf: document.getElementById('rp_comp_fim')?.value || '',
    pr: document.getElementById('rp_produto')?.value || '',
    cid: (document.getElementById('rp_cidade')?.value || '').trim(),
    cntId: document.getElementById('rp_contador')?.value || ''
  };
}

function updateReportsPrintPreview() {
  const pf = getReportsPrintFilterValues();
  const ds = getReportDataset(pf.di, pf.df, pf);
  const vendas = ds.filter(l => ['Fechado', 'Pós-Venda'].includes(l.status));
  const fat = vendas.reduce((s, l) => s + (Number(l.valor_fechamento) || 0), 0);
  const box = document.getElementById('rp_preview_count');
  if (box) {
    box.textContent = `Recorte encontrado: ${ds.length} lead(s) • ${vendas.length} venda(s) • ${fmtMoney(fat)} fechados (sem Migração BD)`;
  }
}

function executeReportsPrintReport() {
  const pf = getReportsPrintFilterValues();
  const ds = getReportDataset(pf.di, pf.df, pf);
  const vendas = ds.filter(l => ['Fechado', 'Pós-Venda'].includes(l.status));
  const cancelados = ds.filter(l => l.status === 'Cancelado');
  const fat = vendas.reduce((s, l) => s + (Number(l.valor_fechamento) || 0), 0);
  const com = vendas.reduce((s, l) => s + calcCommissionBreakdown(l).totalComissao, 0);
  const conv = ds.length ? ((vendas.length / ds.length) * 100).toFixed(1) : '0.0';

  const secKpis = document.getElementById('rp_sec_kpis')?.checked;
  const secCidades = document.getElementById('rp_sec_cidades')?.checked;
  const secContadores = document.getElementById('rp_sec_contadores')?.checked;
  const secLeads = document.getElementById('rp_sec_leads')?.checked;

  const cntObj = pf.cntId ? (allContadores || []).find(c => String(c.id) === String(pf.cntId)) : null;
  const metaParts = [
    `Período: ${pf.di ? fmtBR(pf.di) : 'Início'} a ${pf.df ? fmtBR(pf.df) : 'Hoje'}`,
    pf.cdi || pf.cdf ? `Comparativo: ${pf.cdi ? fmtBR(pf.cdi) : 'Início'} a ${pf.cdf ? fmtBR(pf.cdf) : 'Hoje'}` : null,
    `Produto: ${pf.pr || 'Todos (sem Migração BD)'}`,
    `Cidade: ${pf.cid || 'Todas'}`,
    `Contador: ${cntObj ? cntObj.escritorio : 'Todos'}`
  ].filter(Boolean).join(' • ');

  let html = `
    <div class="print-sheet-header">
      <div>
        <h1>Relatório Gerencial — CRM Pedro Ivo</h1>
        <p>${repEscapeHtml(metaParts)}</p>
      </div>
      <div class="print-sheet-meta">
        Emitido em: ${new Date().toLocaleString('pt-BR')}<br>
        BemaSoft Automação Comercial
      </div>
    </div>
  `;

  if (secKpis) {
    html += `
      <div class="print-sheet-section-title">Resumo Executivo do Período</div>
      <table class="print-sheet-table">
        <thead><tr><th>Faturamento</th><th>Leads</th><th>Vendas Fechadas</th><th>Conversão</th><th>Comissões Geradas</th><th>Perdidos</th></tr></thead>
        <tbody><tr>
          <td class="num-right"><strong>${fmtMoney(fat)}</strong></td>
          <td>${ds.length}</td>
          <td>${vendas.length}</td>
          <td>${conv}%</td>
          <td class="num-right">${fmtMoney(com)}</td>
          <td>${cancelados.length}</td>
        </tr></tbody>
      </table>
    `;
  }

  if (secCidades) {
    const cityMap = {};
    ds.forEach(l => {
      const k = `${(l.cidade || 'Não inf.').trim()}/${l.estado || ''}`;
      if (!cityMap[k]) cityMap[k] = { leads: 0, vendas: 0, fat: 0 };
      cityMap[k].leads++;
      if (['Fechado', 'Pós-Venda'].includes(l.status)) {
        cityMap[k].vendas++;
        cityMap[k].fat += Number(l.valor_fechamento) || 0;
      }
    });
    const rows = Object.entries(cityMap).sort((a, b) => b[1].fat - a[1].fat || b[1].leads - a[1].leads);
    html += `
      <div class="print-sheet-section-title">Desempenho Regional por Cidade / UF</div>
      <table class="print-sheet-table">
        <thead><tr><th>Cidade / UF</th><th>Leads</th><th>Vendas</th><th>Conversão</th><th class="num-right">Faturamento</th></tr></thead>
        <tbody>${rows.length ? rows.map(([c, d]) => `
          <tr><td>${repEscapeHtml(c)}</td><td>${d.leads}</td><td>${d.vendas}</td><td>${d.leads ? ((d.vendas / d.leads) * 100).toFixed(1) : '0.0'}%</td><td class="num-right">${fmtMoney(d.fat)}</td></tr>
        `).join('') : '<tr><td colspan="5">Sem registros.</td></tr>'}</tbody>
      </table>
    `;
  }

  if (secContadores) {
    const cidLower = pf.cid.toLowerCase();
    const prospList = (allProspeccoes || []).filter(p => {
      if (cidLower && !(p.cidade || '').toLowerCase().includes(cidLower)) return false;
      if (pf.cntId && String(p.contador_id || '') !== String(pf.cntId)) return false;
      if (pf.di && (p.data_visita || '') < pf.di) return false;
      if (pf.df && (p.data_visita || '') > pf.df) return false;
      return true;
    });
    const cntList = pf.cntId ? (allContadores || []).filter(c => String(c.id) === String(pf.cntId)) : (allContadores || []);
    const cntRows = cntList.map(c => {
      const lC = ds.filter(l => Number(l.contador_id) === Number(c.id));
      const pC = prospList.filter(p => Number(p.contador_id) === Number(c.id));
      const vC = lC.filter(l => ['Fechado', 'Pós-Venda'].includes(l.status));
      const fC = vC.reduce((s, l) => s + (Number(l.valor_fechamento) || 0), 0);
      return { escritorio: c.escritorio, cidade: `${c.cidade || ''}/${c.estado || ''}`, p: pC.length, l: lC.length, tot: lC.length + pC.length, v: vC.length, fat: fC };
    }).sort((a, b) => b.tot - a.tot || b.fat - a.fat);

    html += `
      <div class="print-sheet-section-title">Performance de Contadores Parceiros</div>
      <table class="print-sheet-table">
        <thead><tr><th>Escritório</th><th>Cidade/UF</th><th>Prospecções</th><th>Leads</th><th>Total Ind.</th><th>Vendas</th><th class="num-right">Faturamento</th></tr></thead>
        <tbody>${cntRows.length ? cntRows.map(r => `
          <tr><td>${repEscapeHtml(r.escritorio)}</td><td>${repEscapeHtml(r.cidade)}</td><td>${r.p}</td><td>${r.l}</td><td>${r.tot}</td><td>${r.v}</td><td class="num-right">${fmtMoney(r.fat)}</td></tr>
        `).join('') : '<tr><td colspan="7">Sem registros.</td></tr>'}</tbody>
      </table>
    `;
  }

  if (secLeads) {
    html += `
      <div class="print-sheet-section-title">Detalhamento de Leads (${ds.length})</div>
      <table class="print-sheet-table">
        <thead><tr><th>Empresa / Fantasia</th><th>Cidade/UF</th><th>Produto</th><th>Origem</th><th>Status</th><th>Data</th><th class="num-right">Valor</th></tr></thead>
        <tbody>${ds.length ? ds.map(l => {
          const dt = ['Fechado', 'Pós-Venda'].includes(l.status) ? (l.data_fechamento || l.data_cadastro) : l.data_cadastro;
          const v = Number(l.valor_fechamento || l.valor_com_perm || 0);
          return `<tr>
            <td>${repEscapeHtml(l.empresa || l.nome_lead || '—')}</td>
            <td>${repEscapeHtml(`${l.cidade || '—'}/${l.estado || ''}`)}</td>
            <td>${repEscapeHtml(getReportLeadProduct(l))}</td>
            <td>${repEscapeHtml(l.origem || '—')}</td>
            <td>${repEscapeHtml(l.status || '—')}</td>
            <td>${dt ? fmtBR(dt) : '—'}</td>
            <td class="num-right">${fmtMoney(v)}</td>
          </tr>`;
        }).join('') : '<tr><td colspan="7">Sem registros.</td></tr>'}</tbody>
      </table>
    `;
  }

  const sheet = document.getElementById('printOnlySheet');
  if (sheet) sheet.innerHTML = html;
  closeReportsPrintModal();
  setTimeout(() => window.print(), 120);
}

function exportAnalyticalReportCSV() {
  const f = getReportFilterValues();
  const ds = getReportDataset(f.di, f.df, f);
  const esc = v => `"${String(v ?? '').replace(/"/g, '""')}"`;

  const headers = [
    'Empresa', 'Contato', 'CNPJ', 'Cidade', 'UF', 'Produto', 'Origem',
    'Contador ID', 'Status', 'Data Referencia', 'Valor Fechamento', 'Comissao Total', 'Motivo Perda'
  ];

  const rows = ds.map(l => {
    const dt = ['Fechado', 'Pós-Venda'].includes(l.status) ? (l.data_fechamento || l.data_cadastro) : l.data_cadastro;
    const com = ['Fechado', 'Pós-Venda'].includes(l.status) ? calcCommissionBreakdown(l).totalComissao : 0;
    return [
      l.empresa || '',
      l.nome_lead || '',
      l.cnpj || '',
      l.cidade || '',
      l.estado || '',
      getReportLeadProduct(l),
      l.origem || '',
      l.contador_id || '',
      l.status || '',
      dt || '',
      Number(l.valor_fechamento || 0).toFixed(2).replace('.', ','),
      Number(com || 0).toFixed(2).replace('.', ','),
      l.motivo_perda || ''
    ].map(esc).join(';');
  });

  const csv = '\uFEFF' + [headers.map(esc).join(';'), ...rows].join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `relatorio-gerencial-${todayStr()}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
  if (typeof showToast === 'function') {
    showToast(`Exportados ${ds.length} registros (sem Migração BD).`, 'success');
  }
}
