/* ==========================================================================
   METAS COMERCIAIS
   ========================================================================== */
function getMetaForMonth(mes) {
  return allMetas[mes] || { mes_referencia: mes, meta_faturamento: 30000, meta_vendas: 10, meta_leads: 30, meta_propostas: 15 };
}

function openMetaConfigModal() {
  const mes = document.getElementById('metaMonthSelect').value || todayStr().slice(0, 7);
  const m = getMetaForMonth(mes);
  document.getElementById('m_mes').value = mes;
  document.getElementById('m_fat').value = m.meta_faturamento;
  document.getElementById('m_vendas').value = m.meta_vendas;
  document.getElementById('m_leads').value = m.meta_leads;
  document.getElementById('m_propostas').value = m.meta_propostas;
  document.getElementById('metaModal').classList.add('open');
}
function closeMetaModal() { document.getElementById('metaModal').classList.remove('open'); }

async function saveMetaConfig(e) {
  e.preventDefault();
  const payload = {
    user_id: currentUser.id,
    mes_referencia: document.getElementById('m_mes').value,
    meta_faturamento: Number(document.getElementById('m_fat').value) || 0,
    meta_vendas: Number(document.getElementById('m_vendas').value) || 0,
    meta_leads: Number(document.getElementById('m_leads').value) || 0,
    meta_propostas: Number(document.getElementById('m_propostas').value) || 0
  };
  const { error } = await sbClient.from('metas_comerciais').upsert(payload, { onConflict: 'user_id,mes_referencia' });
  if (error) {
    allMetas[payload.mes_referencia] = payload;
    localStorage.setItem('bema_metas_local', JSON.stringify(allMetas));
    notify('Metas salvas localmente (rode o SQL de metas no Supabase para nuvem).', 'warning');
  } else {
    notify('Metas comerciais salvas na nuvem!', 'success');
  }
  closeMetaModal();
  await loadData();
}

