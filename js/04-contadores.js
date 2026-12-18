/* ==========================================================================
   MÓDULO DE CONTADORES, VISITAS, INDICAÇÕES, RANKING, TIER & FICHA 360°
   Suporte a critérios configuráveis (Ouro / Prata / Bronze) no Supabase
   com fallback automático para localStorage.
   ========================================================================== */

const DEFAULT_TIER_CONFIG = {
  ouro: { minVendas: 5, minFaturamento: 15000, minIndicacoes: 10, modo: 'qualquer' },
  prata: { minVendas: 2, minFaturamento: 5000, minIndicacoes: 4, modo: 'qualquer' }
};

let contadorTierConfig = loadTierConfigLocal();
let contadorTierLoadedFromSb = false;

function loadTierConfigLocal() {
  try {
    const raw = localStorage.getItem('crm_contador_tier_config');
    if (!raw) return JSON.parse(JSON.stringify(DEFAULT_TIER_CONFIG));
    const parsed = JSON.parse(raw);
    return {
      ouro: { ...DEFAULT_TIER_CONFIG.ouro, ...(parsed.ouro || {}) },
      prata: { ...DEFAULT_TIER_CONFIG.prata, ...(parsed.prata || {}) }
    };
  } catch (_) {
    return JSON.parse(JSON.stringify(DEFAULT_TIER_CONFIG));
  }
}

function saveTierConfigLocal(cfg) {
  try {
    localStorage.setItem('crm_contador_tier_config', JSON.stringify(cfg));
  } catch (_) {}
}

async function loadTierConfigFromSupabase() {
  if (!sbClient || !currentUser || contadorTierLoadedFromSb) return;
  try {
    const { data, error } = await sbClient
      .from('configuracoes_crm')
      .select('valor')
      .eq('user_id', currentUser.id)
      .eq('chave', 'contador_tier_rules')
      .maybeSingle();

    if (!error && data && data.valor) {
      contadorTierConfig = {
        ouro: { ...DEFAULT_TIER_CONFIG.ouro, ...(data.valor.ouro || {}) },
        prata: { ...DEFAULT_TIER_CONFIG.prata, ...(data.valor.prata || {}) }
      };
      saveTierConfigLocal(contadorTierConfig);
    }
    contadorTierLoadedFromSb = true;
  } catch (_) {
    // Tabela opcional: mantém localStorage caso o SQL ainda não tenha sido rodado
  }
}

async function saveTierConfigToSupabase(cfg) {
  saveTierConfigLocal(cfg);
  contadorTierConfig = cfg;
  if (!sbClient || !currentUser) return { ok: false, reason: 'sem_sessao' };
  try {
    const { error } = await sbClient
      .from('configuracoes_crm')
      .upsert(
        {
          user_id: currentUser.id,
          chave: 'contador_tier_rules',
          valor: cfg,
          updated_at: new Date().toISOString()
        },
        { onConflict: 'user_id,chave' }
      );
    if (error) return { ok: false, reason: error.message };
    return { ok: true };
  } catch (err) {
    return { ok: false, reason: err.message };
  }
}

