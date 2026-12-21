/* ==========================================================================
   DASHBOARD COMERCIAL — UPGRADE EXECUTIVO (v20261221dash)
   - Barra de contexto única: Mês, Cidade, Origem e Contador
   - Sincronização de Comissões por Competência + Saldo Global
   - Recolher/Expandir por Nível (1 a 4)
   - Ranking de produtos com .dash-rank-row (sem .agenda-item)
   - Cores semânticas no gráfico de conversão visita → lead (%)
   - Atalho rápido de WhatsApp nos cards de Atrasados e Hoje
   - Tratamento seguro de datas históricas (sem fallback cego para hoje)
   - Impressão / PDF seletiva por Nível (1, 2, 3 e/ou 4)
   ========================================================================== */

let dashCollapsedTiers = {};

function toggleDashTier(tierNum) {
  dashCollapsedTiers[tierNum] = !dashCollapsedTiers[tierNum];
  const el = document.querySelector(`.dash-tier[data-tier="${tierNum}"]`);
  const btn = document.getElementById(`btnToggleTier${tierNum}`);
  if (el) el.classList.toggle('is-collapsed', !!dashCollapsedTiers[tierNum]);
  if (btn) btn.textContent = dashCollapsedTiers[tierNum] ? '▸ Expandir' : '▾ Recolher';
}

function setDashMode(mode) {
  const isCompact = mode === 'exec';
  [1, 2, 3, 4].forEach(n => {
    dashCollapsedTiers[n] = isCompact && (n === 2 || n === 4);
    const el = document.querySelector(`.dash-tier[data-tier="${n}"]`);
    const btn = document.getElementById(`btnToggleTier${n}`);
    if (el) el.classList.toggle('is-collapsed', !!dashCollapsedTiers[n]);
    if (btn) btn.textContent = dashCollapsedTiers[n] ? '▸ Expandir' : '▾ Recolher';
  });
  const btnExec = document.getElementById('btnDashModeExec');
  const btnFull = document.getElementById('btnDashModeFull');
  if (btnExec) btnExec.className = isCompact ? 'btn btn-primary btn-sm' : 'btn btn-outline btn-sm';
  if (btnFull) btnFull.className = !isCompact ? 'btn btn-primary btn-sm' : 'btn btn-outline btn-sm';
}

function clearDashboardFilters() {
  const monthEl = document.getElementById('dashMonthFilter');
  if (monthEl) monthEl.value = todayStr().slice(0, 7);
  ['dashCityFilter', 'dashOrigemFilter', 'dashContadorFilter'].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.value = '';
  });
  const prospPeriod = document.getElementById('dashProspPeriodFilter');
  if (prospPeriod) prospPeriod.value = 'month';
  renderDashboard();
}

function buildDashWhatsLink(lead) {
  const raw = String(lead.whatsapp || lead.telefone || '').replace(/\D/g, '');
  if (!raw) return '';
  const phone = raw.length >= 10 && !raw.startsWith('55') ? `55${raw}` : raw;
  const msg = encodeURIComponent(`Olá ${lead.nome_lead || ''}, tudo bem? Passando para acompanhar nossa conversa sobre a ${lead.empresa || 'empresa'}.`);
  return `https://wa.me/${phone}?text=${msg}`;
}

function populateDashCityOptions() {
  const sel = document.getElementById('dashCityFilter');
  if (!sel) return;
  const current = sel.value;
  const citySet = new Set();
  allLeads.forEach(l => { if (l.cidade && l.cidade.trim()) citySet.add(l.cidade.trim()); });
  allProspeccoes.forEach(p => { if (p.cidade && p.cidade.trim()) citySet.add(p.cidade.trim()); });
  const cities = Array.from(citySet).sort((a, b) => a.localeCompare(b, 'pt-BR'));
  sel.innerHTML = `<option value="">Cidade: Todas</option>` +
    cities.map(c => `<option value="${c}">${c}</option>`).join('');
  if (current && cities.includes(current)) sel.value = current;
}