function renderMetas() {
  const mes = document.getElementById('metaMonthSelect').value || todayStr().slice(0, 7);
  const m = getMetaForMonth(mes);
  const [y, mo] = mes.split('-').map(Number);
  const totalDays = new Date(y, mo, 0).getDate();
  const today = new Date();
  const isCurrentMonth = today.getFullYear() === y && (today.getMonth() + 1) === mo;
  const elapsedDays = isCurrentMonth ? Math.max(1, today.getDate()) : totalDays;
  const remainingDays = isCurrentMonth ? Math.max(0, totalDays - today.getDate()) : 0;

  const vendas = allLeads.filter(l => ['Fechado','Pós-Venda'].includes(l.status) && (l.data_fechamento || l.data_cadastro || '').startsWith(mes));
  const fatReal = vendas.reduce((s, l) => s + (Number(l.valor_fechamento) || 0), 0);
  const leadsReal = allLeads.filter(l => (l.data_cadastro || '').startsWith(mes)).length;
  const propReal = allLeads.filter(l => ['Proposta','Fechado','Pós-Venda'].includes(l.status) && (l.data_cadastro || '').startsWith(mes)).length;

  const projFat = (fatReal / elapsedDays) * totalDays;
  const projVendas = Math.round((vendas.length / elapsedDays) * totalDays);
  const projLeads = Math.round((leadsReal / elapsedDays) * totalDays);
  const projProps = Math.round((propReal / elapsedDays) * totalDays);

  const items = [
    { title: 'Faturamento Mensal', icon: '💵', real: fatReal, alvo: Number(m.meta_faturamento)||1, proj: projFat, isMoney: true, color: '#10B981' },
    { title: 'Vendas Fechadas', icon: '🏆', real: vendas.length, alvo: Number(m.meta_vendas)||1, proj: projVendas, isMoney: false, color: '#00B4F0' },
    { title: 'Novos Leads Captados', icon: '👥', real: leadsReal, alvo: Number(m.meta_leads)||1, proj: projLeads, isMoney: false, color: '#8B5CF6' },
    { title: 'Propostas Geradas', icon: '📄', real: propReal, alvo: Number(m.meta_propostas)||1, proj: projProps, isMoney: false, color: '#F59E0B' }
  ];

  const pctGlobal = items.reduce((s, it) => s + Math.min(100, (it.real / it.alvo) * 100), 0) / items.length;
  const fatFalta = Math.max(0, (Number(m.meta_faturamento)||0) - fatReal);
  const ritmoDiarioNec = remainingDays > 0 ? (fatFalta / remainingDays) : fatFalta;

  document.getElementById('metasHeroBanner').innerHTML = `
    <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:16px;">
      <div>
        <div class="auth-brand-pill" style="margin-bottom:8px;">⚡ Radar de Metas • ${mes}</div>
        <h3 style="font-size:21px;font-weight:900;color:var(--text-primary);">Score Geral de Atingimento: <span style="color:var(--bema-cyan-bright);">${pctGlobal.toFixed(1)}%</span></h3>
        <p style="font-size:12.5px;color:var(--text-secondary);margin-top:4px;">
          Dia ${elapsedDays} de ${totalDays} • ${remainingDays > 0 ? `Restam <strong>${remainingDays} dia(s)</strong> no mês` : 'Período encerrado'} • Ritmo diário necessário: <strong style="color:var(--warning);">${fmtMoney(ritmoDiarioNec)}/dia</strong>
        </p>
      </div>
      <div style="min-width:260px;flex:1;max-width:380px;">
        <div style="display:flex;justify-content:space-between;font-size:12px;font-weight:700;margin-bottom:4px;">
          <span>Progresso Consolidado</span>
          <span>${pctGlobal.toFixed(1)}%</span>
        </div>
        <div class="progress-track" style="height:14px;">
          <div class="progress-fill ${pctGlobal >= 100 ? 'ok' : ''}" style="width:${Math.min(100, pctGlobal)}%;"></div>
        </div>
      </div>
    </div>
  `;

  document.getElementById('metasKpis').innerHTML = `
    <div class="kpi-card green cyber-glow"><div class="kpi-head"><span class="kpi-title">Faturamento Realizado</span><span>💵</span></div><div class="kpi-val">${fmtMoney(fatReal)}</div><div class="kpi-sub">Meta: ${fmtMoney(m.meta_faturamento)}</div></div>
    <div class="kpi-card cyber-glow"><div class="kpi-head"><span class="kpi-title">Projeção de Fechamento</span><span>🔮</span></div><div class="kpi-val">${fmtMoney(projFat)}</div><div class="kpi-sub">Baseado no ritmo de ${elapsedDays} dia(s)</div></div>
    <div class="kpi-card amber cyber-glow"><div class="kpi-head"><span class="kpi-title">Saldo para Bater Meta</span><span>🎯</span></div><div class="kpi-val">${fmtMoney(fatFalta)}</div><div class="kpi-sub">${fatFalta === 0 ? 'Meta 100% atingida! 🎉' : `Meta diária: ${fmtMoney(ritmoDiarioNec)}`}</div></div>
    <div class="kpi-card purple cyber-glow"><div class="kpi-head"><span class="kpi-title">Vendas / Propostas</span><span>⚡</span></div><div class="kpi-val">${vendas.length} / ${propReal}</div><div class="kpi-sub">Alvos: ${m.meta_vendas} vendas • ${m.meta_propostas} prop.</div></div>
  `;

  const radius = 38;
  const circumference = 2 * Math.PI * radius;

  document.getElementById('metasCardsGrid').innerHTML = items.map(it => {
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
            <small style="font-size:12px;color:var(--text-secondary);">Meta Alvo: <strong>${it.isMoney ? fmtMoney(it.alvo) : it.alvo}</strong></small>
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

  const normPct = (val, alvo) => alvo > 0 ? Number(((val / alvo) * 100).toFixed(1)) : 0;
  renderChart('chartMetasRadar', 'bar',
    ['Faturamento', 'Vendas Fechadas', 'Novos Leads', 'Propostas'],
    [
      { label: 'Meta Alvo (100%)', data: [100, 100, 100, 100], backgroundColor: 'rgba(148, 163, 184, 0.25)', borderColor: '#94A3B8', borderWidth: 1, borderRadius: 6 },
      { label: 'Realizado Atual (%)', data: items.map(i => normPct(i.real, i.alvo)), backgroundColor: '#00B4F0', borderRadius: 6 },
      { label: 'Projeção Fim do Mês (%)', data: items.map(i => normPct(i.proj, i.alvo)), backgroundColor: '#10B981', borderRadius: 6 }
    ],
    null, false, false
  );
}