function safeEscape(str) {
  if (typeof escapeHTML === 'function') return escapeHTML(str);
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function evaluateTierRule(metrics, rule) {
  const okVendas = metrics.vendasFechadas >= Number(rule.minVendas || 0);
  const okFat = metrics.faturamento >= Number(rule.minFaturamento || 0);
  const okInd = metrics.totalIndicacoes >= Number(rule.minIndicacoes || 0);

  if (rule.modo === 'todos') {
    return okVendas && okFat && okInd;
  }
  // modo 'qualquer': precisa atingir pelo menos um critério > 0
  const checks = [];
  if (Number(rule.minVendas) > 0) checks.push(okVendas);
  if (Number(rule.minFaturamento) > 0) checks.push(okFat);
  if (Number(rule.minIndicacoes) > 0) checks.push(okInd);
  return checks.length > 0 && checks.some(Boolean);
}

function getContadorTier(metrics) {
  const cfg = contadorTierConfig || DEFAULT_TIER_CONFIG;
  if (evaluateTierRule(metrics, cfg.ouro)) {
    return {
      key: 'Ouro',
      label: 'Ouro',
      icon: '🥇',
      badgeStyle: 'background:rgba(245,158,11,0.18);color:#F59E0B;border:1px solid rgba(245,158,11,0.45);'
    };
  }
  if (evaluateTierRule(metrics, cfg.prata)) {
    return {
      key: 'Prata',
      label: 'Prata',
      icon: '🥈',
      badgeStyle: 'background:rgba(148,163,184,0.2);color:#CBD5E1;border:1px solid rgba(148,163,184,0.45);'
    };
  }
  return {
    key: 'Bronze',
    label: 'Bronze',
    icon: '🥉',
    badgeStyle: 'background:rgba(180,83,9,0.2);color:#D97706;border:1px solid rgba(180,83,9,0.45);'
  };
}

function getContadorMetrics(contadorId) {
  const cid = Number(contadorId);
  const leadsCnt = allLeads.filter(l => Number(l.contador_id) === cid);
  const prospCnt = allProspeccoes.filter(p => Number(p.contador_id) === cid);
  const prospPendentes = prospCnt.filter(p => !p.convertido_lead_id);

  const fechCnt = leadsCnt.filter(l => ['Fechado', 'Pós-Venda'].includes(l.status));
  const cancelCnt = leadsCnt.filter(l => l.status === 'Cancelado');
  const leadsPendentes = leadsCnt.filter(l => ['Novo', 'Negociando', 'Proposta'].includes(l.status));

  // Total único de indicações: prospecções ainda não convertidas + leads vinculados
  const totalIndicacoes = prospPendentes.length + leadsCnt.length;
  const naoConvertidas = prospPendentes.length + leadsPendentes.length;
  const vendasFechadas = fechCnt.length;
  const faturamento = fechCnt.reduce((s, l) => s + (Number(l.valor_fechamento) || 0), 0);
  const taxaConversao = totalIndicacoes > 0 ? (vendasFechadas / totalIndicacoes) * 100 : 0;

  const base = {
    leadsCnt,
    prospCnt,
    prospPendentes,
    leadsPendentes,
    fechCnt,
    cancelCnt,
    totalIndicacoes,
    naoConvertidas,
    vendasFechadas,
    faturamento,
    taxaConversao
  };
  return { ...base, tier: getContadorTier(base) };
}

function renderTierBadge(tier) {
  return `<span class="badge" style="${tier.badgeStyle}font-weight:800;white-space:nowrap;">${tier.icon} ${tier.label}</span>`;
}

async function loadContadoresData() {
  if (!sbClient || !currentUser) return;
  await loadTierConfigFromSupabase();

  const { data: cntData, error } = await sbClient
    .from('contadores')
    .select('*')
    .order('escritorio', { ascending: true });

  if (error) {
    allContadores = [];
    populateContadorSelects();
    return;
  }

  const { data: visData } = await sbClient
    .from('contadores_visitas')
    .select('*')
    .order('data_visita', { ascending: false })
    .order('id', { ascending: false });

  const visByCnt = {};
  (visData || []).forEach(v => {
    if (!visByCnt[v.contador_id]) visByCnt[v.contador_id] = [];
    visByCnt[v.contador_id].push(v);
  });

  allContadores = (cntData || []).map(c => ({
    ...c,
    visitas: visByCnt[c.id] || []
  }));

  const navBadge = document.getElementById('navTotalContadores');
  if (navBadge) navBadge.textContent = allContadores.length;
  populateContadorSelects();
  renderContadoresTable();
}

function populateContadorSelects() {
  const optionsHtml = '<option value="">Nenhum / Direto</option>' +
    allContadores.map(c => `<option value="${c.id}">${safeEscape(c.escritorio)} (${safeEscape(c.contador_nome)}${c.cidade ? ' - ' + safeEscape(c.cidade) : ''})</option>`).join('');

  document.querySelectorAll('.contador-select-dinamico').forEach(sel => {
    const prev = sel.value;
    sel.innerHTML = optionsHtml;
    sel.value = prev;
  });

  const filterHtml = '<option value="">Contador: Todos</option>' +
    allContadores.map(c => `<option value="${c.id}">🧮 ${safeEscape(c.escritorio)}</option>`).join('');

  document.querySelectorAll('.contador-select-dinamico-filtro').forEach(sel => {
    const prev = sel.value;
    sel.innerHTML = filterHtml;
    sel.value = prev;
  });
}

function clearContadoresFilters() {
  document.getElementById('cntBusca').value = '';
  document.getElementById('cntCidade').value = '';
  document.getElementById('cntNivel').value = '';
  const tierEl = document.getElementById('cntTierFilter');
  if (tierEl) tierEl.value = '';
  const sortEl = document.getElementById('cntSort');
  if (sortEl) sortEl.value = 'vendas_desc';
  renderContadoresTable();
}

function renderContadoresTable() {
  const q = (document.getElementById('cntBusca')?.value || '').trim().toLowerCase();
  const qDigits = normalizeSearchDigits(q);
  const cid = (document.getElementById('cntCidade')?.value || '').trim().toLowerCase();
  const niv = document.getElementById('cntNivel')?.value || '';
  const tierFilter = document.getElementById('cntTierFilter')?.value || '';
  const sortMode = document.getElementById('cntSort')?.value || 'vendas_desc';

  const enrichedAll = allContadores.map(c => ({
    ...c,
    metrics: getContadorMetrics(c.id)
  }));

  // Ranking global por vendas efetivadas (desempate por faturamento e taxa de conversão)
  const rankingVendas = [...enrichedAll].sort((a, b) => {
    if (b.metrics.vendasFechadas !== a.metrics.vendasFechadas) return b.metrics.vendasFechadas - a.metrics.vendasFechadas;
    if (b.metrics.faturamento !== a.metrics.faturamento) return b.metrics.faturamento - a.metrics.faturamento;
    return b.metrics.taxaConversao - a.metrics.taxaConversao;
  });
  const rankMap = {};
  rankingVendas.forEach((c, idx) => { rankMap[c.id] = idx + 1; });

  const filtered = enrichedAll.filter(c => {
    if (cid && !(c.cidade || '').toLowerCase().includes(cid)) return false;
    if (niv && c.nivel_parceria !== niv) return false;
    if (tierFilter && c.metrics.tier.key !== tierFilter) return false;
    if (q) {
      const textMatch = [c.escritorio, c.contador_nome, c.sistema_contabil, c.cidade, c.crc, c.observacoes]
        .some(v => String(v || '').toLowerCase().includes(q));
      const phoneMatch = qDigits.length >= 2 && normalizeSearchDigits(c.telefone).includes(qDigits);
      if (!textMatch && !phoneMatch) return false;
    }
    return true;
  });

  filtered.sort((a, b) => {
    switch (sortMode) {
      case 'vendas_desc':
        return (b.metrics.vendasFechadas - a.metrics.vendasFechadas) || (b.metrics.faturamento - a.metrics.faturamento);
      case 'fat_desc':
        return b.metrics.faturamento - a.metrics.faturamento;
      case 'conv_desc':
        return (b.metrics.taxaConversao - a.metrics.taxaConversao) || (b.metrics.vendasFechadas - a.metrics.vendasFechadas);
      case 'pend_desc':
        return b.metrics.naoConvertidas - a.metrics.naoConvertidas;
      case 'nome_asc':
      default:
        return String(a.escritorio || '').localeCompare(String(b.escritorio || ''));
    }
  });

  // KPIs gerais
  const totalLeadsIndicados = allLeads.filter(l => l.contador_id).length;
  const totalProspPendentes = allProspeccoes.filter(p => p.contador_id && !p.convertido_lead_id).length;
  const totalIndicacoesUnicas = totalLeadsIndicados + totalProspPendentes;
  const vendasIndicadas = allLeads.filter(l => l.contador_id && ['Fechado', 'Pós-Venda'].includes(l.status));
  const totalNaoConvertidas = enrichedAll.reduce((s, c) => s + c.metrics.naoConvertidas, 0);
  const fatIndicado = vendasIndicadas.reduce((s, l) => s + (Number(l.valor_fechamento) || 0), 0);
  const convGeral = totalIndicacoesUnicas > 0 ? (vendasIndicadas.length / totalIndicacoesUnicas) * 100 : 0;

  const kpiEl = document.getElementById('contadoresSummaryKpis');
  if (kpiEl) {
    kpiEl.innerHTML = `
      <div class="kpi-card cyber-glow"><div class="kpi-head"><span class="kpi-title">Escritórios Parceiros</span><span>🧮</span></div><div class="kpi-val">${allContadores.length}</div><div class="kpi-sub">Base contábil cadastrada</div></div>
      <div class="kpi-card purple cyber-glow"><div class="kpi-head"><span class="kpi-title">Não Convertidas</span><span>⏳</span></div><div class="kpi-val">${totalNaoConvertidas}</div><div class="kpi-sub">Prospecções e leads em aberto</div></div>
      <div class="kpi-card green cyber-glow"><div class="kpi-head"><span class="kpi-title">Vendas / Conversão</span><span>🏆</span></div><div class="kpi-val">${vendasIndicadas.length} <small style="font-size:14px;color:var(--text-secondary);">(${convGeral.toFixed(1)}%)</small></div><div class="kpi-sub">Taxa global de parceiros</div></div>
      <div class="kpi-card amber cyber-glow"><div class="kpi-head"><span class="kpi-title">Receita Gerada</span><span>💰</span></div><div class="kpi-val">${fmtMoney(fatIndicado)}</div><div class="kpi-sub">Faturamento vindo de parceiros</div></div>
    `;
  }

  // Ranking Top 3 por Vendas Efetivadas
  const rankingEl = document.getElementById('contadoresRankingBox');
  if (rankingEl) {
    const top3 = rankingVendas.slice(0, 3);
    if (!top3.length) {
      rankingEl.innerHTML = '<small style="color:var(--text-secondary);">Cadastre contadores e vincule indicações para visualizar o ranking.</small>';
    } else {
      const medals = ['🥇 1º', '🥈 2º', '🥉 3º'];
      rankingEl.innerHTML = `<div class="grid-3" style="margin-bottom:0;">` + top3.map((c, idx) => `
        <div class="card" style="padding:12px 14px;cursor:pointer;border:1px solid var(--border-strong);" onclick="openContadorProfile(${c.id})">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;">
            <strong style="font-size:12px;color:var(--bema-cyan-bright);">${medals[idx]} Lugar</strong>
            ${renderTierBadge(c.metrics.tier)}
          </div>
          <div style="font-size:14px;font-weight:800;margin-bottom:2px;">${safeEscape(c.escritorio)}</div>
          <div style="font-size:12px;color:var(--text-secondary);margin-bottom:8px;">👤 ${safeEscape(c.contador_nome)}</div>
          <div style="display:flex;justify-content:space-between;font-size:12px;">
            <span><strong>${c.metrics.vendasFechadas}</strong> venda(s) • ${c.metrics.taxaConversao.toFixed(0)}%</span>
            <strong style="color:var(--success);">${fmtMoney(c.metrics.faturamento)}</strong>
          </div>
        </div>
      `).join('') + `</div>`;
    }
  }

  const indEl = document.getElementById('contadoresCountIndicator');
  if (indEl) indEl.textContent = `${filtered.length} escritório(s) exibido(s)`;

  const tbody = document.getElementById('contadoresTableBody');
  if (!tbody) return;

  tbody.innerHTML = filtered.length ? filtered.map(c => {
    const m = c.metrics;
    const pos = rankMap[c.id];
    const ultimaVisita = c.visitas.length ? fmtBR(c.visitas[0].data_visita) : (c.ultimo_contato ? fmtBR(c.ultimo_contato) : 'Sem visita');

    const badgeClass = c.nivel_parceria === 'Estratégico' ? 'st-Fechado'
      : c.nivel_parceria === 'Ativo' ? 'st-Novo'
      : c.nivel_parceria === 'Em Prospecção' ? 'st-Negociando' : 'st-Cancelado';

    const rowClass = c.nivel_parceria === 'Estratégico' ? 'cnt-row-estrategico'
      : c.nivel_parceria === 'Ativo' ? 'cnt-row-ativo'
      : c.nivel_parceria === 'Em Prospecção' ? 'cnt-row-prosp' : '';

    return `
      <tr class="${rowClass}" style="cursor:pointer;" onclick="openContadorProfile(${c.id})">
        <td>
          <div class="lead-client-cell">
            <div class="lead-avatar">${getInitials(c.escritorio)}</div>
            <div>
              <strong>#${pos} ${safeEscape(c.escritorio)}</strong><br>
              <small style="color:var(--text-secondary)">👤 ${safeEscape(c.contador_nome)} ${c.crc ? '• CRC: ' + safeEscape(c.crc) : ''}</small>
            </div>
          </div>
        </td>
        <td><strong>${safeEscape(c.telefone || '—')}</strong><br><small style="color:var(--text-secondary)">📍 ${safeEscape(c.cidade || '—')}/${safeEscape(c.estado || '')}</small></td>
        <td>${renderTierBadge(m.tier)}<br><span class="badge ${badgeClass}" style="margin-top:4px;font-size:10px;">${safeEscape(c.nivel_parceria)}</span></td>
        <td><strong>${ultimaVisita}</strong><br><small style="color:var(--text-secondary)">${c.visitas.length} visita(s)</small></td>
        <td>
          <span class="tag-pill">${m.totalIndicacoes} Total</span>
          <span class="tag-pill" style="background:rgba(245,158,11,0.16);color:#F59E0B;">${m.naoConvertidas} Pendente(s)</span>
        </td>
        <td>
          <strong style="color:var(--bema-cyan-bright);">${m.taxaConversao.toFixed(1)}%</strong>
          <div style="width:80px;height:6px;background:var(--bg-input);border-radius:99px;overflow:hidden;margin-top:4px;">
            <div style="width:${Math.min(100, m.taxaConversao)}%;height:100%;background:var(--success);"></div>
          </div>
        </td>
        <td>
          <strong style="color:var(--success);">${m.vendasFechadas} venda(s)</strong><br>
          <small style="color:var(--text-secondary)">${fmtMoney(m.faturamento)}</small>
        </td>
        <td style="white-space:nowrap;" onclick="event.stopPropagation()">
          <button type="button" class="btn btn-primary btn-sm" title="Abrir Ficha 360°" onclick="openContadorProfile(${c.id})">👁️ 360°</button>
          <button type="button" class="btn btn-outline btn-sm" title="Registrar Visita" onclick="openContadorModal(${c.id}, 2)">📍 Visita</button>
          <button type="button" class="btn btn-success btn-sm" title="WhatsApp" onclick="openWhatsApp('${safeEscape(c.whatsapp || c.telefone)}','${safeEscape(c.contador_nome)}')">💬</button>
          <button type="button" class="btn btn-danger btn-sm" title="Excluir" onclick="deleteContador(${c.id})">🗑️</button>
        </td>
      </tr>
    `;
  }).join('') : '<tr><td colspan="8" style="text-align:center;color:var(--text-secondary);padding:20px;">Nenhum contador cadastrado.</td></tr>';
}

/* ================= MODAL DE CONFIGURAÇÃO DE CRITÉRIOS (OURO/PRATA/BRONZE) ================= */
function openTierConfigModal() {
  const cfg = contadorTierConfig || DEFAULT_TIER_CONFIG;
  document.getElementById('tier_ouro_vendas').value = cfg.ouro.minVendas;
  document.getElementById('tier_ouro_fat').value = cfg.ouro.minFaturamento;
  document.getElementById('tier_ouro_ind').value = cfg.ouro.minIndicacoes;
  document.getElementById('tier_ouro_modo').value = cfg.ouro.modo || 'qualquer';

  document.getElementById('tier_prata_vendas').value = cfg.prata.minVendas;
  document.getElementById('tier_prata_fat').value = cfg.prata.minFaturamento;
  document.getElementById('tier_prata_ind').value = cfg.prata.minIndicacoes;
  document.getElementById('tier_prata_modo').value = cfg.prata.modo || 'qualquer';

  document.getElementById('contadorTierModal').classList.add('open');
}

function closeTierConfigModal() {
  document.getElementById('contadorTierModal').classList.remove('open');
}

async function saveTierConfig(e) {
  e.preventDefault();
  const newCfg = {
    ouro: {
      minVendas: Number(document.getElementById('tier_ouro_vendas').value) || 0,
      minFaturamento: Number(document.getElementById('tier_ouro_fat').value) || 0,
      minIndicacoes: Number(document.getElementById('tier_ouro_ind').value) || 0,
      modo: document.getElementById('tier_ouro_modo').value
    },
    prata: {
      minVendas: Number(document.getElementById('tier_prata_vendas').value) || 0,
      minFaturamento: Number(document.getElementById('tier_prata_fat').value) || 0,
      minIndicacoes: Number(document.getElementById('tier_prata_ind').value) || 0,
      modo: document.getElementById('tier_prata_modo').value
    }
  };

  const res = await saveTierConfigToSupabase(newCfg);
  if (res.ok) {
    notify('Critérios Ouro/Prata/Bronze salvos na nuvem Supabase!', 'success');
  } else {
    notify('Critérios salvos localmente (execute o SQL no Supabase para sincronizar na nuvem).', 'warning', 5500);
  }
  closeTierConfigModal();
  renderContadoresTable();
}

/* ================= FICHA 360° DO CONTADOR ================= */
function openContadorProfile(id) {
  const c = allContadores.find(x => Number(x.id) === Number(id));
  if (!c) return;
  const m = getContadorMetrics(c.id);

  document.getElementById('cntProfileTitle').innerHTML = `🧮 ${safeEscape(c.escritorio)} — ${renderTierBadge(m.tier)}`;
  document.getElementById('btnCntProfileWhats').onclick = () => openWhatsApp(c.whatsapp || c.telefone, c.contador_nome);
  document.getElementById('btnCntProfileVisita').onclick = () => { closeContadorProfile(); openContadorModal(c.id, 2); };
  document.getElementById('btnCntProfileEdit').onclick = () => { closeContadorProfile(); openContadorModal(c.id, 1); };

  // Linha do tempo unificada de relacionamento
  const timelineEvents = [];
  (c.visitas || []).forEach(v => {
    timelineEvents.push({
      data: v.data_visita || '',
      icone: '📍',
      titulo: `${safeEscape(v.tipo)} (Relacionamento)`,
      desc: safeEscape(v.resumo) + (v.proxima_acao ? `<br><small style="color:var(--text-secondary);">➡️ Próx.: <strong>${safeEscape(v.proxima_acao)}</strong></small>` : ''),
      cor: 'var(--bema-cyan-bright)'
    });
  });
  m.prospCnt.forEach(p => {
    timelineEvents.push({
      data: p.data_visita || '',
      icone: '🚶',
      titulo: `Prospecção Indicada: ${safeEscape(p.nome_empresa)}`,
      desc: `${safeEscape(p.contato || '')} • ${p.convertido_lead_id ? '<strong style="color:var(--success);">Virou Lead</strong>' : '<strong style="color:#F59E0B;">Aguardando conversão</strong>'}`,
      cor: '#F59E0B'
    });
  });
  m.leadsCnt.forEach(l => {
    timelineEvents.push({
      data: l.data_cadastro || '',
      icone: '👥',
      titulo: `Lead Indicado: ${safeEscape(l.empresa)}`,
      desc: `Status atual: <span class="badge st-${l.status}">${l.status}</span> • ${safeEscape(l.produto_vendido || l.produto || '')}`,
      cor: '#3B82F6'
    });
    if (['Fechado', 'Pós-Venda'].includes(l.status) && l.data_fechamento) {
      timelineEvents.push({
        data: l.data_fechamento,
        icone: '🏆',
        titulo: `Venda Fechada: ${safeEscape(l.empresa)}`,
        desc: `Valor fechado: <strong style="color:var(--success);">${fmtMoney(l.valor_fechamento || 0)}</strong>`,
        cor: 'var(--success)'
      });
    }
  });

  timelineEvents.sort((a, b) => String(b.data || '').localeCompare(String(a.data || '')));

  document.getElementById('cntProfileBody').innerHTML = `
    <div style="display:grid;grid-template-columns:repeat(auto-fit, minmax(220px, 1fr));gap:14px;margin-bottom:16px;">
      <div class="kpi-card green">
        <div class="kpi-head"><span class="kpi-title">Vendas Efetivadas</span><span style="background:rgba(16,185,129,0.12);padding:5px 8px;border-radius:99px;">🏆</span></div>
        <div class="kpi-val">${m.vendasFechadas}</div>
        <div class="kpi-sub">${fmtMoney(m.faturamento)}</div>
      </div>

      <div class="kpi-card cyber-glow">
        <div class="kpi-head"><span class="kpi-title">Taxa de Conversão</span><span style="background:rgba(59,130,246,0.12);padding:5px 8px;border-radius:99px;">🎯</span></div>
        <div class="kpi-val">${m.taxaConversao.toFixed(1)}%</div>
        <div class="kpi-sub" style="margin-bottom:6px;">${m.vendasFechadas} de ${m.totalIndicacoes} indicação(ões)</div>
        <div style="width:100%;height:6px;background:var(--bg-input);border-radius:99px;overflow:hidden;">
          <div style="width:${Math.min(100, m.taxaConversao)}%;height:100%;background:var(--bema-cyan-bright);"></div>
        </div>
      </div>

      <div class="kpi-card amber">
        <div class="kpi-head"><span class="kpi-title">Não Convertidas</span><span style="background:rgba(245,158,11,0.14);padding:5px 8px;border-radius:99px;">⏳</span></div>
        <div class="kpi-val">${m.naoConvertidas}</div>
        <div class="kpi-sub">${m.prospPendentes.length} prosp. • ${m.leadsPendentes.length} leads</div>
      </div>
    </div>

    <div style="display:flex;justify-content:flex-end;gap:8px;margin-bottom:16px;flex-wrap:wrap;">
      <button type="button" class="btn btn-navy btn-sm" onclick="closeContadorProfile(); openProspeccaoModalWithContador(${c.id})">🚶 + Nova Prospecção</button>
      <button type="button" class="btn btn-primary btn-sm" onclick="closeContadorProfile(); openLeadModalWithContador(${c.id})">👥 + Novo Lead</button>
      <button type="button" class="btn btn-outline btn-sm" onclick="closeContadorProfile(); openContadorModal(${c.id}, 3)">🔗 Gerenciar Vínculos</button>
    </div>

    <div class="grid-2" style="margin-bottom:16px;">
      <div class="form-section-card" style="margin-bottom:0;">
        <div class="form-section-title">🏢 Dados do Escritório</div>
        <div style="display:grid;gap:6px;font-size:12.5px;">
          <div><strong>Contador:</strong> ${safeEscape(c.contador_nome || '—')}</div>
          <div><strong>CRC:</strong> ${safeEscape(c.crc || 'Não informado')}</div>
          <div><strong>Telefone / WhatsApp:</strong> ${safeEscape(c.telefone || '—')} ${c.whatsapp ? ' / ' + safeEscape(c.whatsapp) : ''}</div>
          <div><strong>E-mail:</strong> ${safeEscape(c.email || '—')}</div>
          <div><strong>Cidade/UF:</strong> ${safeEscape(c.cidade || '—')}/${safeEscape(c.estado || '')}</div>
          <div><strong>Endereço:</strong> ${safeEscape(c.endereco || '—')}</div>
          <div><strong>Sistema Contábil:</strong> <span class="tag-pill">${safeEscape(c.sistema_contabil || 'Não informado')}</span></div>
          <div><strong>Parceria:</strong> <span class="tag-pill">${safeEscape(c.nivel_parceria || '—')}</span></div>
          ${c.observacoes ? `<div><strong>Obs.:</strong> ${safeEscape(c.observacoes)}</div>` : ''}
        </div>
      </div>

      <div class="form-section-card" style="margin-bottom:0;display:flex;flex-direction:column;">
        <div class="form-section-title">⏳ Indicações Pendentes (${m.naoConvertidas})</div>
        <div style="flex:1;max-height:220px;overflow-y:auto;display:flex;flex-direction:column;justify-content:${(!m.leadsPendentes.length && !m.prospPendentes.length) ? 'center' : 'flex-start'};align-items:${(!m.leadsPendentes.length && !m.prospPendentes.length) ? 'center' : 'stretch'};">
          ${m.leadsPendentes.map(l => `
            <div class="agenda-item" style="padding:8px 10px;">
              <div><strong>${safeEscape(l.empresa)}</strong><br><small style="color:var(--text-secondary)">Lead • <span class="badge st-${l.status}">${l.status}</span></small></div>
              <button type="button" class="btn btn-outline btn-sm" onclick="closeContadorProfile(); openClientProfile(${l.id})">Abrir</button>
            </div>
          `).join('')}
          ${m.prospPendentes.map(p => `
            <div class="agenda-item" style="padding:8px 10px;">
              <div><strong>${safeEscape(p.nome_empresa)}</strong><br><small style="color:var(--text-secondary)">Prospecção • ${fmtBR(p.data_visita)}</small></div>
              <span class="badge st-Negociando">Pendente</span>
            </div>
          `).join('')}
          ${(!m.leadsPendentes.length && !m.prospPendentes.length) ? '<div style="text-align:center;color:var(--text-secondary);padding:24px 0;"><div style="font-size:28px;opacity:0.45;margin-bottom:6px;">📋</div><small>Nenhuma indicação pendente no momento.</small></div>' : ''}
        </div>
      </div>
    </div>

    <div class="form-section-card" style="margin-bottom:0;">
      <div class="form-section-title">🕒 Histórico Completo de Relacionamento (${timelineEvents.length})</div>
      <div style="max-height:260px;overflow-y:auto;">
        ${timelineEvents.length ? `<div class="timeline-list">` + timelineEvents.map(ev => `
          <div class="timeline-node" style="border:none;border-bottom:1px solid var(--border-subtle);border-radius:0;box-shadow:none;padding:10px 6px;">
            <div style="display:flex;justify-content:space-between;margin-bottom:3px;">
              <strong style="color:${ev.cor};font-size:12.5px;">${ev.icone} ${ev.titulo}</strong>
              <small style="color:var(--text-secondary);">${ev.data ? fmtBR(ev.data) : '—'}</small>
            </div>
            <div style="font-size:12px;">${ev.desc}</div>
          </div>
        `).join('') + `</div>` : '<small style="color:var(--text-secondary)">Nenhum evento registrado para este contador ainda.</small>'}
      </div>
    </div>
  `;

  document.getElementById('contadorProfileModal').classList.add('open');
}

function closeContadorProfile() {
  document.getElementById('contadorProfileModal').classList.remove('open');
}

/* ================= MODAL DE CADASTRO / EDIÇÃO DE CONTADOR ================= */
function switchContadorTab(tabNum) {
  const fill = document.getElementById('cntStepperFill');
  if (fill) fill.style.width = tabNum === 1 ? '33.33%' : tabNum === 2 ? '66.66%' : '100%';
  ['cntTab1', 'cntTab2', 'cntTab3'].forEach((id, idx) => {
    document.getElementById(id).classList.toggle('active', (idx + 1) === tabNum);
  });
  document.querySelectorAll('#contadorModal .modal-step-btn').forEach((btn, idx) => {
    btn.classList.toggle('active', (idx + 1) === tabNum);
    btn.classList.toggle('completed', (idx + 1) < tabNum);
  });
}

function openContadorModal(id = null, initialTab = 1) {
  document.getElementById('contadorForm').reset();
  document.getElementById('contadorId').value = '';
  document.getElementById('cntModalTitle').textContent = '🧮 Cadastrar Contador Parceiro';
  document.getElementById('cntVisitaLockMsg').style.display = 'block';
  document.getElementById('cntVisitaContent').style.display = 'none';
  document.getElementById('cntIndicacoesList').innerHTML = '<small style="color:var(--text-secondary)">Salve o contador para visualizar indicações vinculadas.</small>';

  if (id) {
    const c = allContadores.find(x => Number(x.id) === Number(id));
    if (c) {
      document.getElementById('cntModalTitle').textContent = `🧮 ${c.escritorio} — ${c.contador_nome}`;
      document.getElementById('contadorId').value = c.id;
      document.getElementById('c_escritorio').value = c.escritorio || '';
      document.getElementById('c_contador_nome').value = c.contador_nome || '';
      document.getElementById('c_crc').value = c.crc || '';
      document.getElementById('c_telefone').value = c.telefone || '';
      document.getElementById('c_whatsapp').value = c.whatsapp || '';
      document.getElementById('c_email').value = c.email || '';
      document.getElementById('c_cidade').value = c.cidade || '';
      document.getElementById('c_estado').value = c.estado || 'GO';
      document.getElementById('c_nivel_parceria').value = c.nivel_parceria || 'Ativo';
      document.getElementById('c_sistema_contabil').value = c.sistema_contabil || '';
      document.getElementById('c_endereco').value = c.endereco || '';
      document.getElementById('c_observacoes').value = c.observacoes || '';

      document.getElementById('cntVisitaLockMsg').style.display = 'none';
      document.getElementById('cntVisitaContent').style.display = 'block';
      document.getElementById('cv_data').value = todayStr();
      renderContadorVisitasList(c);
      renderContadorIndicacoes(c.id);
    }
  }

  switchContadorTab(initialTab);
  document.getElementById('contadorModal').classList.add('open');
}

function closeContadorModal() {
  document.getElementById('contadorModal').classList.remove('open');
}

async function saveContador(e) {
  e.preventDefault();
  const id = document.getElementById('contadorId').value;
  const payload = {
    user_id: currentUser.id,
    escritorio: document.getElementById('c_escritorio').value.trim(),
    contador_nome: document.getElementById('c_contador_nome').value.trim(),
    crc: document.getElementById('c_crc').value.trim() || null,
    telefone: document.getElementById('c_telefone').value.trim(),
    whatsapp: document.getElementById('c_whatsapp').value.trim() || null,
    email: document.getElementById('c_email').value.trim() || null,
    cidade: document.getElementById('c_cidade').value.trim(),
    estado: document.getElementById('c_estado').value,
    nivel_parceria: document.getElementById('c_nivel_parceria').value,
    sistema_contabil: document.getElementById('c_sistema_contabil').value.trim() || null,
    endereco: document.getElementById('c_endereco').value.trim() || null,
    observacoes: document.getElementById('c_observacoes').value.trim() || null
  };

  if (id) {
    const { error } = await sbClient.from('contadores').update(payload).eq('id', Number(id));
    if (error) return notify('Erro ao atualizar contador: ' + error.message, 'error');
    notify('Contador atualizado com sucesso!', 'success');
  } else {
    const { error } = await sbClient.from('contadores').insert(payload);
    if (error) return notify('Erro ao cadastrar contador (rode o SQL de migração no Supabase): ' + error.message, 'error', 6500);
    notify('Contador cadastrado com sucesso!', 'success');
  }

  closeContadorModal();
  await loadContadoresData();
  updateTopMetrics();
}

function renderContadorVisitasList(contador) {
  const list = contador.visitas || [];
  document.getElementById('cntVisitasTimeline').innerHTML = list.length
    ? `<div class="timeline-list">` + list.map(v => `
        <div class="timeline-node">
          <div style="display:flex;justify-content:space-between;margin-bottom:4px;">
            <strong style="color:var(--bema-cyan-bright);font-size:12px;">${safeEscape(v.tipo)}</strong>
            <small style="color:var(--text-secondary);">${fmtBR(v.data_visita)}</small>
          </div>
          <div style="font-size:12.5px;">${safeEscape(v.resumo)}</div>
          ${v.proxima_acao ? `<small style="color:var(--text-secondary);">➡️ Próx.: <strong>${safeEscape(v.proxima_acao)}</strong></small>` : ''}
        </div>
      `).join('') + `</div>`
    : '<small style="color:var(--text-secondary)">Nenhuma visita registrada para este escritório ainda.</small>';
}

async function addContadorVisita() {
  const contadorId = Number(document.getElementById('contadorId').value);
  const resumo = document.getElementById('cv_resumo').value.trim();
  const dataVisita = document.getElementById('cv_data').value || todayStr();
  if (!contadorId || !resumo) return notify('Preencha o resumo da visita.', 'warning');

  const { error } = await sbClient.from('contadores_visitas').insert({
    contador_id: contadorId,
    user_id: currentUser.id,
    data_visita: dataVisita,
    tipo: document.getElementById('cv_tipo').value,
    resumo,
    proxima_acao: document.getElementById('cv_prox').value.trim() || null
  });

  if (error) return notify('Erro ao salvar visita: ' + error.message, 'error');

  await sbClient.from('contadores').update({ ultimo_contato: dataVisita }).eq('id', contadorId);
  document.getElementById('cv_resumo').value = '';
  document.getElementById('cv_prox').value = '';
  notify('Visita registrada no histórico do contador!', 'success');

  await loadContadoresData();
  const updated = allContadores.find(x => Number(x.id) === contadorId);
  if (updated) renderContadorVisitasList(updated);
}

function renderContadorIndicacoes(contadorId) {
  const leadsInd = allLeads.filter(l => Number(l.contador_id) === Number(contadorId));
  const prospInd = allProspeccoes.filter(p => Number(p.contador_id) === Number(contadorId));

  const leadsDisponiveis = allLeads
    .filter(l => !l.arquivado && Number(l.contador_id) !== Number(contadorId))
    .sort((a, b) => (a.empresa || '').localeCompare(b.empresa || ''));

  const prospDisponiveis = allProspeccoes
    .filter(p => Number(p.contador_id) !== Number(contadorId))
    .sort((a, b) => (a.nome_empresa || '').localeCompare(b.nome_empresa || ''));

  document.getElementById('cntIndicacoesList').innerHTML = `
    <div style="display:flex;justify-content:flex-end;gap:8px;margin-bottom:12px;flex-wrap:wrap;">
      <button type="button" class="btn btn-navy btn-sm" onclick="closeContadorModal(); openProspeccaoModalWithContador(${contadorId})">🚶 + Nova Prospecção deste Contador</button>
      <button type="button" class="btn btn-primary btn-sm" onclick="closeContadorModal(); openLeadModalWithContador(${contadorId})">👥 + Novo Lead deste Contador</button>
    </div>

    <div class="form-section-card">
      <div class="form-section-title">🔗 Vincular Lead ou Prospecção Já Cadastrada a Este Contador</div>
      <div class="form-grid" style="grid-template-columns: repeat(auto-fit, minmax(260px, 1fr)); gap: 12px;">
        <div class="form-group">
          <label>Selecionar Lead Existente</label>
          <div style="display:flex;gap:6px;">
            <select id="linkExistingLeadSelect" style="flex:1;min-width:0;">
              <option value="">-- Escolha um Lead já cadastrado (${leadsDisponiveis.length}) --</option>
              ${leadsDisponiveis.map(l => {
                const atualCnt = getContadorNameById(l.contador_id);
                return `<option value="${l.id}">${safeEscape(l.empresa)} (${safeEscape(l.nome_lead)}) • ${l.status}${atualCnt ? ' [Atual: ' + safeEscape(atualCnt) + ']' : ''}</option>`;
              }).join('')}
            </select>
            <button type="button" class="btn btn-success btn-sm" onclick="vincularLeadExistenteAoContador(${contadorId})">🔗 Vincular</button>
          </div>
        </div>
        <div class="form-group">
          <label>Selecionar Prospecção Existente</label>
          <div style="display:flex;gap:6px;">
            <select id="linkExistingProspSelect" style="flex:1;min-width:0;">
              <option value="">-- Escolha uma Prospecção já cadastrada (${prospDisponiveis.length}) --</option>
              ${prospDisponiveis.map(p => {
                const atualCnt = getContadorNameById(p.contador_id);
                return `<option value="${p.id}">${safeEscape(p.nome_empresa)} (${safeEscape(p.contato)}) • ${fmtBR(p.data_visita)}${atualCnt ? ' [Atual: ' + safeEscape(atualCnt) + ']' : ''}</option>`;
              }).join('')}
            </select>
            <button type="button" class="btn btn-success btn-sm" onclick="vincularProspeccaoExistenteAoContador(${contadorId})">🔗 Vincular</button>
          </div>
        </div>
      </div>
    </div>

    <div class="form-section-card">
      <div class="form-section-title">🎯 LEADS INDICADOS (${leadsInd.length})</div>
      ${leadsInd.length ? leadsInd.map(l => `
        <div class="agenda-item">
          <div>
            <strong>${safeEscape(l.empresa)}</strong> (${safeEscape(l.nome_lead)}) • <span class="badge st-${l.status}">${l.status}</span><br>
            <small style="color:var(--text-secondary)">${safeEscape(l.produto_vendido || l.produto)} • ${fmtMoney(l.valor_fechamento || l.valor_com_perm)}</small>
          </div>
          <div style="display:flex;gap:6px;">
            <button type="button" class="btn btn-outline btn-sm" onclick="closeContadorModal(); openClientProfile(${l.id})">Abrir Ficha</button>
            <button type="button" class="btn btn-danger btn-sm" title="Desvincular deste contador" onclick="desvincularRegistroContador('lead', ${l.id}, ${contadorId})">Desvincular</button>
          </div>
        </div>
      `).join('') : '<small style="color:var(--text-secondary)">Nenhum lead vinculado a este contador.</small>'}
    </div>

    <div class="form-section-card" style="margin-bottom:0;">
      <div class="form-section-title">🚶 PROSPECÇÕES INDICADAS (${prospInd.length})</div>
      ${prospInd.length ? prospInd.map(p => `
        <div class="agenda-item">
          <div>
            <strong>${safeEscape(p.nome_empresa)}</strong> (${safeEscape(p.contato)}) • <small>${fmtBR(p.data_visita)}</small><br>
            <small style="color:var(--text-secondary)">${safeEscape(p.cidade)} • ${safeEscape(p.observacao || '')}</small>
          </div>
          <div style="display:flex;gap:6px;align-items:center;">
            <span class="badge ${p.convertido_lead_id ? 'st-Fechado' : 'st-Negociando'}">${p.convertido_lead_id ? 'Virou Lead' : 'Em Prospecção'}</span>
            <button type="button" class="btn btn-danger btn-sm" title="Desvincular deste contador" onclick="desvincularRegistroContador('prospeccao', ${p.id}, ${contadorId})">Desvincular</button>
          </div>
        </div>
      `).join('') : '<small style="color:var(--text-secondary)">Nenhuma prospecção vinculada a este contador.</small>'}
    </div>
  `;
}

async function vincularLeadExistenteAoContador(contadorId) {
  const leadId = Number(document.getElementById('linkExistingLeadSelect')?.value);
  if (!leadId) return notify('Selecione um lead já cadastrado para vincular.', 'warning');

  const lead = allLeads.find(l => Number(l.id) === leadId);
  const updates = { contador_id: Number(contadorId) };
  if (lead && (!lead.origem || lead.origem === 'Prospecção' || lead.origem === 'Indicação')) {
    updates.origem = 'Contador';
  }

  const { error } = await sbClient.from('leads').update(updates).eq('id', leadId);
  if (error) return notify('Erro ao vincular lead: ' + error.message, 'error');

  notify('Lead vinculado ao contador com sucesso!', 'success');
  await loadData();
  renderContadorIndicacoes(contadorId);
}

async function vincularProspeccaoExistenteAoContador(contadorId) {
  const prospId = Number(document.getElementById('linkExistingProspSelect')?.value);
  if (!prospId) return notify('Selecione uma prospecção já cadastrada para vincular.', 'warning');

  const { error } = await sbClient.from('prospeccoes').update({ contador_id: Number(contadorId) }).eq('id', prospId);
  if (error) return notify('Erro ao vincular prospecção: ' + error.message, 'error');

  notify('Prospecção vinculada ao contador com sucesso!', 'success');
  await loadData();
  renderContadorIndicacoes(contadorId);
}

async function desvincularRegistroContador(tipo, registroId, contadorId) {
  if (!confirm('Deseja desvincular este registro deste contador? (O cadastro não será excluído)')) return;
  const table = tipo === 'lead' ? 'leads' : 'prospeccoes';
  const { error } = await sbClient.from(table).update({ contador_id: null }).eq('id', Number(registroId));
  if (error) return notify('Erro ao desvincular: ' + error.message, 'error');

  notify('Vínculo removido com sucesso.', 'info');
  await loadData();
  renderContadorIndicacoes(contadorId);
}

function openLeadModalWithContador(contadorId) {
  openLeadModal(null, 1);
  document.getElementById('f_origem').value = 'Contador';
  document.getElementById('f_contador_id').value = String(contadorId);
}

function openProspeccaoModalWithContador(contadorId) {
  openProspeccaoModal(null);
  document.getElementById('p_contador_id').value = String(contadorId);
}

async function deleteContador(id) {
  if (!confirm('Deseja excluir este contador? Os leads indicados por ele não serão apagados.')) return;
  const { error } = await sbClient.from('contadores').delete().eq('id', id);
  if (error) return notify('Erro ao excluir contador: ' + error.message, 'error');
  notify('Contador excluído.', 'info');
  await loadContadoresData();
  updateTopMetrics();
}

function exportContadoresCSV() {
  const headers = [
    'Escritorio','Contador','CRC','Telefone','WhatsApp','Email','Cidade','UF',
    'Sistema_Contabil','Nivel_Parceria','Classificacao_Tier','Total_Visitas',
    'Total_Indicacoes','Nao_Convertidas','Vendas_Fechadas','Taxa_Conversao_Pct','Faturamento_Gerado'
  ];
  const rows = allContadores.map(c => {
    const m = getContadorMetrics(c.id);
    return [
      c.escritorio, c.contador_nome, c.crc || '', c.telefone || '', c.whatsapp || '',
      c.email || '', c.cidade || '', c.estado || '', c.sistema_contabil || '',
      c.nivel_parceria || '', m.tier.key, c.visitas.length,
      m.totalIndicacoes, m.naoConvertidas, m.vendasFechadas,
      m.taxaConversao.toFixed(1), m.faturamento.toFixed(2)
    ];
  });
  downloadCSV('contadores_parceiros_crm.csv', headers, rows);
}