function getDashFilteredLeads() {
  const city = (document.getElementById('dashCityFilter')?.value || '').trim().toLowerCase();
  const origem = (document.getElementById('dashOrigemFilter')?.value || '').trim();
  const contadorId = (document.getElementById('dashContadorFilter')?.value || '').trim();

  return allLeads.filter(l => {
    if (city && (l.cidade || '').trim().toLowerCase() !== city) return false;
    if (origem && (l.origem || '') !== origem) return false;
    if (contadorId && String(l.contador_id || '') !== contadorId) return false;
    return true;
  });
}

function getDashFilteredProspeccoes(mesSel) {
  const prospPeriod = document.getElementById('dashProspPeriodFilter')?.value || 'month';
  const city = (document.getElementById('dashCityFilter')?.value || '').trim().toLowerCase();
  const contadorId = (document.getElementById('dashContadorFilter')?.value || '').trim();

  return allProspeccoes.filter(p => {
    if (prospPeriod === 'month' && !(p.data_visita || '').startsWith(mesSel)) return false;
    if (city && (p.cidade || '').trim().toLowerCase() !== city) return false;
    if (contadorId && String(p.contador_id || '') !== contadorId) return false;
    return true;
  });
}

function getConvColorByPct(pct) {
  if (pct >= 30) return '#10B981'; // Verde: alta eficiência
  if (pct >= 15) return '#00B4F0'; // Ciano: média eficiência
  return '#F59E0B';                // Âmbar: atenção
}

