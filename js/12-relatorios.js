/* ==========================================================================
   RELATÓRIOS GERENCIAIS & COMPARATIVO ENTRE PERÍODOS
   ========================================================================== */
function getReportDataset(di, df) {
  const pr = document.getElementById('rProduto').value;
  const cid = document.getElementById('rCidade').value.trim().toLowerCase();
  return allLeads.filter(l => {
    if (pr && l.produto !== pr) return false;
    if (cid && !(l.cidade || '').toLowerCase().includes(cid)) return false;
    const refDate = ['Fechado','Pós-Venda'].includes(l.status) ? (l.data_fechamento || l.data_cadastro) : l.data_cadastro;
    if (di && (refDate || '') < di) return false;
    if (df && (refDate || '') > df) return false;
    return true;
  });
}

function clearReportFilters() {
  document.getElementById('rDataIni').value = '';
  document.getElementById('rDataFim').value = '';
  document.getElementById('rCompIni').value = '';
  document.getElementById('rCompFim').value = '';
  document.getElementById('rProduto').value = '';
  document.getElementById('rCidade').value = '';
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
    const prod = (l.produto_vendido || l.produto || '').trim();
    if (prod === 'Equipamentos') return allowEquip;
    return allowSoft;
  });
}

function renderReports() {
  const di = document.getElementById('rDataIni')?.value || '';
  const df = document.getElementById('rDataFim')?.value || '';
  const cdi = document.getElementById('rCompIni')?.value || '';
  const cdf = document.getElementById('rCompFim')?.value || '';
  const cid = (document.getElementById('rCidade')?.value || '').trim().toLowerCase();

  const mainList = getReportDataset(di, df);
  const vendas = mainList.filter(l => ['Fechado','Pós-Venda'].includes(l.status));
  const cancelados = mainList.filter(l => l.status === 'Cancelado');
  const fat = vendas.reduce((s, l) => s + (Number(l.valor_fechamento) || 0), 0);
  const com = vendas.reduce((s, l) => s + calcCommissionBreakdown(l).totalComissao, 0);
  const conv = mainList.length ? ((vendas.length / mainList.length) * 100).toFixed(1) : '0.0';

  let compText = 'Defina período comparativo acima';
  if (cdi || cdf) {
    const compList = getReportDataset(cdi, cdf);
    const compVendas = compList.filter(l => ['Fechado','Pós-Venda'].includes(l.status));
    const compFat = compVendas.reduce((s, l) => s + (Number(l.valor_fechamento) || 0), 0);
    const diff = compFat > 0 ? (((fat - compFat) / compFat) * 100).toFixed(1) : '100.0';
    compText = `Período ant.: ${fmtMoney(compFat)} (${Number(diff)>=0 ? '+'+diff+'%' : diff+'%'})`;
  }

  document.getElementById('reportKpis').innerHTML = `
    <div class="kpi-card green cyber-glow"><div class="kpi-head"><span class="kpi-title">Faturamento no Período</span><span>💵</span></div><div class="kpi-val">${fmtMoney(fat)}</div><div class="kpi-sub">${compText}</div></div>
    <div class="kpi-card cyber-glow"><div class="kpi-head"><span class="kpi-title">Leads / Vendas</span><span>🎯</span></div><div class="kpi-val">${mainList.length} / ${vendas.length}</div><div class="kpi-sub">Conversão: ${conv}%</div></div>
    <div class="kpi-card purple cyber-glow"><div class="kpi-head"><span class="kpi-title">Comissões Geradas</span><span>💰</span></div><div class="kpi-val">${fmtMoney(com)}</div><div class="kpi-sub">Ticket médio: ${fmtMoney(vendas.length ? fat/vendas.length : 0)}</div></div>
    <div class="kpi-card danger cyber-glow"><div class="kpi-head"><span class="kpi-title">Negócios Perdidos</span><span>⚠️</span></div><div class="kpi-val">${cancelados.length}</div><div class="kpi-sub">Taxa perda: ${mainList.length ? ((cancelados.length/mainList.length)*100).toFixed(1) : 0}%</div></div>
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

  const prods = ['Software', 'Migração BD', 'Equipamentos'];
  const fatProd = prods.map(p => vendas.filter(l => (l.produto_vendido || l.produto) === p).reduce((s,l) => s + (Number(l.valor_fechamento)||0), 0));
  renderChart('chartRepProduto', 'doughnut', prods, fatProd, ['#3B82F6','#00B4F0','#10B981'], false, true);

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
  renderChart('chartRepPerdas', 'bar', lKeys.length ? lKeys : ['Sem perdas'], lKeys.length ? lKeys.map(k => lossMap[k]) : [0], ['#EF4444','#F59E0B','#8B5CF6','#64748B'], true, false);

  const buildCityStats = (subsetLeads) => {
    const map = {};
    subsetLeads.forEach(l => {
      const k = `${(l.cidade || 'Não inf.').trim()}/${l.estado || ''}`;
      if (!map[k]) map[k] = { leads: 0, vendas: 0, fat: 0 };
      map[k].leads++;
      if (['Fechado','Pós-Venda'].includes(l.status)) {
        map[k].vendas++;
        map[k].fat += Number(l.valor_fechamento) || 0;
      }
    });
    return Object.entries(map).sort((a,b) => b[1].fat - a[1].fat || b[1].leads - a[1].leads);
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
  document.getElementById('reportCityBody').innerHTML = tableCitySorted.length ? tableCitySorted.map(([cidade, d]) => {
    const cv = d.leads ? ((d.vendas / d.leads) * 100).toFixed(1) : '0.0';
    return `
      <tr>
        <td><strong>${cidade}</strong></td>
        <td>${d.leads}</td>
        <td><strong>${d.vendas}</strong></td>
        <td><span class="tag-pill">${cv}%</span></td>
        <td><strong style="color:var(--success);">${fmtMoney(d.fat)}</strong></td>
      </tr>
    `;
  }).join('') : '<tr><td colspan="5" style="text-align:center;color:var(--text-secondary);">Nenhum dado para os filtros selecionados.</td></tr>';

  // RELATÓRIO GERENCIAL DE CONTADORES PARCEIROS
  const prospPeriodList = allProspeccoes.filter(p => {
    if (cid && !(p.cidade || '').toLowerCase().includes(cid)) return false;
    if (di && (p.data_visita || '') < di) return false;
    if (df && (p.data_visita || '') > df) return false;
    return true;
  });

  const cntStats = allContadores.map(c => {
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
      <div class="kpi-card purple cyber-glow"><div class="kpi-head"><span class="kpi-title">Contador Líder (Indicações)</span><span>🥇</span></div><div class="kpi-val" style="font-size:17px;">${topContador ? topContador.escritorio : '—'}</div><div class="kpi-sub">${topContador ? `${topContador.totalInd} indicações (${topContador.qtdLeads} leads / ${topContador.qtdProsp} prosp.)` : 'Nenhuma indicação no período'}</div></div>
      <div class="kpi-card cyber-glow"><div class="kpi-head"><span class="kpi-title">Indicações via Contadores</span><span>🤝</span></div><div class="kpi-val">${totalIndGeral}</div><div class="kpi-sub">${contadoresAtivosIndicando} de ${allContadores.length} escritórios indicando</div></div>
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
    topCntFat.length ? topCntFat.map(c => c.fatC) : [0],
    ['#10B981', '#00B4F0', '#8B5CF6', '#F59E0B', '#3B82F6', '#14B8A6'],
    true, true
  );

  const repCntBody = document.getElementById('reportContadoresBody');
  if (repCntBody) {
    repCntBody.innerHTML = cntStats.length ? cntStats.map((c, idx) => `
      <tr style="cursor:pointer;" onclick="openContadorModal(${c.id}, 3)">
        <td><strong>#${idx + 1}</strong></td>
        <td><strong>${c.escritorio}</strong><br><small style="color:var(--text-secondary)">👤 ${c.contador_nome}</small></td>
        <td>${c.cidade || '—'}/${c.estado || ''}</td>
        <td><span class="tag-pill">${c.nivel_parceria}</span></td>
        <td>${c.qtdProsp}</td>
        <td>${c.qtdLeads}</td>
        <td><strong style="color:var(--bema-cyan-bright);">${c.totalInd}</strong></td>
        <td><strong style="color:var(--success);">${c.qtdVendas}</strong></td>
        <td><span class="tag-pill">${c.convC.toFixed(1)}%</span></td>
        <td><strong style="color:var(--success);">${fmtMoney(c.fatC)}</strong></td>
        <td>${c.ultimaVisita}</td>
      </tr>
    `).join('') : '<tr><td colspan="11" style="text-align:center;color:var(--text-secondary);">Nenhum contador cadastrado.</td></tr>';
  }
}

