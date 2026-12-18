/* ==========================================================================
   METAS COMERCIAIS — CENTRAL DE TELEMETRIA AVANÇADA (v2026.12.18)
   ========================================================================== */

let _metasRankTab = 'cidades';
let _lastMetasSnap = null;

function getMetaForMonth(mes) {
  const base = (typeof allMetas !== 'undefined' && allMetas[mes]) ? allMetas[mes] : {};
  return {
    mes_referencia: mes,
    meta_faturamento: Number(base.meta_faturamento ?? 30000),
    meta_vendas: Number(base.meta_vendas ?? 10),
    meta_leads: Number(base.meta_leads ?? 30),
    meta_propostas: Number(base.meta_propostas ?? 15),
    meta_prospeccoes: Number(base.meta_prospeccoes ?? 40),
    meta_comissao: Number(base.meta_comissao ?? 4500),
    meta_visitas_contadores: Number(base.meta_visitas_contadores ?? 8),
    meta_indicacoes: Number(base.meta_indicacoes ?? 10),
    meta_software: Number(base.meta_software ?? 18000),
    meta_migracao: Number(base.meta_migracao ?? 4000),
    meta_equipamentos: Number(base.meta_equipamentos ?? 8000)
  };
}

function getSafeHolidayCheck(dateStr) {
  try {
    if (typeof isHoliday === 'function' && isHoliday(dateStr)) return true;
    if (typeof getHolidayName === 'function' && getHolidayName(dateStr)) return true;
    if (typeof FERIADOS_NACIONAIS !== 'undefined' && Array.isArray(FERIADOS_NACIONAIS)) {
      const mmdd = dateStr.slice(5, 10);
      if (FERIADOS_NACIONAIS.some(f => (f.data || f || '').includes(mmdd))) return true;
    }
  } catch (e) {}
  const mmdd = dateStr.slice(5, 10);
  const fixed = new Set([
    '01-01','04-21','05-01','05-31','09-07','10-12','10-31','11-02','11-15','11-20','12-25'
  ]);
  return fixed.has(mmdd);
}