function renderDashboard() {
  populateDashCityOptions();
  const mesSel = document.getElementById('dashMonthFilter').value || todayStr().slice(0, 7);
  const [y, m] = mesSel.split('-').map(Number);
  const prevDate = new Date(y, m - 2, 1);
  const prevMes = `${prevDate.getFullYear()}-${String(prevDate.getMonth() + 1).padStart(2, '0')}`;
  const hoje = todayStr();

  const leadsBase = getDashFilteredLeads();

  const vendasMes = leadsBase.filter(l =>
    ['Fechado', 'Pós-Venda'].includes(l.status) &&
    ((l.data_fechamento || l.data_cadastro || '').startsWith(mesSel))
  );
  const vendasPrev = leadsBase.filter(l =>
    ['Fechado', 'Pós-Venda'].includes(l.status) &&
    ((l.data_fechamento || l.data_cadastro || '').startsWith(prevMes))
  );

  const fatMes = vendasMes.reduce((s, l) => s + (Number(l.valor_fechamento) || 0), 0);
  const fatPrev = vendasPrev.reduce((s, l) => s + (Number(l.valor_fechamento) || 0), 0);
  const diffFat = fatPrev > 0 ? (((fatMes - fatPrev) / fatPrev) * 100).toFixed(1) : null;

  const totalBase = leadsBase.filter(l => !l.arquivado).length;
  const totalFechGeral = leadsBase.filter(l => !l.arquivado && ['Fechado', 'Pós-Venda'].includes(l.status)).length;
  const convGeral = totalBase ? ((totalFechGeral / totalBase) * 100).toFixed(1) : '0.0';
  const ticketMedio = vendasMes.length ? (fatMes / vendasMes.length) : 0;

  // Comissão da competência selecionada + saldo global de carteira
  let comMesGerada = 0, comMesRecebida = 0, comPendenteGlobal = 0;
  vendasMes.forEach(l => {
    const c = calcCommissionBreakdown(l);
    comMesGerada += c.totalComissao;
    comMesRecebida += c.pago;
  });
  leadsBase.filter(l => ['Fechado', 'Pós-Venda'].includes(l.status)).forEach(l => {
    const c = calcCommissionBreakdown(l);
    comPendenteGlobal += c.aReceber;
  });

  document.getElementById('dashResultadoKpis').innerHTML = `
    <div class="kpi-card green cyber-glow"><div class="kpi-head"><span class="kpi-title">Faturamento (${mesSel})</span><span>💵</span></div><div class="kpi-val">${fmtMoney(fatMes)}</div><div class="kpi-sub">${diffFat === null ? 'Sem base anterior' : (Number(diffFat) >= 0 ? '▲ +' + diffFat + '% vs mês ant.' : '▼ ' + diffFat + '% vs mês ant.')}</div></div>
    <div class="kpi-card green cyber-glow"><div class="kpi-head"><span class="kpi-title">Vendas Fechadas</span><span>✅</span></div><div class="kpi-val">${vendasMes.length}</div><div class="kpi-sub">Ticket médio: ${fmtMoney(ticketMedio)}</div></div>
    <div class="kpi-card cyber-glow"><div class="kpi-head"><span class="kpi-title">Taxa de Conversão</span><span>🎯</span></div><div class="kpi-val">${convGeral}%</div><div class="kpi-sub">${totalFechGeral} fechados de ${totalBase} leads</div></div>
    <div class="kpi-card purple cyber-glow"><div class="kpi-head"><span class="kpi-title">Comissões (${mesSel})</span><span>💰</span></div><div class="kpi-val">${fmtMoney(comMesRecebida)}</div><div class="kpi-sub">Gerada: ${fmtMoney(comMesGerada)} • A rec. global: <strong style="color:#FBBF24;">${fmtMoney(comPendenteGlobal)}</strong></div></div>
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

  // Evolução mensal sem fallback cego para hoje
  const monthFatMap = {}, monthComMap = {};
  leadsBase.filter(l => ['Fechado', 'Pós-Venda'].includes(l.status)).forEach(l => {
    const rawDate = (l.data_fechamento || l.data_cadastro || '').trim();
    if (!rawDate || rawDate.length < 7) return;
    const ym = rawDate.slice(0, 7);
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
    const tot = leadsBase.filter(l => l.produto === p).length;
    const fch = leadsBase.filter(l => l.produto === p && ['Fechado', 'Pós-Venda'].includes(l.status)).length;
    return tot ? Number(((fch / tot) * 100).toFixed(1)) : 0;
  });
  renderChart('chartDashConvProd', 'bar', prods, convProds, ['#3B82F6', '#00B4F0', '#10B981'], false, false);

  // NÍVEL 2: PREVISÃO
  const emNegList = leadsBase.filter(l => !l.arquivado && l.status === 'Negociando');
  const propList = leadsBase.filter(l => !l.arquivado && l.status === 'Proposta');
  const openPipeList = leadsBase.filter(l => !l.arquivado && ['Novo', 'Negociando', 'Proposta'].includes(l.status));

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
  const stagePonderado = pipeStages.map(st => openPipeList.filter(l => l.status === st).reduce((s, l) => s + (getLeadPipeVal(l) * ((Number(l.probabilidade ?? 30)) / 100)), 0));

  renderChart('chartDashPipeline', 'bar', pipeStages, [
    { label: 'Volume Bruto (R$)', data: stageBruto, backgroundColor: 'rgba(56, 189, 248, 0.45)', borderColor: '#38BDF8', borderWidth: 1.5, borderRadius: 8 },
    { label: 'Previsão Ponderada (R$)', data: stagePonderado, backgroundColor: '#10B981', borderRadius: 8 }
  ], null, false, true);

  const rank = prods.map(p => {
    const vendas = leadsBase.filter(l => ['Fechado', 'Pós-Venda'].includes(l.status) && (l.produto_vendido || l.produto) === p);
    const val = vendas.reduce((s, l) => s + (Number(l.valor_fechamento) || 0), 0);
    return { p, qtd: vendas.length, val };
  }).sort((a, b) => b.val - a.val);

  const maxRankVal = Math.max(1, ...rank.map(r => r.val));
  document.getElementById('dashProdRanking').innerHTML = rank.map((r, i) => `
    <div class="dash-rank-row">
      <div class="dash-rank-info">
        <div class="dash-rank-head">
          <strong>#${i + 1} ${r.p}</strong>
          <small>${r.qtd} venda(s) fechada(s)</small>
        </div>
        <div class="dash-rank-bar">
          <div class="dash-rank-bar-fill" style="width:${((r.val / maxRankVal) * 100).toFixed(1)}%;"></div>
        </div>
      </div>
      <strong class="dash-rank-val">${fmtMoney(r.val)}</strong>
    </div>
  `).join('');

  // NÍVEL 3: AÇÃO
  const openLeads = leadsBase.filter(l => !l.arquivado && !['Fechado', 'Cancelado'].includes(l.status));
  const lateList = openLeads.filter(l => l.proximo_contato && l.proximo_contato < hoje).sort((a, b) => a.proximo_contato.localeCompare(b.proximo_contato));
  const hojeList = openLeads.filter(l => l.proximo_contato === hoje);
  const staleList = openLeads.filter(l => calcDaysWithoutContact(l.ultimo_contato) > 7).sort((a, b) => calcDaysWithoutContact(b.ultimo_contato) - calcDaysWithoutContact(a.ultimo_contato));

  document.getElementById('dashAcaoKpis').innerHTML = `
    <div class="kpi-card danger cyber-glow"><div class="kpi-head"><span class="kpi-title">Compromissos Atrasados</span><span>🚨</span></div><div class="kpi-val">${lateList.length}</div><div class="kpi-sub">Prioridade máxima de retorno</div></div>
    <div class="kpi-card amber cyber-glow"><div class="kpi-head"><span class="kpi-title">Compromissos de Hoje</span><span>📞</span></div><div class="kpi-val">${hojeList.length}</div><div class="kpi-sub">Agendados para ${fmtBR(hoje)}</div></div>
    <div class="kpi-card cyber-glow"><div class="kpi-head"><span class="kpi-title">Sem Contato (&gt;7 dias)</span><span>⏳</span></div><div class="kpi-val">${staleList.length}</div><div class="kpi-sub">Risco de esfriamento</div></div>
  `;

  document.getElementById('dashLateCalls').innerHTML = lateList.length ? lateList.slice(0, 5).map(l => {
    const wa = buildDashWhatsLink(l);
    return `
      <div class="agenda-item is-late">
        <div><strong>${l.nome_lead}</strong><br><small style="color:#FCA5A5;">${l.empresa} • Prev.: ${fmtBR(l.proximo_contato)}</small></div>
        <div class="dash-quick-actions">
          ${wa ? `<a class="btn btn-outline btn-sm" href="${wa}" target="_blank" rel="noopener" title="Abrir WhatsApp">💬</a>` : ''}
          <button type="button" class="btn btn-danger btn-sm" onclick="completeAgendaContact(${l.id})">✓ Tratar</button>
        </div>
      </div>
    `;
  }).join('') : '<small style="color:var(--text-secondary)">Nenhum compromisso atrasado.</small>';

  document.getElementById('dashTodayCalls').innerHTML = hojeList.length ? hojeList.slice(0, 5).map(l => {
    const wa = buildDashWhatsLink(l);
    return `
      <div class="agenda-item is-today">
        <div><strong>${l.nome_lead}</strong><br><small style="color:var(--text-secondary)">${l.empresa} • ${l.telefone || 'Sem tel.'}</small></div>
        <div class="dash-quick-actions">
          ${wa ? `<a class="btn btn-outline btn-sm" href="${wa}" target="_blank" rel="noopener" title="Abrir WhatsApp">💬</a>` : ''}
          <button type="button" class="btn btn-success btn-sm" onclick="completeAgendaContact(${l.id})">✓ Concluir</button>
        </div>
      </div>
    `;
  }).join('') : '<small style="color:var(--text-secondary)">Nenhum compromisso agendado para hoje.</small>';

  document.getElementById('dashStaleLeads').innerHTML = staleList.length ? staleList.slice(0, 5).map(l => `
    <div class="agenda-item is-up">
      <div><strong>${l.empresa}</strong><br><small style="color:#7DD3FC;">${calcDaysWithoutContact(l.ultimo_contato)} dias sem contato</small></div>
      <button type="button" class="btn btn-outline btn-sm" onclick="openClientProfile(${l.id})">Ficha</button>
    </div>
  `).join('') : '<small style="color:var(--text-secondary)">Nenhuma oportunidade parada há mais de 7 dias.</small>';

  // NÍVEL 4: TELEMETRIA DE PROSPECÇÃO EM CAMPO
  const prospFiltered = getDashFilteredProspeccoes(mesSel);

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
    const d = (p.data_visita || '').trim();
    if (!d) return;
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

  // Cores semânticas por faixa de eficiência
  const convPctData = topProspCities.map(c => c[1].visitas > 0 ? Number(((c[1].conv / c[1].visitas) * 100).toFixed(1)) : 0);
  const convPctColors = topProspCities.length ? convPctData.map(v => getConvColorByPct(v)) : ['#94A3B8'];
  renderChart('chartDashProspConvPct', 'bar',
    topProspCities.length ? topProspCities.map(c => c[0]) : ['Sem visitas'],
    topProspCities.length ? convPctData : [0],
    convPctColors,
    true, false
  );

  const cityTblBody = document.getElementById('dashProspCityTableBody');
  if (cityTblBody) {
    cityTblBody.innerHTML = cityEntries.length ? cityEntries.map(([cidade, info]) => {
      const pct = info.visitas > 0 ? ((info.conv / info.visitas) * 100).toFixed(1) : '0.0';
      const pctColor = getConvColorByPct(Number(pct));
      return `
        <tr>
          <td><strong>${cidade}</strong></td>
          <td>${info.visitas}</td>
          <td>${info.pend}</td>
          <td><strong style="color:var(--success);">${info.conv}</strong></td>
          <td><span class="tag-pill" style="color:${pctColor};border:1px solid ${pctColor}44;">${pct}%</span></td>
        </tr>
      `;
    }).join('') : '<tr><td colspan="5" style="text-align:center;color:var(--text-secondary);">Nenhuma visita registrada no período selecionado.</td></tr>';
  }
}

/* ==========================================================================
   MODAL & IMPRESSÃO SELETIVA POR NÍVEL DO DASHBOARD
   ========================================================================== */
function openDashboardPrintModal() {
  const modal = document.getElementById('dashPrintModal');
  if (modal) modal.classList.add('open');
}

function closeDashboardPrintModal() {
  const modal = document.getElementById('dashPrintModal');
  if (modal) modal.classList.remove('open');
}

function toggleAllDashPrintLevels(checked) {
  [1, 2, 3, 4].forEach(n => {
    const chk = document.getElementById(`dp_nivel_${n}`);
    if (chk) chk.checked = checked;
  });
}

function executeDashboardPrintReport() {
  const levels = [1, 2, 3, 4].filter(n => document.getElementById(`dp_nivel_${n}`)?.checked);
  if (!levels.length) {
    if (typeof showToast === 'function') showToast('Selecione pelo menos 1 nível para imprimir.', 'warning');
    else alert('Selecione pelo menos 1 nível para imprimir.');
    return;
  }

  const mesSel = document.getElementById('dashMonthFilter')?.value || todayStr().slice(0, 7);
  const city = document.getElementById('dashCityFilter')?.value || 'Todas';
  const origem = document.getElementById('dashOrigemFilter')?.value || 'Todas';
  const leadsBase = getDashFilteredLeads();
  const hoje = todayStr();

  const sheet = document.getElementById('printOnlySheet');
  if (!sheet) return;

  let html = `
    <div class="print-sheet-header">
      <div>
        <h1>Dashboard Comercial — CRM Pedro Ivo</h1>
        <p>BemaSoft Automação Comercial • Relatório Executivo por Níveis</p>
      </div>
      <div class="print-sheet-meta">
        <div><strong>Competência:</strong> ${mesSel}</div>
        <div><strong>Cidade:</strong> ${city} • <strong>Origem:</strong> ${origem}</div>
        <div><strong>Níveis incluídos:</strong> ${levels.join(', ')} • <strong>Gerado em:</strong> ${fmtBR(hoje)}</div>
      </div>
    </div>
  `;

  if (levels.includes(1)) {
    const vendasMes = leadsBase.filter(l => ['Fechado', 'Pós-Venda'].includes(l.status) && ((l.data_fechamento || l.data_cadastro || '').startsWith(mesSel)));
    const fatMes = vendasMes.reduce((s, l) => s + (Number(l.valor_fechamento) || 0), 0);
    const ticketMedio = vendasMes.length ? fatMes / vendasMes.length : 0;
    const totalBase = leadsBase.filter(l => !l.arquivado).length;
    const totalFechGeral = leadsBase.filter(l => !l.arquivado && ['Fechado', 'Pós-Venda'].includes(l.status)).length;
    const convGeral = totalBase ? ((totalFechGeral / totalBase) * 100).toFixed(1) : '0.0';
    let comMesGerada = 0, comMesRecebida = 0, comPendenteGlobal = 0;
    vendasMes.forEach(l => {
      const c = calcCommissionBreakdown(l);
      comMesGerada += c.totalComissao;
      comMesRecebida += c.pago;
    });
    leadsBase.filter(l => ['Fechado', 'Pós-Venda'].includes(l.status)).forEach(l => {
      comPendenteGlobal += calcCommissionBreakdown(l).aReceber;
    });

    html += `
      <div class="print-sheet-section-title">Nível 1 • Resultado (Faturamento, Vendas, Conversão &amp; Comissões)</div>
      <table class="print-sheet-table">
        <thead>
          <tr><th>Faturamento (${mesSel})</th><th>Vendas Fechadas</th><th>Ticket Médio</th><th>Conversão Geral</th><th>Comissão Gerada (${mesSel})</th><th>Comissão Rec. (${mesSel})</th><th>A Receber Global</th></tr>
        </thead>
        <tbody>
          <tr>
            <td class="num-right"><strong>${fmtMoney(fatMes)}</strong></td>
            <td style="text-align:center;">${vendasMes.length}</td>
            <td class="num-right">${fmtMoney(ticketMedio)}</td>
            <td style="text-align:center;">${convGeral}% (${totalFechGeral}/${totalBase})</td>
            <td class="num-right">${fmtMoney(comMesGerada)}</td>
            <td class="num-right">${fmtMoney(comMesRecebida)}</td>
            <td class="num-right">${fmtMoney(comPendenteGlobal)}</td>
          </tr>
        </tbody>
      </table>
    `;
  }

  if (levels.includes(2)) {
    const getLeadPipeVal = l => Number(l.valor_com_perm || l.valor_sem_perm || l.valor_fechamento || 0);
    const openPipe = leadsBase.filter(l => !l.arquivado && ['Novo', 'Negociando', 'Proposta'].includes(l.status));
    const stages = ['Novo', 'Negociando', 'Proposta'];
    const rows = stages.map(st => {
      const list = openPipe.filter(l => l.status === st);
      const bruto = list.reduce((s, l) => s + getLeadPipeVal(l), 0);
      const pond = list.reduce((s, l) => s + getLeadPipeVal(l) * (Math.min(100, Math.max(0, Number(l.probabilidade ?? 30))) / 100), 0);
      return `<tr><td><strong>${st}</strong></td><td style="text-align:center;">${list.length}</td><td class="num-right">${fmtMoney(bruto)}</td><td class="num-right">${fmtMoney(pond)}</td></tr>`;
    }).join('');
    const totBruto = openPipe.reduce((s, l) => s + getLeadPipeVal(l), 0);
    const totPond = openPipe.reduce((s, l) => s + getLeadPipeVal(l) * (Math.min(100, Math.max(0, Number(l.probabilidade ?? 30))) / 100), 0);

    html += `
      <div class="print-sheet-section-title">Nível 2 • Previsão (Pipeline Bruto vs. Ponderado)</div>
      <table class="print-sheet-table">
        <thead><tr><th>Etapa</th><th style="text-align:center;">Qtd. Leads</th><th class="num-right">Volume Bruto</th><th class="num-right">Previsão Ponderada</th></tr></thead>
        <tbody>${rows}</tbody>
        <tfoot><tr><td>TOTAL ABERTO</td><td style="text-align:center;">${openPipe.length}</td><td class="num-right">${fmtMoney(totBruto)}</td><td class="num-right">${fmtMoney(totPond)}</td></tr></tfoot>
      </table>
    `;
  }

  if (levels.includes(3)) {
    const openLeads = leadsBase.filter(l => !l.arquivado && !['Fechado', 'Cancelado'].includes(l.status));
    const lateList = openLeads.filter(l => l.proximo_contato && l.proximo_contato < hoje).sort((a, b) => a.proximo_contato.localeCompare(b.proximo_contato));
    const hojeList = openLeads.filter(l => l.proximo_contato === hoje);
    const staleList = openLeads.filter(l => calcDaysWithoutContact(l.ultimo_contato) > 7).sort((a, b) => calcDaysWithoutContact(b.ultimo_contato) - calcDaysWithoutContact(a.ultimo_contato));

    const buildRows = (list, label) => list.map(l => `
      <tr><td><strong>${label}</strong></td><td>${l.empresa || '—'}</td><td>${l.nome_lead || '—'}</td><td>${l.telefone || '—'}</td><td>${l.cidade || '—'}</td><td>${l.proximo_contato ? fmtBR(l.proximo_contato) : '—'}</td><td style="text-align:center;">${calcDaysWithoutContact(l.ultimo_contato)}d</td></tr>
    `).join('');

    const allActionRows = buildRows(lateList, 'Atrasado') + buildRows(hojeList, 'Hoje') + buildRows(staleList.slice(0, 15), 'Parado >7d');

    html += `
      <div class="print-sheet-section-title">Nível 3 • Ação (Atrasados: ${lateList.length} • Hoje: ${hojeList.length} • Parados &gt;7d: ${staleList.length})</div>
      <table class="print-sheet-table">
        <thead><tr><th>Prioridade</th><th>Empresa</th><th>Contato</th><th>Telefone</th><th>Cidade</th><th>Próx. Contato</th><th style="text-align:center;">Sem Contato</th></tr></thead>
        <tbody>${allActionRows || '<tr><td colspan="7" style="text-align:center;">Nenhuma ação pendente.</td></tr>'}</tbody>
      </table>
    `;
  }

  if (levels.includes(4)) {
    const prospFiltered = getDashFilteredProspeccoes(mesSel);
    const cityMap = {};
    prospFiltered.forEach(p => {
      const k = (p.cidade || 'Não informada').trim();
      if (!cityMap[k]) cityMap[k] = { visitas: 0, conv: 0, pend: 0 };
      cityMap[k].visitas++;
      if (p.convertido_lead_id) cityMap[k].conv++;
      else cityMap[k].pend++;
    });
    const entries = Object.entries(cityMap).sort((a, b) => b[1].visitas - a[1].visitas);
    const totV = prospFiltered.length;
    const totC = prospFiltered.filter(p => Boolean(p.convertido_lead_id)).length;
    const totP = totV - totC;
    const totPct = totV ? ((totC / totV) * 100).toFixed(1) : '0.0';

    html += `
      <div class="print-sheet-section-title">Nível 4 • Prospecção em Campo por Cidade</div>
      <table class="print-sheet-table">
        <thead><tr><th>Cidade</th><th style="text-align:center;">Visitas</th><th style="text-align:center;">Em Prospecção</th><th style="text-align:center;">Convertidas (Leads)</th><th style="text-align:center;">Conversão (%)</th></tr></thead>
        <tbody>
          ${entries.length ? entries.map(([c, info]) => `
            <tr><td><strong>${c}</strong></td><td style="text-align:center;">${info.visitas}</td><td style="text-align:center;">${info.pend}</td><td style="text-align:center;">${info.conv}</td><td style="text-align:center;">${info.visitas ? ((info.conv / info.visitas) * 100).toFixed(1) : '0.0'}%</td></tr>
          `).join('') : '<tr><td colspan="5" style="text-align:center;">Nenhuma visita no período.</td></tr>'}
        </tbody>
        <tfoot><tr><td>TOTAL</td><td style="text-align:center;">${totV}</td><td style="text-align:center;">${totP}</td><td style="text-align:center;">${totC}</td><td style="text-align:center;">${totPct}%</td></tr></tfoot>
      </table>
    `;
  }

  sheet.innerHTML = html;
  closeDashboardPrintModal();
  setTimeout(() => window.print(), 120);
}
