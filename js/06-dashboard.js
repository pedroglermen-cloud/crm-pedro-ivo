/* ==========================================================================
   DASHBOARD COMERCIAL
   ========================================================================== */
function renderDashboard() {
  const mesSel = document.getElementById('dashMonthFilter').value || todayStr().slice(0, 7);
  const [y, m] = mesSel.split('-').map(Number);
  const prevDate = new Date(y, m - 2, 1);
  const prevMes = `${prevDate.getFullYear()}-${String(prevDate.getMonth()+1).padStart(2,'0')}`;
  const hoje = todayStr();

  const vendasMes = allLeads.filter(l => ['Fechado','Pós-Venda'].includes(l.status) && ((l.data_fechamento || l.data_cadastro || '').startsWith(mesSel)));
  const vendasPrev = allLeads.filter(l => ['Fechado','Pós-Venda'].includes(l.status) && ((l.data_fechamento || l.data_cadastro || '').startsWith(prevMes)));

  const fatMes = vendasMes.reduce((s, l) => s + (Number(l.valor_fechamento) || 0), 0);
  const fatPrev = vendasPrev.reduce((s, l) => s + (Number(l.valor_fechamento) || 0), 0);
  const diffFat = fatPrev > 0 ? (((fatMes - fatPrev) / fatPrev) * 100).toFixed(1) : null;

  const totalBase = allLeads.filter(l => !l.arquivado).length;
  const totalFechGeral = allLeads.filter(l => !l.arquivado && ['Fechado','Pós-Venda'].includes(l.status)).length;
  const convGeral = totalBase ? ((totalFechGeral / totalBase) * 100).toFixed(1) : '0.0';
  const ticketMedio = vendasMes.length ? (fatMes / vendasMes.length) : 0;

  let comRecebida = 0, comPendente = 0;
  allLeads.filter(l => ['Fechado','Pós-Venda'].includes(l.status)).forEach(l => {
    const c = calcCommissionBreakdown(l);
    comRecebida += c.pago;
    comPendente += c.aReceber;
  });

  document.getElementById('dashResultadoKpis').innerHTML = `
    <div class="kpi-card green cyber-glow"><div class="kpi-head"><span class="kpi-title">Faturamento (${mesSel})</span><span>💵</span></div><div class="kpi-val">${fmtMoney(fatMes)}</div><div class="kpi-sub">${diffFat === null ? 'Sem base anterior' : (Number(diffFat)>=0 ? '▲ +'+diffFat+'% vs mês ant.' : '▼ '+diffFat+'% vs mês ant.')}</div></div>
    <div class="kpi-card green cyber-glow"><div class="kpi-head"><span class="kpi-title">Vendas Fechadas</span><span>✅</span></div><div class="kpi-val">${vendasMes.length}</div><div class="kpi-sub">Ticket médio: ${fmtMoney(ticketMedio)}</div></div>
    <div class="kpi-card cyber-glow"><div class="kpi-head"><span class="kpi-title">Taxa de Conversão</span><span>🎯</span></div><div class="kpi-val">${convGeral}%</div><div class="kpi-sub">${totalFechGeral} fechados de ${totalBase} leads</div></div>
    <div class="kpi-card purple cyber-glow"><div class="kpi-head"><span class="kpi-title">Comissões (Rec. / Pend.)</span><span>💰</span></div><div class="kpi-val">${fmtMoney(comRecebida)}</div><div class="kpi-sub">A receber: <strong style="color:#FBBF24;">${fmtMoney(comPendente)}</strong></div></div>
  `;

  const metaObj = getMetaForMonth(mesSel);
  const pctMeta = metaObj.meta_faturamento > 0 ? Math.min(100, (fatMes / metaObj.meta_faturamento) * 100) : 0;
  const faltaMeta = Math.max(0, metaObj.meta_faturamento - fatMes);
  document.getElementById('dashMetaCard').innerHTML = `
    <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;">
      <div>
        <strong style="font-size:14px;">🏆 Meta Mensal de Faturamento (${mesSel})</strong>
        <span style="font-size:12px;color:var(--text-secondary);margin-left:8px;">Alvo: ${fmtMoney(metaObj.meta_faturamento)}</span>
      </div>
      <div style="font-size:13px;font-weight:800;color:var(--bema-cyan-bright);">
        ${fmtMoney(fatMes)} realizados (${pctMeta.toFixed(1)}%) • Restante: ${fmtMoney(faltaMeta)}
      </div>
    </div>
    <div class="progress-track"><div class="progress-fill ${pctMeta >= 100 ? 'ok' : (pctMeta < 50 ? 'warn' : '')}" style="width:${pctMeta}%;"></div></div>
  `;

  const monthFatMap = {}, monthComMap = {};
  allLeads.filter(l => ['Fechado','Pós-Venda'].includes(l.status)).forEach(l => {
    const ym = (l.data_fechamento || l.data_cadastro || hoje).slice(0, 7);
    monthFatMap[ym] = (monthFatMap[ym] || 0) + (Number(l.valor_fechamento) || 0);
    monthComMap[ym] = (monthComMap[ym] || 0) + calcCommissionBreakdown(l).totalComissao;
  });
  const mKeys = Object.keys(monthFatMap).sort().slice(-6);
  const labelsEv = mKeys.length ? mKeys : [mesSel];
  renderChart('chartDashEvolucao', 'line', labelsEv, [
    {
      label: 'Faturamento (R$)',
      data: mKeys.length ? mKeys.map(k => monthFatMap[k]) : [0],
      borderColor: '#00B4F0',
      backgroundColor: 'rgba(0, 180, 240, 0.18)',
      borderWidth: 3,
      pointRadius: 5,
      pointBackgroundColor: '#38BDF8',
      tension: 0.35,
      fill: true
    },
    {
      label: 'Comissão Gerada (R$)',
      data: mKeys.length ? mKeys.map(k => monthComMap[k]) : [0],
      borderColor: '#10B981',
      backgroundColor: 'rgba(16, 185, 129, 0.12)',
      borderWidth: 2.5,
      pointRadius: 4,
      pointBackgroundColor: '#34D399',
      tension: 0.35,
      fill: true
    }
  ], null, false, true);

  const prods = ['Software', 'Migração BD', 'Equipamentos'];
  const convProds = prods.map(p => {
    const tot = allLeads.filter(l => l.produto === p).length;
    const fch = allLeads.filter(l => l.produto === p && ['Fechado','Pós-Venda'].includes(l.status)).length;
    return tot ? Number(((fch / tot) * 100).toFixed(1)) : 0;
  });
  renderChart('chartDashConvProd', 'bar', prods, convProds, ['#3B82F6','#00B4F0','#10B981'], false, false);

  const emNegList = allLeads.filter(l => !l.arquivado && l.status === 'Negociando');
  const propList = allLeads.filter(l => !l.arquivado && l.status === 'Proposta');
  const openPipeList = allLeads.filter(l => !l.arquivado && ['Novo','Negociando','Proposta'].includes(l.status));

  const getLeadPipeVal = l => Number(l.valor_com_perm || l.valor_sem_perm || l.valor_fechamento || 0);
  const valEmNeg = emNegList.reduce((s, l) => s + getLeadPipeVal(l), 0);
  const valProps = propList.reduce((s, l) => s + getLeadPipeVal(l), 0);
  const valBrutoTotal = openPipeList.reduce((s, l) => s + getLeadPipeVal(l), 0);
  const valPonderadoTotal = openPipeList.reduce((s, l) => {
    const prob = Math.min(100, Math.max(0, Number(l.probabilidade ?? 30))) / 100;
    return s + (getLeadPipeVal(l) * prob);
  }, 0);

  document.getElementById('dashPrevisaoKpis').innerHTML = `
    <div class="kpi-card amber cyber-glow"><div class="kpi-head"><span class="kpi-title">Em Negociação</span><span>🤝</span></div><div class="kpi-val">${emNegList.length}</div><div class="kpi-sub">Volume: ${fmtMoney(valEmNeg)}</div></div>
    <div class="kpi-card purple cyber-glow"><div class="kpi-head"><span class="kpi-title">Propostas Enviadas</span><span>📄</span></div><div class="kpi-val">${propList.length}</div><div class="kpi-sub">Volume: ${fmtMoney(valProps)}</div></div>
    <div class="kpi-card cyber-glow"><div class="kpi-head"><span class="kpi-title">Pipeline Bruto Ativo</span><span>📊</span></div><div class="kpi-val">${fmtMoney(valBrutoTotal)}</div><div class="kpi-sub">${openPipeList.length} oportunidades em aberto</div></div>
    <div class="kpi-card green cyber-glow"><div class="kpi-head"><span class="kpi-title">Previsão Ponderada</span><span>🔮</span></div><div class="kpi-val">${fmtMoney(valPonderadoTotal)}</div><div class="kpi-sub">Ajustada pela probabilidade (%)</div></div>
  `;

  const pipeStages = ['Novo', 'Negociando', 'Proposta'];
  const stageBruto = pipeStages.map(st => openPipeList.filter(l => l.status === st).reduce((s, l) => s + getLeadPipeVal(l), 0));
  const stagePonderado = pipeStages.map(st => openPipeList.filter(l => l.status === st).reduce((s, l) => s + (getLeadPipeVal(l) * ((Number(l.probabilidade ?? 30))/100)), 0));

  renderChart('chartDashPipeline', 'bar', pipeStages, [
    { label: 'Volume Bruto (R$)', data: stageBruto, backgroundColor: 'rgba(56, 189, 248, 0.45)', borderColor: '#38BDF8', borderWidth: 1.5, borderRadius: 8 },
    { label: 'Previsão Ponderada (R$)', data: stagePonderado, backgroundColor: '#10B981', borderRadius: 8 }
  ], null, false, true);

  const rank = prods.map(p => {
    const vendas = allLeads.filter(l => ['Fechado','Pós-Venda'].includes(l.status) && (l.produto_vendido || l.produto) === p);
    const val = vendas.reduce((s, l) => s + (Number(l.valor_fechamento) || 0), 0);
    return { p, qtd: vendas.length, val };
  }).sort((a, b) => b.val - a.val);

  document.getElementById('dashProdRanking').innerHTML = rank.map((r, i) => `
    <div class="agenda-item" style="margin-bottom:0;">
      <div><strong>#${i+1} ${r.p}</strong><br><small style="color:var(--text-secondary)">${r.qtd} venda(s) fechada(s)</small></div>
      <strong style="color:var(--success);font-size:14px;">${fmtMoney(r.val)}</strong>
    </div>
  `).join('');

  const openLeads = allLeads.filter(l => !l.arquivado && !['Fechado','Cancelado'].includes(l.status));
  const lateList = openLeads.filter(l => l.proximo_contato && l.proximo_contato < hoje).sort((a,b) => a.proximo_contato.localeCompare(b.proximo_contato));
  const hojeList = openLeads.filter(l => l.proximo_contato === hoje);
  const staleList = openLeads.filter(l => calcDaysWithoutContact(l.ultimo_contato) > 7).sort((a,b) => calcDaysWithoutContact(b.ultimo_contato) - calcDaysWithoutContact(a.ultimo_contato));

  document.getElementById('dashAcaoKpis').innerHTML = `
    <div class="kpi-card danger cyber-glow"><div class="kpi-head"><span class="kpi-title">Compromissos Atrasados</span><span>🚨</span></div><div class="kpi-val">${lateList.length}</div><div class="kpi-sub">Prioridade máxima de retorno</div></div>
    <div class="kpi-card amber cyber-glow"><div class="kpi-head"><span class="kpi-title">Compromissos de Hoje</span><span>📞</span></div><div class="kpi-val">${hojeList.length}</div><div class="kpi-sub">Agendados para ${fmtBR(hoje)}</div></div>
    <div class="kpi-card cyber-glow"><div class="kpi-head"><span class="kpi-title">Sem Contato (&gt;7 dias)</span><span>⏳</span></div><div class="kpi-val">${staleList.length}</div><div class="kpi-sub">Risco de esfriamento</div></div>
  `;

  document.getElementById('dashLateCalls').innerHTML = lateList.length ? lateList.slice(0, 5).map(l => `
    <div class="agenda-item" style="border-left-color:#EF4444;">
      <div><strong>${l.nome_lead}</strong><br><small style="color:#FCA5A5;">${l.empresa} • Prev.: ${fmtBR(l.proximo_contato)}</small></div>
      <button type="button" class="btn btn-danger btn-sm" onclick="completeAgendaContact(${l.id})">✓ Tratar</button>
    </div>
  `).join('') : '<small style="color:var(--text-secondary)">Nenhum compromisso atrasado.</small>';

  document.getElementById('dashTodayCalls').innerHTML = hojeList.length ? hojeList.slice(0, 5).map(l => `
    <div class="agenda-item" style="border-left-color:#F59E0B;">
      <div><strong>${l.nome_lead}</strong><br><small style="color:var(--text-secondary)">${l.empresa} • ${l.telefone}</small></div>
      <button type="button" class="btn btn-success btn-sm" onclick="completeAgendaContact(${l.id})">✓ Concluir</button>
    </div>
  `).join('') : '<small style="color:var(--text-secondary)">Nenhum compromisso agendado para hoje.</small>';

  document.getElementById('dashStaleLeads').innerHTML = staleList.length ? staleList.slice(0, 5).map(l => `
    <div class="agenda-item" style="border-left-color:#00B4F0;">
      <div><strong>${l.empresa}</strong><br><small style="color:#7DD3FC;">${calcDaysWithoutContact(l.ultimo_contato)} dias sem contato</small></div>
      <button type="button" class="btn btn-outline btn-sm" onclick="openClientProfile(${l.id})">Ficha</button>
    </div>
  `).join('') : '<small style="color:var(--text-secondary)">Nenhuma oportunidade parada há mais de 7 dias.</small>';

  const prospPeriod = document.getElementById('dashProspPeriodFilter')?.value || 'month';
  const prospFiltered = prospPeriod === 'month'
    ? allProspeccoes.filter(p => (p.data_visita || '').startsWith(mesSel))
    : [...allProspeccoes];

  const totalVisitasP = prospFiltered.length;
  const convVisitasP = prospFiltered.filter(p => Boolean(p.convertido_lead_id)).length;
  const pendVisitasP = totalVisitasP - convVisitasP;
  const taxaConvVisitasP = totalVisitasP > 0 ? ((convVisitasP / totalVisitasP) * 100).toFixed(1) : '0.0';
  const cidadesUnicasP = new Set(prospFiltered.map(p => (p.cidade || 'Não inf.').trim().toUpperCase())).size;

  const prospKpiContainer = document.getElementById('dashProspeccaoKpis');
  if (prospKpiContainer) {
    prospKpiContainer.innerHTML = `
      <div class="kpi-card purple cyber-glow"><div class="kpi-head"><span class="kpi-title">Total de Visitas</span><span>🚶</span></div><div class="kpi-val">${totalVisitasP}</div><div class="kpi-sub">${cidadesUnicasP} cidade(s) visitada(s)</div></div>
      <div class="kpi-card green cyber-glow"><div class="kpi-head"><span class="kpi-title">Convertidas em Lead</span><span>🚀</span></div><div class="kpi-val">${convVisitasP}</div><div class="kpi-sub">Enviadas ao funil comercial</div></div>
      <div class="kpi-card amber cyber-glow"><div class="kpi-head"><span class="kpi-title">Aguardando Conversão</span><span>⏳</span></div><div class="kpi-val">${pendVisitasP}</div><div class="kpi-sub">Visitas em prospecção ativa</div></div>
      <div class="kpi-card cyber-glow"><div class="kpi-head"><span class="kpi-title">Taxa de Conversão (%)</span><span>🎯</span></div><div class="kpi-val">${taxaConvVisitasP}%</div><div class="kpi-sub">Aproveitamento visita → lead</div></div>
    `;
  }

  const prospCityMap = {};
  prospFiltered.forEach(p => {
    const rawCity = (p.cidade || 'Não informada').trim();
    const key = rawCity ? rawCity.charAt(0).toUpperCase() + rawCity.slice(1) : 'Não informada';
    if (!prospCityMap[key]) prospCityMap[key] = { visitas: 0, conv: 0, pend: 0 };
    prospCityMap[key].visitas++;
    if (p.convertido_lead_id) prospCityMap[key].conv++;
    else prospCityMap[key].pend++;
  });
  const cityEntries = Object.entries(prospCityMap).sort((a, b) => b[1].visitas - a[1].visitas);
  const topProspCities = cityEntries.slice(0, 10);

  renderChart('chartDashProspCidade', 'bar',
    topProspCities.length ? topProspCities.map(c => c[0]) : ['Sem visitas'],
    [
      {
        label: 'Visitas Realizadas',
        data: topProspCities.length ? topProspCities.map(c => c[1].visitas) : [0],
        backgroundColor: 'rgba(139, 92, 246, 0.55)',
        borderColor: '#A78BFA',
        borderWidth: 1.5,
        borderRadius: 7
      },
      {
        label: 'Convertidas em Lead',
        data: topProspCities.length ? topProspCities.map(c => c[1].conv) : [0],
        backgroundColor: '#10B981',
        borderRadius: 7
      }
    ],
    null, false, false
  );

  const prospDateMap = {};
  prospFiltered.forEach(p => {
    const d = p.data_visita || todayStr();
    if (!prospDateMap[d]) prospDateMap[d] = { visitas: 0, conv: 0 };
    prospDateMap[d].visitas++;
    if (p.convertido_lead_id) prospDateMap[d].conv++;
  });
  const dateKeys = Object.keys(prospDateMap).sort().slice(-15);
  const dateLabels = dateKeys.length ? dateKeys.map(d => fmtBR(d).slice(0, 5)) : ['Sem dados'];

  renderChart('chartDashProspData', 'line',
    dateLabels,
    [
      {
        label: 'Visitas no Dia',
        data: dateKeys.length ? dateKeys.map(k => prospDateMap[k].visitas) : [0],
        borderColor: '#00B4F0',
        backgroundColor: 'rgba(0, 180, 240, 0.18)',
        borderWidth: 3,
        pointRadius: 5,
        pointBackgroundColor: '#38BDF8',
        tension: 0.35,
        fill: true
      },
      {
        label: 'Convertidas em Lead',
        data: dateKeys.length ? dateKeys.map(k => prospDateMap[k].conv) : [0],
        borderColor: '#10B981',
        backgroundColor: 'rgba(16, 185, 129, 0.14)',
        borderWidth: 2.5,
        pointRadius: 4,
        pointBackgroundColor: '#34D399',
        tension: 0.35,
        fill: true
      }
    ],
    null, false, false
  );

  const convPctData = topProspCities.map(c => c[1].visitas > 0 ? Number(((c[1].conv / c[1].visitas) * 100).toFixed(1)) : 0);
  renderChart('chartDashProspConvPct', 'bar',
    topProspCities.length ? topProspCities.map(c => c[0]) : ['Sem visitas'],
    topProspCities.length ? convPctData : [0],
    ['#10B981', '#00B4F0', '#8B5CF6', '#F59E0B', '#3B82F6', '#14B8A6'],
    true, false
  );

  const cityTblBody = document.getElementById('dashProspCityTableBody');
  if (cityTblBody) {
    cityTblBody.innerHTML = cityEntries.length ? cityEntries.map(([cidade, info]) => {
      const pct = info.visitas > 0 ? ((info.conv / info.visitas) * 100).toFixed(1) : '0.0';
      return `
        <tr>
          <td><strong>${cidade}</strong></td>
          <td>${info.visitas}</td>
          <td>${info.pend}</td>
          <td><strong style="color:var(--success);">${info.conv}</strong></td>
          <td><span class="tag-pill">${pct}%</span></td>
        </tr>
      `;
    }).join('') : '<tr><td colspan="5" style="text-align:center;color:var(--text-secondary);">Nenhuma visita registrada no período selecionado.</td></tr>';
  }
}