function calcBusinessDaysInfo(mes) {
  const [y, mo] = mes.split('-').map(Number);
  const totalDays = new Date(y, mo, 0).getDate();
  const today = new Date();
  const isCurrentMonth = today.getFullYear() === y && (today.getMonth() + 1) === mo;
  const isPastMonth = (y < today.getFullYear()) || (y === today.getFullYear() && mo < (today.getMonth() + 1));

  let totalBusDays = 0;
  let elapsedBusDays = 0;
  let remainingBusDays = 0;
  const todayDay = today.getDate();

  for (let d = 1; d <= totalDays; d++) {
    const dt = new Date(y, mo - 1, d);
    const dow = dt.getDay();
    const dStr = `${y}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    const isWeekend = (dow === 0 || dow === 6);
    const isHol = getSafeHolidayCheck(dStr);
    if (!isWeekend && !isHol) {
      totalBusDays++;
      if (isPastMonth) elapsedBusDays++;
      else if (isCurrentMonth) {
        if (d <= todayDay) elapsedBusDays++;
        else remainingBusDays++;
      }
    }
  }

  const weeksInMonth = Math.max(1, totalBusDays / 5);
  const currentWeekRange = getCurrentWeekRangeStr(today);

  return {
    y, mo, totalDays,
    isCurrentMonth, isPastMonth,
    totalBusDays: Math.max(1, totalBusDays),
    elapsedBusDays: isCurrentMonth ? Math.max(1, elapsedBusDays) : (isPastMonth ? Math.max(1, totalBusDays) : 0),
    remainingBusDays: isCurrentMonth ? remainingBusDays : (isPastMonth ? 0 : Math.max(1, totalBusDays)),
    weeksInMonth,
    expectedPct: isCurrentMonth ? Math.min(100, (Math.max(1, elapsedBusDays) / Math.max(1, totalBusDays)) * 100) : (isPastMonth ? 100 : 0),
    currentWeekRange
  };
}

function getCurrentWeekRangeStr(refDate) {
  const d = new Date(refDate);
  const dow = d.getDay();
  const diffToMon = (dow === 0 ? -6 : 1 - dow);
  const mon = new Date(d);
  mon.setDate(d.getDate() + diffToMon);
  const sun = new Date(mon);
  sun.setDate(mon.getDate() + 6);
  const fmt = dt => `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
  return { start: fmt(mon), end: fmt(sun) };
}

function getMesesAnteriores(mes, qtd = 6) {
  const [y, mo] = mes.split('-').map(Number);
  const arr = [];
  for (let i = qtd - 1; i >= 0; i--) {
    const dt = new Date(y, mo - 1 - i, 1);
    arr.push(`${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}`);
  }
  return arr;
}

function openMetaConfigModal() {
  const mes = document.getElementById('metaMonthSelect')?.value || todayStr().slice(0, 7);
  const m = getMetaForMonth(mes);
  const setVal = (id, v) => { const el = document.getElementById(id); if (el) el.value = v; };
  setVal('m_mes', mes);
  setVal('m_fat', m.meta_faturamento);
  setVal('m_vendas', m.meta_vendas);
  setVal('m_leads', m.meta_leads);
  setVal('m_propostas', m.meta_propostas);
  setVal('m_prospeccoes', m.meta_prospeccoes);
  setVal('m_comissao', m.meta_comissao);
  setVal('m_visitas_contadores', m.meta_visitas_contadores);
  setVal('m_indicacoes', m.meta_indicacoes);
  setVal('m_software', m.meta_software);
  setVal('m_migracao', m.meta_migracao);
  setVal('m_equipamentos', m.meta_equipamentos);
  document.getElementById('metaModal')?.classList.add('open');
}

function closeMetaModal() {
  document.getElementById('metaModal')?.classList.remove('open');
}

async function saveMetaConfig(e) {
  e.preventDefault();
  const num = id => Number(document.getElementById(id)?.value) || 0;
  const payload = {
    user_id: currentUser.id,
    mes_referencia: document.getElementById('m_mes').value,
    meta_faturamento: num('m_fat'),
    meta_vendas: num('m_vendas'),
    meta_leads: num('m_leads'),
    meta_propostas: num('m_propostas'),
    meta_prospeccoes: num('m_prospeccoes'),
    meta_comissao: num('m_comissao'),
    meta_visitas_contadores: num('m_visitas_contadores'),
    meta_indicacoes: num('m_indicacoes'),
    meta_software: num('m_software'),
    meta_migracao: num('m_migracao'),
    meta_equipamentos: num('m_equipamentos')
  };

  const { error } = await sbClient.from('metas_comerciais').upsert(payload, { onConflict: 'user_id,mes_referencia' });
  if (error) {
    const legacyPayload = {
      user_id: payload.user_id,
      mes_referencia: payload.mes_referencia,
      meta_faturamento: payload.meta_faturamento,
      meta_vendas: payload.meta_vendas,
      meta_leads: payload.meta_leads,
      meta_propostas: payload.meta_propostas
    };
    await sbClient.from('metas_comerciais').upsert(legacyPayload, { onConflict: 'user_id,mes_referencia' });
    allMetas[payload.mes_referencia] = payload;
    localStorage.setItem('bema_metas_local', JSON.stringify(allMetas));
    notify('Metas salvas localmente (rode o SQL supabase_metas_upgrade.sql no Supabase para nuvem).', 'warning');
  } else {
    allMetas[payload.mes_referencia] = payload;
    notify('Todas as metas comerciais foram salvas na nuvem!', 'success');
  }
  closeMetaModal();
  if (typeof loadData === 'function') await loadData();
  else renderMetas();
}

function setMetasRankTab(tab, btn) {
  _metasRankTab = tab;
  document.querySelectorAll('.metas-rank-tab-btn').forEach(b => {
    b.classList.remove('btn-primary');
    b.classList.add('btn-outline');
  });
  if (btn) {
    btn.classList.remove('btn-outline');
    btn.classList.add('btn-primary');
  }
  renderMetasRankingOnly();
}

function _computeMetasSnapshot(mes) {
  const m = getMetaForMonth(mes);
  const bInfo = calcBusinessDaysInfo(mes);
  const leadsArr = Array.isArray(allLeads) ? allLeads : [];
  const prospArr = (typeof allProspeccoes !== 'undefined' && Array.isArray(allProspeccoes)) ? allProspeccoes : [];
  const cntVisArr = (typeof allContadoresVisitas !== 'undefined' && Array.isArray(allContadoresVisitas)) ? allContadoresVisitas : [];
  const contadoresArr = (typeof allContadores !== 'undefined' && Array.isArray(allContadores)) ? allContadores : [];

  const todayS = todayStr();
  const wk = bInfo.currentWeekRange;

  const vendas = leadsArr.filter(l =>
    ['Fechado', 'Pós-Venda'].includes(l.status) &&
    ((l.data_fechamento || l.data_cadastro || '').startsWith(mes))
  );
  const fatReal = vendas.reduce((s, l) => s + (Number(l.valor_fechamento) || 0), 0);
  const comissaoReal = vendas.reduce((s, l) => s + (Number(l.comissao_valor) || 0), 0);

  const leadsMes = leadsArr.filter(l => (l.data_cadastro || '').startsWith(mes));
  const leadsReal = leadsMes.length;

  const propReal = leadsArr.filter(l => {
    if (!['Proposta', 'Fechado', 'Pós-Venda'].includes(l.status)) return false;
    return (l.data_cadastro || '').startsWith(mes) ||
           (l.data_fechamento || '').startsWith(mes) ||
           (l.ultimo_contato || '').startsWith(mes);
  }).length;

  const prospMes = prospArr.filter(p => (p.data_visita || p.created_at || '').startsWith(mes));
  const prospReal = prospMes.length;
  const prospHoje = prospArr.filter(p => (p.data_visita || '').slice(0, 10) === todayS).length;
  const prospSemana = prospArr.filter(p => {
    const dt = (p.data_visita || '').slice(0, 10);
    return dt >= wk.start && dt <= wk.end;
  }).length;

  const visCntMes = cntVisArr.filter(v => (v.data_visita || v.created_at || '').startsWith(mes)).length;
  const indLeadsMes = leadsMes.filter(l => !!l.contador_id || l.origem === 'Contador').length;
  const indProspMes = prospMes.filter(p => !!p.contador_id).length;
  const indicacoesReal = indLeadsMes + indProspMes;

  const fatHoje = vendas.filter(l => (l.data_fechamento || '').slice(0, 10) === todayS)
    .reduce((s, l) => s + (Number(l.valor_fechamento) || 0), 0);
  const fatSemana = vendas.filter(l => {
    const dt = (l.data_fechamento || '').slice(0, 10);
    return dt >= wk.start && dt <= wk.end;
  }).reduce((s, l) => s + (Number(l.valor_fechamento) || 0), 0);
  const leadsHoje = leadsArr.filter(l => (l.data_cadastro || '').slice(0, 10) === todayS).length;
  const leadsSemana = leadsArr.filter(l => {
    const dt = (l.data_cadastro || '').slice(0, 10);
    return dt >= wk.start && dt <= wk.end;
  }).length;

  const metaFatDia = m.meta_faturamento / bInfo.totalBusDays;
  const metaFatSem = m.meta_faturamento / bInfo.weeksInMonth;
  const metaProspDia = Math.max(1, Math.ceil(m.meta_prospeccoes / bInfo.totalBusDays));
  const metaProspSem = Math.max(1, Math.ceil(m.meta_prospeccoes / bInfo.weeksInMonth));
  const metaLeadsDia = Math.max(1, Math.ceil(m.meta_leads / bInfo.totalBusDays));
  const metaLeadsSem = Math.max(1, Math.ceil(m.meta_leads / bInfo.weeksInMonth));

  const ticketReal = vendas.length > 0 ? (fatReal / vendas.length) : 0;
  const ticketNec = m.meta_vendas > 0 ? (m.meta_faturamento / m.meta_vendas) : 0;

  const pipelineLeads = leadsArr.filter(l => ['Novo', 'Negociando', 'Proposta'].includes(l.status) && !l.arquivado);
  const pipelineBruto = pipelineLeads.reduce((s, l) => s + (Number(l.valor_com_perm) || Number(l.valor_sem_perm) || 0), 0);
  const pipelinePonderado = pipelineLeads.reduce((s, l) => {
    const v = Number(l.valor_com_perm) || Number(l.valor_sem_perm) || 0;
    const p = (Number(l.probabilidade) || 30) / 100;
    return s + (v * p);
  }, 0);

  const prodStats = { Software: 0, 'Migração BD': 0, Equipamentos: 0 };
  vendas.forEach(l => {
    const p = l.produto_vendido || l.produto || 'Software';
    if (prodStats[p] !== undefined) prodStats[p] += (Number(l.valor_fechamento) || 0);
    else prodStats.Software += (Number(l.valor_fechamento) || 0);
  });

  const cityMap = {};
  const normCity = c => (c || 'NÃO INFORMADA').toString().trim().toUpperCase();
  leadsMes.forEach(l => {
    const c = normCity(l.cidade);
    if (!cityMap[c]) cityMap[c] = { cidade: c, prosp: 0, leads: 0, vendas: 0, fat: 0 };
    cityMap[c].leads++;
  });
  vendas.forEach(l => {
    const c = normCity(l.cidade);
    if (!cityMap[c]) cityMap[c] = { cidade: c, prosp: 0, leads: 0, vendas: 0, fat: 0 };
    cityMap[c].vendas++;
    cityMap[c].fat += (Number(l.valor_fechamento) || 0);
  });
  prospMes.forEach(p => {
    const c = normCity(p.cidade);
    if (!cityMap[c]) cityMap[c] = { cidade: c, prosp: 0, leads: 0, vendas: 0, fat: 0 };
    cityMap[c].prosp++;
  });
  const cityList = Object.values(cityMap).sort((a, b) => b.fat - a.fat || b.vendas - a.vendas || b.prosp - a.prosp);

  const origMap = {};
  leadsMes.forEach(l => {
    const o = (l.origem || 'Não Informada').trim();
    if (!origMap[o]) origMap[o] = { origem: o, leads: 0, vendas: 0, fat: 0 };
    origMap[o].leads++;
  });
  vendas.forEach(l => {
    const o = (l.origem || 'Não Informada').trim();
    if (!origMap[o]) origMap[o] = { origem: o, leads: 0, vendas: 0, fat: 0 };
    origMap[o].vendas++;
    origMap[o].fat += (Number(l.valor_fechamento) || 0);
  });
  const origList = Object.values(origMap).sort((a, b) => b.fat - a.fat || b.vendas - a.vendas || b.leads - a.leads);

  const cntMap = {};
  contadoresArr.forEach(c => {
    cntMap[c.id] = { id: c.id, nome: c.escritorio || c.contador_nome || 'Contador', cidade: c.cidade || '', indicacoes: 0, vendas: 0, fat: 0 };
  });
  leadsMes.forEach(l => {
    if (l.contador_id && cntMap[l.contador_id]) cntMap[l.contador_id].indicacoes++;
  });
  prospMes.forEach(p => {
    if (p.contador_id && cntMap[p.contador_id]) cntMap[p.contador_id].indicacoes++;
  });
  vendas.forEach(l => {
    if (l.contador_id && cntMap[l.contador_id]) {
      cntMap[l.contador_id].vendas++;
      cntMap[l.contador_id].fat += (Number(l.valor_fechamento) || 0);
    }
  });
  const cntRank = Object.values(cntMap).filter(c => c.indicacoes > 0 || c.vendas > 0).sort((a, b) => b.fat - a.fat || b.vendas - a.vendas || b.indicacoes - a.indicacoes);

  const divEl = Math.max(1, bInfo.elapsedBusDays);
  const projFactor = bInfo.isCurrentMonth ? (bInfo.totalBusDays / divEl) : 1;
  const isEarlySample = bInfo.isCurrentMonth && bInfo.elapsedBusDays <= 2;

  return {
    mes, m, bInfo, isEarlySample,
    vendas, fatReal, comissaoReal, leadsReal, propReal, prospReal,
    prospHoje, prospSemana, visCntMes, indicacoesReal,
    fatHoje, fatSemana, leadsHoje, leadsSemana,
    metaFatDia, metaFatSem, metaProspDia, metaProspSem, metaLeadsDia, metaLeadsSem,
    ticketReal, ticketNec, pipelineBruto, pipelinePonderado,
    prodStats, cityList, origList, cntRank,
    projFat: fatReal * projFactor,
    projVendas: Math.round(vendas.length * projFactor),
    projLeads: Math.round(leadsReal * projFactor),
    projProps: Math.round(propReal * projFactor),
    projProsp: Math.round(prospReal * projFactor),
    projComissao: comissaoReal * projFactor
  };
}

function renderMetas() {
  const mes = document.getElementById('metaMonthSelect')?.value || todayStr().slice(0, 7);
  const snap = _computeMetasSnapshot(mes);
  _lastMetasSnap = snap;
  const { m, bInfo, isEarlySample } = snap;

  const items = [
    { title: 'Faturamento Mensal', icon: '💵', real: snap.fatReal, alvo: Math.max(1, m.meta_faturamento), proj: snap.projFat, isMoney: true, color: '#10B981' },
    { title: 'Vendas Fechadas', icon: '🏆', real: snap.vendas.length, alvo: Math.max(1, m.meta_vendas), proj: snap.projVendas, isMoney: false, color: '#00B4F0' },
    { title: 'Prospecções em Campo', icon: '🚶', real: snap.prospReal, alvo: Math.max(1, m.meta_prospeccoes), proj: snap.projProsp, isMoney: false, color: '#06B6D4' },
    { title: 'Novos Leads Captados', icon: '👥', real: snap.leadsReal, alvo: Math.max(1, m.meta_leads), proj: snap.projLeads, isMoney: false, color: '#8B5CF6' },
    { title: 'Propostas Geradas', icon: '📄', real: snap.propReal, alvo: Math.max(1, m.meta_propostas), proj: snap.projProps, isMoney: false, color: '#F59E0B' },
    { title: 'Comissão Estimada', icon: '💰', real: snap.comissaoReal, alvo: Math.max(1, m.meta_comissao), proj: snap.projComissao, isMoney: true, color: '#EC4899' }
  ];

  const pctGlobal = items.reduce((s, it) => s + Math.min(100, (it.real / it.alvo) * 100), 0) / items.length;
  const fatFalta = Math.max(0, m.meta_faturamento - snap.fatReal);
  const ritmoDiarioNec = bInfo.remainingBusDays > 0 ? (fatFalta / bInfo.remainingBusDays) : fatFalta;
  const pacingDiff = pctGlobal - bInfo.expectedPct;

  const heroEl = document.getElementById('metasHeroBanner');
  if (heroEl) {
    heroEl.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:16px;">
        <div>
          <div class="auth-brand-pill" style="margin-bottom:8px;">⚡ Radar de Metas • ${mes} • ${bInfo.totalBusDays} dias úteis</div>
          <h3 style="font-size:21px;font-weight:900;color:var(--text-primary);">
            Score Geral de Atingimento: <span style="color:var(--bema-cyan-bright);">${pctGlobal.toFixed(1)}%</span>
          </h3>
          <p style="font-size:12.5px;color:var(--text-secondary);margin-top:4px;line-height:1.5;">
            Dia útil <strong>${bInfo.elapsedBusDays}</strong> de <strong>${bInfo.totalBusDays}</strong> •
            ${bInfo.remainingBusDays > 0 ? `Restam <strong>${bInfo.remainingBusDays} dia(s) úteis</strong>` : 'Período encerrado'} •
            Ritmo diário nec.: <strong style="color:var(--warning);">${fmtMoney(ritmoDiarioNec)}/dia útil</strong>
            ${isEarlySample ? ' • <span style="color:#F59E0B;">(Amostra inicial)</span>' : ''}
          </p>
        </div>
        <div style="min-width:280px;flex:1;max-width:420px;">
          <div style="display:flex;justify-content:space-between;font-size:12px;font-weight:700;margin-bottom:6px;">
            <span>Progresso vs. Esperado (${bInfo.expectedPct.toFixed(0)}%)</span>
            <span style="color:${pacingDiff >= 0 ? 'var(--success)' : 'var(--warning)'};">
              ${pacingDiff >= 0 ? `+${pacingDiff.toFixed(1)}% adiantado` : `${pacingDiff.toFixed(1)}% abaixo do ritmo`}
            </span>
          </div>
          <div class="progress-track" style="height:16px;position:relative;overflow:visible;">
            <div class="progress-fill ${pctGlobal >= 100 ? 'ok' : ''}" style="width:${Math.min(100, pctGlobal)}%;"></div>
            ${bInfo.isCurrentMonth ? `<div title="Ritmo ideal hoje: ${bInfo.expectedPct.toFixed(1)}%" style="position:absolute;top:-4px;bottom:-4px;left:${bInfo.expectedPct.toFixed(1)}%;width:3px;background:#F59E0B;border-radius:2px;box-shadow:0 0 6px rgba(245,158,11,0.9);"></div>` : ''}
          </div>
          <small style="display:block;font-size:10.5px;color:var(--text-secondary);margin-top:5px;">Marcador amarelo = ritmo ideal em dias úteis.</small>
        </div>
      </div>
    `;
  }

  const cobPct = fatFalta > 0 ? Math.min(200, (snap.pipelinePonderado / fatFalta) * 100) : 100;
  const kpiEl = document.getElementById('metasKpis');
  if (kpiEl) {
    kpiEl.innerHTML = `
      <div class="kpi-card green cyber-glow"><div class="kpi-head"><span class="kpi-title">Faturamento Realizado</span><span>💵</span></div><div class="kpi-val">${fmtMoney(snap.fatReal)}</div><div class="kpi-sub">Meta: ${fmtMoney(m.meta_faturamento)} • Proj.: ${fmtMoney(snap.projFat)}</div></div>
      <div class="kpi-card cyber-glow"><div class="kpi-head"><span class="kpi-title">Cobertura de Pipeline</span><span>🔮</span></div><div class="kpi-val">${fatFalta === 0 ? '100%+' : `${cobPct.toFixed(0)}%`}</div><div class="kpi-sub">Pond.: ${fmtMoney(snap.pipelinePonderado)} • Bruto: ${fmtMoney(snap.pipelineBruto)}</div></div>
      <div class="kpi-card amber cyber-glow"><div class="kpi-head"><span class="kpi-title">Ticket Médio</span><span>🧾</span></div><div class="kpi-val">${fmtMoney(snap.ticketReal)}</div><div class="kpi-sub">Necessário p/ meta: ${fmtMoney(snap.ticketNec)}</div></div>
      <div class="kpi-card purple cyber-glow"><div class="kpi-head"><span class="kpi-title">Contadores (Mês)</span><span>🧮</span></div><div class="kpi-val">${snap.visCntMes} vis. / ${snap.indicacoesReal} ind.</div><div class="kpi-sub">Metas: ${m.meta_visitas_contadores} vis. • ${m.meta_indicacoes} ind.</div></div>
    `;
  }

  const ritmoEl = document.getElementById('metasRitmoGrid');
  if (ritmoEl) {
    const prospFaltaHoje = Math.max(0, snap.metaProspDia - snap.prospHoje);
    const bar = (real, alvo, color) => {
      const p = Math.min(100, alvo > 0 ? (real / alvo) * 100 : 0);
      return `<div class="progress-track" style="height:8px;margin-top:6px;"><div class="progress-fill" style="width:${p}%;background:${color};"></div></div>`;
    };
    ritmoEl.innerHTML = `
      <div class="meta-cyber-card">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">
          <strong style="font-size:14px;">☀️ Meta Diária (Hoje)</strong>
          <span class="badge st-Novo">Dia útil</span>
        </div>
        <div style="font-size:12.5px;display:flex;flex-direction:column;gap:8px;">
          <div><div style="display:flex;justify-content:space-between;"><span>🚶 Prospecções</span><strong>${snap.prospHoje} / ${snap.metaProspDia}</strong></div>${bar(snap.prospHoje, snap.metaProspDia, '#06B6D4')}</div>
          <div><div style="display:flex;justify-content:space-between;"><span>👥 Leads</span><strong>${snap.leadsHoje} / ${snap.metaLeadsDia}</strong></div>${bar(snap.leadsHoje, snap.metaLeadsDia, '#8B5CF6')}</div>
          <div><div style="display:flex;justify-content:space-between;"><span>💵 Faturamento</span><strong>${fmtMoney(snap.fatHoje)} / ${fmtMoney(snap.metaFatDia)}</strong></div>${bar(snap.fatHoje, snap.metaFatDia, '#10B981')}</div>
        </div>
        <div style="margin-top:12px;display:flex;justify-content:space-between;align-items:center;gap:6px;">
          <small style="color:var(--text-secondary);">${prospFaltaHoje > 0 ? `Faltam ${prospFaltaHoje} prosp. hoje` : 'Meta de prosp. do dia batida!'}</small>
          <button type="button" class="btn btn-primary btn-sm" onclick="openProspeccaoModal()">+ Prospecção</button>
        </div>
      </div>

      <div class="meta-cyber-card">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">
          <strong style="font-size:14px;">📅 Meta Semanal</strong>
          <span class="badge st-Proposta">Seg–Dom</span>
        </div>
        <div style="font-size:12.5px;display:flex;flex-direction:column;gap:8px;">
          <div><div style="display:flex;justify-content:space-between;"><span>🚶 Prospecções</span><strong>${snap.prospSemana} / ${snap.metaProspSem}</strong></div>${bar(snap.prospSemana, snap.metaProspSem, '#06B6D4')}</div>
          <div><div style="display:flex;justify-content:space-between;"><span>👥 Leads</span><strong>${snap.leadsSemana} / ${snap.metaLeadsSem}</strong></div>${bar(snap.leadsSemana, snap.metaLeadsSem, '#8B5CF6')}</div>
          <div><div style="display:flex;justify-content:space-between;"><span>💵 Faturamento</span><strong>${fmtMoney(snap.fatSemana)} / ${fmtMoney(snap.metaFatSem)}</strong></div>${bar(snap.fatSemana, snap.metaFatSem, '#10B981')}</div>
        </div>
        <div style="margin-top:12px;"><small style="color:var(--text-secondary);">Base: ${bInfo.weeksInMonth.toFixed(1)} semanas úteis no mês</small></div>
      </div>

      <div class="meta-cyber-card">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">
          <strong style="font-size:14px;">📦 Metas por Produto (Mês)</strong>
          <span class="badge st-Fechado">Mix</span>
        </div>
        <div style="font-size:12.5px;display:flex;flex-direction:column;gap:8px;">
          <div><div style="display:flex;justify-content:space-between;"><span>💻 Software</span><strong>${fmtMoney(snap.prodStats.Software)} / ${fmtMoney(m.meta_software)}</strong></div>${bar(snap.prodStats.Software, m.meta_software, '#00B4F0')}</div>
          <div><div style="display:flex;justify-content:space-between;"><span>🔄 Migração BD</span><strong>${fmtMoney(snap.prodStats['Migração BD'])} / ${fmtMoney(m.meta_migracao)}</strong></div>${bar(snap.prodStats['Migração BD'], m.meta_migracao, '#F59E0B')}</div>
          <div><div style="display:flex;justify-content:space-between;"><span>🖥️ Equipamentos</span><strong>${fmtMoney(snap.prodStats.Equipamentos)} / ${fmtMoney(m.meta_equipamentos)}</strong></div>${bar(snap.prodStats.Equipamentos, m.meta_equipamentos, '#10B981')}</div>
        </div>
        <div style="margin-top:12px;"><small style="color:var(--text-secondary);">Acompanhamento individual do mix</small></div>
      </div>
    `;
  }

  const radius = 38;
  const circumference = 2 * Math.PI * radius;
  const cardsEl = document.getElementById('metasCardsGrid');
  if (cardsEl) {
    cardsEl.innerHTML = items.map(it => {
      const pctReal = (it.real / it.alvo) * 100;
      const pctClamped = Math.min(100, pctReal);
      const dashOffset = circumference - (pctClamped / 100) * circumference;
      const falta = Math.max(0, it.alvo - it.real);
      const bateMeta = it.proj >= it.alvo;
      return `
        <div class="meta-cyber-card">
          <div style="display:flex;justify-content:space-between;align-items:center;">
            <strong style="font-size:15px;">${it.icon} ${it.title}</strong>
            <span class="badge ${bateMeta ? 'st-Fechado' : 'st-Negociando'}">${bateMeta ? 'No Ritmo ✓' : 'Acelerar ⚡'}</span>
          </div>
          <div class="meta-gauge-wrap">
            <div class="meta-gauge-center">
              <svg class="meta-gauge-svg" viewBox="0 0 92 92">
                <circle class="meta-gauge-bg" cx="46" cy="46" r="${radius}"></circle>
                <circle class="meta-gauge-fg" cx="46" cy="46" r="${radius}" stroke="${it.color}"
                  stroke-dasharray="${circumference}" stroke-dashoffset="${dashOffset}"></circle>
              </svg>
              <span class="meta-gauge-pct">${pctReal.toFixed(0)}%</span>
            </div>
            <div>
              <small style="font-size:11px;color:var(--text-secondary);text-transform:uppercase;font-weight:700;">Realizado</small>
              <div style="font-size:20px;font-weight:900;color:var(--text-primary);margin:2px 0;">${it.isMoney ? fmtMoney(it.real) : it.real}</div>
              <small style="font-size:12px;color:var(--text-secondary);">Meta: <strong>${it.isMoney ? fmtMoney(it.alvo) : it.alvo}</strong></small>
            </div>
          </div>
          <div class="meta-stats-pills">
            <div class="meta-stat-item">
              <small>Projeção Mês</small>
              <strong style="color:${bateMeta ? 'var(--success)' : 'var(--warning)'};">${it.isMoney ? fmtMoney(it.proj) : it.proj}</strong>
            </div>
            <div class="meta-stat-item">
              <small>Falta p/ Meta</small>
              <strong>${it.isMoney ? fmtMoney(falta) : falta}</strong>
            </div>
          </div>
        </div>
      `;
    }).join('');
  }

  const normPct = (val, alvo) => alvo > 0 ? Number(((val / alvo) * 100).toFixed(1)) : 0;
  renderChart('chartMetasRadar', 'bar',
    items.map(i => i.title.replace(' Mensal', '').replace(' em Campo', '').replace(' Captados', '').replace(' Geradas', '').replace(' Estimada', '')),
    [
      { label: 'Meta Alvo (100%)', data: items.map(() => 100), backgroundColor: 'rgba(148, 163, 184, 0.25)', borderColor: '#94A3B8', borderWidth: 1, borderRadius: 6 },
      { label: 'Realizado Atual (%)', data: items.map(i => normPct(i.real, i.alvo)), backgroundColor: '#00B4F0', borderRadius: 6 },
      { label: 'Projeção Fim do Mês (%)', data: items.map(i => normPct(i.proj, i.alvo)), backgroundColor: '#10B981', borderRadius: 6 }
    ],
    null, false, false
  );

  const histMeses = getMesesAnteriores(mes, 6);
  const histMetaFat = [];
  const histRealFat = [];
  histMeses.forEach(hm => {
    const hs = _computeMetasSnapshot(hm);
    histMetaFat.push(hs.m.meta_faturamento);
    histRealFat.push(hs.fatReal);
  });
  renderChart('chartMetasHistorico', 'bar',
    histMeses.map(hm => hm.slice(5) + '/' + hm.slice(0, 4)),
    [
      { label: 'Meta Faturamento (R$)', data: histMetaFat, backgroundColor: 'rgba(148, 163, 184, 0.35)', borderColor: '#94A3B8', borderWidth: 1, borderRadius: 6 },
      { label: 'Realizado (R$)', data: histRealFat, backgroundColor: '#10B981', borderRadius: 6 }
    ],
    null, true, false
  );

  const topCities = snap.cityList.slice(0, 8);
  renderChart('chartMetasCidades', 'bar',
    topCities.length ? topCities.map(c => c.cidade) : ['Sem dados'],
    [
      { label: 'Prospecções', data: topCities.length ? topCities.map(c => c.prosp) : [0], backgroundColor: '#06B6D4', borderRadius: 5 },
      { label: 'Leads', data: topCities.length ? topCities.map(c => c.leads) : [0], backgroundColor: '#8B5CF6', borderRadius: 5 },
      { label: 'Vendas', data: topCities.length ? topCities.map(c => c.vendas) : [0], backgroundColor: '#10B981', borderRadius: 5 }
    ],
    null, false, false
  );

  const topOrig = snap.origList.slice(0, 8);
  renderChart('chartMetasOrigens', 'bar',
    topOrig.length ? topOrig.map(o => o.origem) : ['Sem dados'],
    [
      { label: 'Leads', data: topOrig.length ? topOrig.map(o => o.leads) : [0], backgroundColor: '#00B4F0', borderRadius: 5 },
      { label: 'Vendas', data: topOrig.length ? topOrig.map(o => o.vendas) : [0], backgroundColor: '#F59E0B', borderRadius: 5 }
    ],
    null, false, false
  );

  renderMetasRankingOnly();
}

function renderMetasRankingOnly() {
  const el = document.getElementById('metasRankingTableWrap');
  if (!el || !_lastMetasSnap) return;
  const snap = _lastMetasSnap;

  if (_metasRankTab === 'cidades') {
    const rows = snap.cityList.map((c, i) => {
      const conv = c.leads > 0 ? ((c.vendas / c.leads) * 100).toFixed(1) : '0.0';
      return `<tr><td><strong>${i + 1}º</strong></td><td>${c.cidade}</td><td>${c.prosp}</td><td>${c.leads}</td><td>${c.vendas}</td><td>${conv}%</td><td><strong>${fmtMoney(c.fat)}</strong></td></tr>`;
    }).join('') || `<tr><td colspan="7" style="text-align:center;color:var(--text-secondary);">Sem movimentação de cidades neste mês.</td></tr>`;
    el.innerHTML = `<table><thead><tr><th>Pos.</th><th>Cidade</th><th>Prospecções</th><th>Leads</th><th>Vendas</th><th>Conversão</th><th>Faturamento</th></tr></thead><tbody>${rows}</tbody></table>`;
  } else if (_metasRankTab === 'origens') {
    const rows = snap.origList.map((o, i) => {
      const conv = o.leads > 0 ? ((o.vendas / o.leads) * 100).toFixed(1) : '0.0';
      return `<tr><td><strong>${i + 1}º</strong></td><td>${o.origem}</td><td>${o.leads}</td><td>${o.vendas}</td><td>${conv}%</td><td><strong>${fmtMoney(o.fat)}</strong></td></tr>`;
    }).join('') || `<tr><td colspan="6" style="text-align:center;color:var(--text-secondary);">Sem origens registradas neste mês.</td></tr>`;
    el.innerHTML = `<table><thead><tr><th>Pos.</th><th>Origem do Lead</th><th>Leads</th><th>Vendas</th><th>Conversão</th><th>Faturamento</th></tr></thead><tbody>${rows}</tbody></table>`;
  } else if (_metasRankTab === 'contadores') {
    const rows = snap.cntRank.map((c, i) => {
      return `<tr><td><strong>${i + 1}º</strong></td><td>${c.nome}</td><td>${c.cidade || '—'}</td><td>${c.indicacoes}</td><td>${c.vendas}</td><td><strong>${fmtMoney(c.fat)}</strong></td></tr>`;
    }).join('') || `<tr><td colspan="6" style="text-align:center;color:var(--text-secondary);">Sem indicações de contadores neste mês.</td></tr>`;
    el.innerHTML = `<table><thead><tr><th>Pos.</th><th>Escritório / Contador</th><th>Cidade</th><th>Indicações</th><th>Vendas</th><th>Faturamento</th></tr></thead><tbody>${rows}</tbody></table>`;
  } else {
    const meses = getMesesAnteriores(snap.mes, 6).map(hm => {
      const hs = _computeMetasSnapshot(hm);
      const pct = hs.m.meta_faturamento > 0 ? (hs.fatReal / hs.m.meta_faturamento) * 100 : 0;
      return { mes: hm, meta: hs.m.meta_faturamento, fat: hs.fatReal, vendas: hs.vendas.length, prosp: hs.prospReal, pct };
    }).sort((a, b) => b.fat - a.fat || b.pct - a.pct);
    const rows = meses.map((r, i) => `<tr><td><strong>${i + 1}º</strong></td><td>${r.mes}</td><td>${fmtMoney(r.meta)}</td><td><strong>${fmtMoney(r.fat)}</strong></td><td>${r.vendas}</td><td>${r.prosp}</td><td><span class="badge ${r.pct >= 100 ? 'st-Fechado' : 'st-Negociando'}">${r.pct.toFixed(1)}%</span></td></tr>`).join('');
    el.innerHTML = `<table><thead><tr><th>Pos.</th><th>Mês</th><th>Meta Fat.</th><th>Realizado</th><th>Vendas</th><th>Prospecções</th><th>Atingimento</th></tr></thead><tbody>${rows}</tbody></table>`;
  }
}

function exportMetasPDF() {
  const mes = document.getElementById('metaMonthSelect')?.value || todayStr().slice(0, 7);
  const snap = _computeMetasSnapshot(mes);
  const m = snap.m;
  const sheet = document.getElementById('printOnlySheet');
  if (!sheet) { window.print(); return; }

  const pctFat = m.meta_faturamento > 0 ? ((snap.fatReal / m.meta_faturamento) * 100).toFixed(1) : '0.0';
  const pctVendas = m.meta_vendas > 0 ? ((snap.vendas.length / m.meta_vendas) * 100).toFixed(1) : '0.0';
  const pctProsp = m.meta_prospeccoes > 0 ? ((snap.prospReal / m.meta_prospeccoes) * 100).toFixed(1) : '0.0';
  const pctLeads = m.meta_leads > 0 ? ((snap.leadsReal / m.meta_leads) * 100).toFixed(1) : '0.0';
  const pctCom = m.meta_comissao > 0 ? ((snap.comissaoReal / m.meta_comissao) * 100).toFixed(1) : '0.0';

  const cityRows = snap.cityList.slice(0, 10).map((c, i) => `
    <tr>
      <td>${i + 1}º</td><td>${c.cidade}</td><td style="text-align:center;">${c.prosp}</td>
      <td style="text-align:center;">${c.leads}</td><td style="text-align:center;">${c.vendas}</td>
      <td style="text-align:right;">${fmtMoney(c.fat)}</td>
    </tr>`).join('') || '<tr><td colspan="6" style="text-align:center;">Sem registros no período.</td></tr>';

  const origRows = snap.origList.slice(0, 10).map((o, i) => `
    <tr>
      <td>${i + 1}º</td><td>${o.origem}</td><td style="text-align:center;">${o.leads}</td>
      <td style="text-align:center;">${o.vendas}</td>
      <td style="text-align:right;">${fmtMoney(o.fat)}</td>
    </tr>`).join('') || '<tr><td colspan="5" style="text-align:center;">Sem registros no período.</td></tr>';

  sheet.innerHTML = `
    <div style="font-family:Inter,Arial,sans-serif;color:#0F172A;padding:12px;">
      <div style="display:flex;justify-content:space-between;align-items:center;border-bottom:3px solid #0284C7;padding-bottom:10px;margin-bottom:14px;">
        <div>
          <div style="font-size:11px;font-weight:800;color:#0284C7;text-transform:uppercase;letter-spacing:1px;">BemaSoft Automação Comercial</div>
          <h1 style="font-size:20px;font-weight:900;margin:2px 0;color:#0F172A;">Relatório Executivo de Metas Comerciais</h1>
          <div style="font-size:11.5px;color:#475569;">Consultor: Pedro Ivo G. Lermen • Competência: <strong>${mes}</strong> • Dias úteis: ${snap.bInfo.elapsedBusDays}/${snap.bInfo.totalBusDays}</div>
        </div>
        <div style="text-align:right;font-size:11px;color:#475569;">
          <div>Emissão: ${new Date().toLocaleDateString('pt-BR')}</div>
          <div>CRM Pedro Ivo</div>
        </div>
      </div>

      <table style="width:100%;border-collapse:collapse;font-size:11.5px;margin-bottom:14px;">
        <thead>
          <tr style="background:#0F172A;color:#FFFFFF;">
            <th style="padding:7px;text-align:left;">Indicador</th>
            <th style="padding:7px;text-align:right;">Meta Mensal</th>
            <th style="padding:7px;text-align:right;">Realizado</th>
            <th style="padding:7px;text-align:right;">Projeção</th>
            <th style="padding:7px;text-align:center;">% Atingido</th>
          </tr>
        </thead>
        <tbody>
          <tr><td style="padding:6px;border-bottom:1px solid #CBD5E1;">Faturamento</td><td style="padding:6px;border-bottom:1px solid #CBD5E1;text-align:right;">${fmtMoney(m.meta_faturamento)}</td><td style="padding:6px;border-bottom:1px solid #CBD5E1;text-align:right;"><strong>${fmtMoney(snap.fatReal)}</strong></td><td style="padding:6px;border-bottom:1px solid #CBD5E1;text-align:right;">${fmtMoney(snap.projFat)}</td><td style="padding:6px;border-bottom:1px solid #CBD5E1;text-align:center;">${pctFat}%</td></tr>
          <tr><td style="padding:6px;border-bottom:1px solid #CBD5E1;">Vendas Fechadas</td><td style="padding:6px;border-bottom:1px solid #CBD5E1;text-align:right;">${m.meta_vendas}</td><td style="padding:6px;border-bottom:1px solid #CBD5E1;text-align:right;"><strong>${snap.vendas.length}</strong></td><td style="padding:6px;border-bottom:1px solid #CBD5E1;text-align:right;">${snap.projVendas}</td><td style="padding:6px;border-bottom:1px solid #CBD5E1;text-align:center;">${pctVendas}%</td></tr>
          <tr><td style="padding:6px;border-bottom:1px solid #CBD5E1;">Prospecções em Campo</td><td style="padding:6px;border-bottom:1px solid #CBD5E1;text-align:right;">${m.meta_prospeccoes}</td><td style="padding:6px;border-bottom:1px solid #CBD5E1;text-align:right;"><strong>${snap.prospReal}</strong></td><td style="padding:6px;border-bottom:1px solid #CBD5E1;text-align:right;">${snap.projProsp}</td><td style="padding:6px;border-bottom:1px solid #CBD5E1;text-align:center;">${pctProsp}%</td></tr>
          <tr><td style="padding:6px;border-bottom:1px solid #CBD5E1;">Novos Leads</td><td style="padding:6px;border-bottom:1px solid #CBD5E1;text-align:right;">${m.meta_leads}</td><td style="padding:6px;border-bottom:1px solid #CBD5E1;text-align:right;"><strong>${snap.leadsReal}</strong></td><td style="padding:6px;border-bottom:1px solid #CBD5E1;text-align:right;">${snap.projLeads}</td><td style="padding:6px;border-bottom:1px solid #CBD5E1;text-align:center;">${pctLeads}%</td></tr>
          <tr><td style="padding:6px;border-bottom:1px solid #CBD5E1;">Comissão Estimada</td><td style="padding:6px;border-bottom:1px solid #CBD5E1;text-align:right;">${fmtMoney(m.meta_comissao)}</td><td style="padding:6px;border-bottom:1px solid #CBD5E1;text-align:right;"><strong>${fmtMoney(snap.comissaoReal)}</strong></td><td style="padding:6px;border-bottom:1px solid #CBD5E1;text-align:right;">${fmtMoney(snap.projComissao)}</td><td style="padding:6px;border-bottom:1px solid #CBD5E1;text-align:center;">${pctCom}%</td></tr>
        </tbody>
      </table>

      <div style="display:flex;gap:12px;margin-bottom:14px;font-size:11px;">
        <div style="flex:1;border:1px solid #CBD5E1;border-radius:6px;padding:8px;">
          <strong>Mix por Produto</strong><br>
          Software: ${fmtMoney(snap.prodStats.Software)} / ${fmtMoney(m.meta_software)}<br>
          Migração BD: ${fmtMoney(snap.prodStats['Migração BD'])} / ${fmtMoney(m.meta_migracao)}<br>
          Equipamentos: ${fmtMoney(snap.prodStats.Equipamentos)} / ${fmtMoney(m.meta_equipamentos)}
        </div>
        <div style="flex:1;border:1px solid #CBD5E1;border-radius:6px;padding:8px;">
          <strong>Ticket Médio &amp; Pipeline</strong><br>
          Ticket Médio Real: ${fmtMoney(snap.ticketReal)} (Nec.: ${fmtMoney(snap.ticketNec)})<br>
          Pipeline Ponderado: ${fmtMoney(snap.pipelinePonderado)}<br>
          Contadores: ${snap.visCntMes} visita(s) • ${snap.indicacoesReal} indicação(ões)
        </div>
      </div>

      <h3 style="font-size:13px;color:#0F172A;margin:10px 0 4px;">Desempenho por Cidade</h3>
      <table style="width:100%;border-collapse:collapse;font-size:11px;margin-bottom:12px;">
        <thead><tr style="background:#E2E8F0;"><th style="padding:5px;text-align:left;">Pos.</th><th style="padding:5px;text-align:left;">Cidade</th><th style="padding:5px;">Prosp.</th><th style="padding:5px;">Leads</th><th style="padding:5px;">Vendas</th><th style="padding:5px;text-align:right;">Faturamento</th></tr></thead>
        <tbody>${cityRows}</tbody>
      </table>

      <h3 style="font-size:13px;color:#0F172A;margin:10px 0 4px;">Desempenho por Origem de Lead</h3>
      <table style="width:100%;border-collapse:collapse;font-size:11px;">
        <thead><tr style="background:#E2E8F0;"><th style="padding:5px;text-align:left;">Pos.</th><th style="padding:5px;text-align:left;">Origem</th><th style="padding:5px;">Leads</th><th style="padding:5px;">Vendas</th><th style="padding:5px;text-align:right;">Faturamento</th></tr></thead>
        <tbody>${origRows}</tbody>
      </table>
    </div>
  `;

  window.print();
}
