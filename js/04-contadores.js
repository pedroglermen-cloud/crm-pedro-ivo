/* ==========================================================================
   MÓDULO DE CONTADORES, VISITAS, INDICAÇÕES, RANKING, TIER & FICHA 360°
   Versão Gestão Completa:
   - Critérios configuráveis (Ouro / Prata / Bronze) no Supabase + localStorage
   - Dias sem visita (alerta 30d/60d) + Pipeline aberto + Progresso de Tier
   - CRUD completo de visitas (criar, editar, excluir)
   - Filtro de busca instantâneo para vincular leads/prospecções existentes
   - Atalho direto para Mapa & Roteiro
   - Exportação CSV enriquecida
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

function calcDaysSince(dateStr) {
  if (!dateStr) return null;
  const clean = String(dateStr).slice(0, 10);
  const parts = clean.split('-');
  if (parts.length !== 3) return null;
  const d = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
  if (isNaN(d.getTime())) return null;
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const diffMs = today - d;
  return Math.max(0, Math.floor(diffMs / 86400000));
}

function getVisitUrgencyInfo(days) {
  if (days === null || days === undefined) {
    return { label: 'Sem visita', cls: 'danger', text: 'Nunca visitado' };
  }
  if (days >= 60) {
    return { label: `${days}d sem visita`, cls: 'danger', text: `Crítico (${days}d)` };
  }
  if (days >= 30) {
    return { label: `${days}d sem visita`, cls: 'warn', text: `Atenção (${days}d)` };
  }
  if (days === 0) {
    return { label: 'Hoje', cls: 'ok', text: 'Visitado hoje' };
  }
  return { label: `Há ${days}d`, cls: 'ok', text: `Em dia (${days}d)` };
}

function evaluateTierRule(metrics, rule) {
  const okVendas = metrics.vendasFechadas >= Number(rule.minVendas || 0);
  const okFat = metrics.faturamento >= Number(rule.minFaturamento || 0);
  const okInd = metrics.totalIndicacoes >= Number(rule.minIndicacoes || 0);

  if (rule.modo === 'todos') {
    return okVendas && okFat && okInd;
  }
  const checks = [];
  if (Number(rule.minVendas) > 0) checks.push(okVendas);
  if (Number(rule.minFaturamento) > 0) checks.push(okFat);
  if (Number(rule.minIndicacoes) > 0) checks.push(okInd);
  return checks.length > 0 && checks.some(Boolean);
}

function getNextTierProgress(metrics) {
  const cfg = contadorTierConfig || DEFAULT_TIER_CONFIG;
  const current = getContadorTier(metrics);
  if (current.key === 'Ouro') {
    return { isMax: true, target: 'Ouro', pct: 100, summary: 'Nível máximo atingido!' };
  }
  const rule = current.key === 'Bronze' ? cfg.prata : cfg.ouro;
  const target = current.key === 'Bronze' ? 'Prata' : 'Ouro';

  const missingParts = [];
  const pcts = [];

  if (Number(rule.minVendas) > 0) {
    const diff = Math.max(0, Number(rule.minVendas) - metrics.vendasFechadas);
    pcts.push(Math.min(100, (metrics.vendasFechadas / Number(rule.minVendas)) * 100));
    if (diff > 0) missingParts.push(`${diff} venda(s)`);
  }
  if (Number(rule.minFaturamento) > 0) {
    const diff = Math.max(0, Number(rule.minFaturamento) - metrics.faturamento);
    pcts.push(Math.min(100, (metrics.faturamento / Number(rule.minFaturamento)) * 100));
    if (diff > 0) missingParts.push(fmtMoney(diff));
  }
  if (Number(rule.minIndicacoes) > 0) {
    const diff = Math.max(0, Number(rule.minIndicacoes) - metrics.totalIndicacoes);
    pcts.push(Math.min(100, (metrics.totalIndicacoes / Number(rule.minIndicacoes)) * 100));
    if (diff > 0) missingParts.push(`${diff} indicação(ões)`);
  }

  const pct = pcts.length
    ? (rule.modo === 'todos'
        ? pcts.reduce((a, b) => a + b, 0) / pcts.length
        : Math.max(...pcts))
    : 0;

  const connector = rule.modo === 'todos' ? ' e ' : ' ou ';
  const summary = missingParts.length
    ? `Faltam ${missingParts.join(connector)} para ${target}`
    : `Próximo de ${target}`;

  return { isMax: false, target, pct: Math.round(pct), summary };
}

function getContadorTier(metrics) {
  const cfg = contadorTierConfig || DEFAULT_TIER_CONFIG;
  if (evaluateTierRule(metrics, cfg.ouro)) {
    return { key: 'Ouro', label: 'Ouro', icon: '🥇', cls: 'cnt-tier-ouro' };
  }
  if (evaluateTierRule(metrics, cfg.prata)) {
    return { key: 'Prata', label: 'Prata', icon: '🥈', cls: 'cnt-tier-prata' };
  }
  return { key: 'Bronze', label: 'Bronze', icon: '🥉', cls: 'cnt-tier-bronze' };
}

function getContadorMetrics(contadorId) {
  const cid = Number(contadorId);
  const contador = allContadores.find(c => Number(c.id) === cid);
  const leadsCnt = allLeads.filter(l => Number(l.contador_id) === cid);
  const prospCnt = allProspeccoes.filter(p => Number(p.contador_id) === cid);
  const prospPendentes = prospCnt.filter(p => !p.convertido_lead_id);

  const fechCnt = leadsCnt.filter(l => ['Fechado', 'Pós-Venda'].includes(l.status));
  const cancelCnt = leadsCnt.filter(l => l.status === 'Cancelado');
  const leadsPendentes = leadsCnt.filter(l => ['Novo', 'Negociando', 'Proposta'].includes(l.status));

  const totalIndicacoes = prospPendentes.length + leadsCnt.length;
  const naoConvertidas = prospPendentes.length + leadsPendentes.length;
  const vendasFechadas = fechCnt.length;
  const faturamento = fechCnt.reduce((s, l) => s + (Number(l.valor_fechamento) || 0), 0);
  const pipelineAberto = leadsPendentes.reduce((s, l) => {
    const val = Number(l.valor_com_perm) || Number(l.valor_sem_perm) || 0;
    return s + val;
  }, 0);
  const taxaConversao = totalIndicacoes > 0 ? (vendasFechadas / totalIndicacoes) * 100 : 0;

  const lastVisitDate = contador && contador.visitas && contador.visitas.length
    ? contador.visitas[0].data_visita
    : (contador ? contador.ultimo_contato : null);
  const diasSemVisita = calcDaysSince(lastVisitDate);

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
    pipelineAberto,
    taxaConversao,
    lastVisitDate,
    diasSemVisita
  };
  return {
    ...base,
    tier: getContadorTier(base),
    nextTier: getNextTierProgress(base)
  };
}

function renderTierBadge(tier) {
  return `<span class="badge cnt-tier-badge ${tier.cls}">${tier.icon} ${tier.label}</span>`;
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
      case 'visita_asc':
        return (b.metrics.diasSemVisita ?? 9999) - (a.metrics.diasSemVisita ?? 9999);
      case 'nome_asc':
      default:
        return String(a.escritorio || '').localeCompare(String(b.escritorio || ''));
    }
  });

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
      <div class="kpi-card green cyber-glow"><div class="kpi-head"><span class="kpi-title">Vendas / Conversão</span><span>🏆</span></div><div class="kpi-val">${vendasIndicadas.length} <small class="kpi-val-sub">(${convGeral.toFixed(1)}%)</small></div><div class="kpi-sub">Taxa global de parceiros</div></div>
      <div class="kpi-card amber cyber-glow"><div class="kpi-head"><span class="kpi-title">Receita Gerada</span><span>💰</span></div><div class="kpi-val">${fmtMoney(fatIndicado)}</div><div class="kpi-sub">Faturamento vindo de parceiros</div></div>
    `;
  }

  const rankingEl = document.getElementById('contadoresRankingBox');
  if (rankingEl) {
    const top3 = rankingVendas.slice(0, 3);
    if (!top3.length) {
      rankingEl.innerHTML = '<small class="text-sec">Cadastre contadores e vincule indicações para visualizar o ranking.</small>';
    } else {
      const medals = ['🥇 1º', '🥈 2º', '🥉 3º'];
      rankingEl.innerHTML = `<div class="grid-3 cnt-podium-grid">` + top3.map((c, idx) => {
        const urg = getVisitUrgencyInfo(c.metrics.diasSemVisita);
        return `
          <div class="card cnt-podium-card" onclick="openContadorProfile(${c.id})">
            <div class="cnt-podium-top">
              <strong class="cnt-podium-rank">${medals[idx]} Lugar</strong>
              ${renderTierBadge(c.metrics.tier)}
            </div>
            <div class="cnt-podium-name">${safeEscape(c.escritorio)}</div>
            <div class="cnt-podium-owner">👤 ${safeEscape(c.contador_nome)}</div>
            <div class="cnt-podium-stats">
              <span><strong>${c.metrics.vendasFechadas}</strong> venda(s) • ${c.metrics.taxaConversao.toFixed(0)}%</span>
              <strong class="text-success">${fmtMoney(c.metrics.faturamento)}</strong>
            </div>
            <div class="cnt-podium-meta">
              <span class="urgency-pill ${urg.cls}">${urg.label}</span>
              <small class="text-sec">${safeEscape(c.metrics.nextTier.summary)}</small>
            </div>
          </div>
        `;
      }).join('') + `</div>`;
    }
  }

  const indEl = document.getElementById('contadoresCountIndicator');
  if (indEl) indEl.textContent = `${filtered.length} escritório(s) exibido(s)`;

  const tbody = document.getElementById('contadoresTableBody');
  if (!tbody) return;

  tbody.innerHTML = filtered.length ? filtered.map(c => {
    const m = c.metrics;
    const pos = rankMap[c.id];
    const ultimaVisita = m.lastVisitDate ? fmtBR(m.lastVisitDate) : 'Sem visita';
    const urg = getVisitUrgencyInfo(m.diasSemVisita);

    const badgeClass = c.nivel_parceria === 'Estratégico' ? 'st-Fechado'
      : c.nivel_parceria === 'Ativo' ? 'st-Novo'
      : c.nivel_parceria === 'Em Prospecção' ? 'st-Negociando' : 'st-Cancelado';

    const rowClass = c.nivel_parceria === 'Estratégico' ? 'cnt-row-estrategico'
      : c.nivel_parceria === 'Ativo' ? 'cnt-row-ativo'
      : c.nivel_parceria === 'Em Prospecção' ? 'cnt-row-prosp' : '';

    return `
      <tr class="${rowClass} cnt-clickable-row" onclick="openContadorProfile(${c.id})">
        <td>
          <div class="lead-client-cell">
            <div class="lead-avatar">${getInitials(c.escritorio)}</div>
            <div>
              <strong>#${pos} ${safeEscape(c.escritorio)}</strong><br>
              <small class="text-sec">👤 ${safeEscape(c.contador_nome)} ${c.crc ? '• CRC: ' + safeEscape(c.crc) : ''}</small>
            </div>
          </div>
        </td>
        <td><strong>${safeEscape(c.telefone || '—')}</strong><br><small class="text-sec">📍 ${safeEscape(c.cidade || '—')}/${safeEscape(c.estado || '')}</small></td>
        <td>${renderTierBadge(m.tier)}<br><span class="badge ${badgeClass} cnt-parceria-badge">${safeEscape(c.nivel_parceria)}</span></td>
        <td>
          <strong>${ultimaVisita}</strong><br>
          <span class="urgency-pill ${urg.cls}" title="${urg.text}">${urg.label}</span>
        </td>
        <td>
          <span class="tag-pill">${m.totalIndicacoes} Total</span>
          <span class="tag-pill cnt-pend-pill">${m.naoConvertidas} Pendente(s)</span>
        </td>
        <td>
          <strong class="text-cyan">${m.taxaConversao.toFixed(1)}%</strong>
          <div class="cnt-conv-track">
            <div class="cnt-conv-fill" style="width:${Math.min(100, m.taxaConversao)}%;"></div>
          </div>
        </td>
        <td>
          <strong class="text-success">${m.vendasFechadas} venda(s)</strong><br>
          <small class="text-sec">${fmtMoney(m.faturamento)}</small>
        </td>
        <td class="cnt-actions-cell" onclick="event.stopPropagation()">
          <button type="button" class="btn btn-primary btn-sm" title="Abrir Ficha 360°" onclick="openContadorProfile(${c.id})">👁️ 360°</button>
          <button type="button" class="btn btn-outline btn-sm" title="Registrar Visita" onclick="openContadorModal(${c.id}, 2)">📍 Visita</button>
          <button type="button" class="btn btn-outline btn-sm" title="Ver no Mapa & Roteiro" onclick="verContadorNoMapa(${c.id})">🗺️</button>
          <button type="button" class="btn btn-success btn-sm" title="WhatsApp" onclick="openWhatsApp('${safeEscape(c.whatsapp || c.telefone)}','${safeEscape(c.contador_nome)}')">💬</button>
          <button type="button" class="btn btn-danger btn-sm" title="Excluir" onclick="deleteContador(${c.id})">🗑️</button>
        </td>
      </tr>
    `;
  }).join('') : '<tr><td colspan="8" class="cnt-empty-cell">Nenhum contador cadastrado.</td></tr>';
}

function verContadorNoMapa(contadorId) {
  const c = allContadores.find(x => Number(x.id) === Number(contadorId));
  if (!c) return;
  if (typeof switchViewByName === 'function') {
    switchViewByName('mapa');
  }
  const citySel = document.getElementById('mapaCidadeFilter');
  if (citySel && c.cidade) {
    const matchOpt = Array.from(citySel.options).find(o => o.value.toLowerCase() === c.cidade.toLowerCase());
    if (matchOpt) citySel.value = matchOpt.value;
  }
  const chkCnt = document.getElementById('mapaCat_CONTADOR');
  if (chkCnt) chkCnt.checked = true;
  if (typeof renderMapaComercial === 'function') {
    setTimeout(() => renderMapaComercial(), 120);
  }
  notify(`Mapa focado em contadores${c.cidade ? ' — ' + c.cidade : ''}.`, 'info');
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
  const urg = getVisitUrgencyInfo(m.diasSemVisita);

  document.getElementById('cntProfileTitle').innerHTML = `🧮 ${safeEscape(c.escritorio)} — ${renderTierBadge(m.tier)}`;
  document.getElementById('btnCntProfileWhats').onclick = () => openWhatsApp(c.whatsapp || c.telefone, c.contador_nome);
  document.getElementById('btnCntProfileVisita').onclick = () => { closeContadorProfile(); openContadorModal(c.id, 2); };
  document.getElementById('btnCntProfileEdit').onclick = () => { closeContadorProfile(); openContadorModal(c.id, 1); };
  const btnMap = document.getElementById('btnCntProfileMapa');
  if (btnMap) btnMap.onclick = () => { closeContadorProfile(); verContadorNoMapa(c.id); };

  const timelineEvents = [];
  (c.visitas || []).forEach(v => {
    timelineEvents.push({
      data: v.data_visita || '',
      icone: '📍',
      titulo: `${safeEscape(v.tipo)} (Relacionamento)`,
      desc: safeEscape(v.resumo) + (v.proxima_acao ? `<br><small class="text-sec">➡️ Próx.: <strong>${safeEscape(v.proxima_acao)}</strong></small>` : ''),
      cor: 'var(--bema-cyan-bright)'
    });
  });
  m.prospCnt.forEach(p => {
    timelineEvents.push({
      data: p.data_visita || '',
      icone: '🚶',
      titulo: `Prospecção Indicada: ${safeEscape(p.nome_empresa)}`,
      desc: `${safeEscape(p.contato || '')} • ${p.convertido_lead_id ? '<strong class="text-success">Virou Lead</strong>' : '<strong class="text-warn">Aguardando conversão</strong>'}`,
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
        desc: `Valor fechado: <strong class="text-success">${fmtMoney(l.valor_fechamento || 0)}</strong>`,
        cor: 'var(--success)'
      });
    }
  });

  timelineEvents.sort((a, b) => String(b.data || '').localeCompare(String(a.data || '')));

  document.getElementById('cntProfileBody').innerHTML = `
    <div class="cnt-profile-kpis">
      <div class="kpi-card green">
        <div class="kpi-head"><span class="kpi-title">Vendas Efetivadas</span><span class="cnt-kpi-ico green">🏆</span></div>
        <div class="kpi-val">${m.vendasFechadas}</div>
        <div class="kpi-sub">${fmtMoney(m.faturamento)}</div>
      </div>

      <div class="kpi-card cyber-glow">
        <div class="kpi-head"><span class="kpi-title">Pipeline Aberto</span><span class="cnt-kpi-ico cyan">💼</span></div>
        <div class="kpi-val">${fmtMoney(m.pipelineAberto)}</div>
        <div class="kpi-sub">${m.leadsPendentes.length} lead(s) em negociação</div>
      </div>

      <div class="kpi-card amber">
        <div class="kpi-head"><span class="kpi-title">Conversão</span><span class="cnt-kpi-ico amber">🎯</span></div>
        <div class="kpi-val">${m.taxaConversao.toFixed(1)}%</div>
        <div class="kpi-sub">${m.vendasFechadas} de ${m.totalIndicacoes} indicação(ões)</div>
        <div class="cnt-conv-track cnt-conv-track-full">
          <div class="cnt-conv-fill" style="width:${Math.min(100, m.taxaConversao)}%;"></div>
        </div>
      </div>

      <div class="kpi-card purple">
        <div class="kpi-head"><span class="kpi-title">Relacionamento</span><span class="cnt-kpi-ico purple">📍</span></div>
        <div class="kpi-val cnt-kpi-val-sm">${m.lastVisitDate ? fmtBR(m.lastVisitDate) : '—'}</div>
        <div class="kpi-sub"><span class="urgency-pill ${urg.cls}">${urg.label}</span></div>
      </div>
    </div>

    <div class="cnt-tier-progress-box">
      <div class="cnt-tier-progress-head">
        <span><strong>Progresso de Classificação:</strong> ${m.tier.icon} ${m.tier.label}</span>
        <span>${safeEscape(m.nextTier.summary)} (${m.nextTier.pct}%)</span>
      </div>
      <div class="cnt-conv-track cnt-conv-track-full">
        <div class="cnt-conv-fill" style="width:${Math.min(100, m.nextTier.pct)}%;"></div>
      </div>
    </div>

    <div class="cnt-profile-quickbar">
      <button type="button" class="btn btn-navy btn-sm" onclick="closeContadorProfile(); openProspeccaoModalWithContador(${c.id})">🚶 + Nova Prospecção</button>
      <button type="button" class="btn btn-primary btn-sm" onclick="closeContadorProfile(); openLeadModalWithContador(${c.id})">👥 + Novo Lead</button>
      <button type="button" class="btn btn-outline btn-sm" onclick="closeContadorProfile(); openContadorModal(${c.id}, 3)">🔗 Gerenciar Vínculos</button>
    </div>

    <div class="grid-2 cnt-profile-grid">
      <div class="form-section-card cnt-no-mb">
        <div class="form-section-title">🏢 Dados do Escritório</div>
        <div class="cnt-info-list">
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

      <div class="form-section-card cnt-no-mb">
        <div class="form-section-title">⏳ Indicações Pendentes (${m.naoConvertidas})</div>
        <div class="cnt-scroll-box">
          ${m.leadsPendentes.map(l => `
            <div class="agenda-item cnt-agenda-compact">
              <div><strong>${safeEscape(l.empresa)}</strong><br><small class="text-sec">Lead • <span class="badge st-${l.status}">${l.status}</span></small></div>
              <button type="button" class="btn btn-outline btn-sm" onclick="closeContadorProfile(); openClientProfile(${l.id})">Abrir</button>
            </div>
          `).join('')}
          ${m.prospPendentes.map(p => `
            <div class="agenda-item cnt-agenda-compact">
              <div><strong>${safeEscape(p.nome_empresa)}</strong><br><small class="text-sec">Prospecção • ${fmtBR(p.data_visita)}</small></div>
              <span class="badge st-Negociando">Pendente</span>
            </div>
          `).join('')}
          ${(!m.leadsPendentes.length && !m.prospPendentes.length) ? '<div class="cnt-empty-state"><div class="cnt-empty-ico">📋</div><small>Nenhuma indicação pendente no momento.</small></div>' : ''}
        </div>
      </div>
    </div>

    <div class="form-section-card cnt-no-mb">
      <div class="form-section-title">🕒 Histórico Completo de Relacionamento (${timelineEvents.length})</div>
      <div class="cnt-scroll-box">
        ${timelineEvents.length ? `<div class="timeline-list">` + timelineEvents.map(ev => `
          <div class="timeline-node cnt-timeline-item">
            <div class="cnt-timeline-head">
              <strong style="color:${ev.cor};">${ev.icone} ${ev.titulo}</strong>
              <small class="text-sec">${ev.data ? fmtBR(ev.data) : '—'}</small>
            </div>
            <div class="cnt-timeline-desc">${ev.desc}</div>
          </div>
        `).join('') + `</div>` : '<small class="text-sec">Nenhum evento registrado para este contador ainda.</small>'}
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
  document.getElementById('cntIndicacoesList').innerHTML = '<small class="text-sec">Salve o contador para visualizar indicações vinculadas.</small>';
  cancelEditContadorVisita();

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
  cancelEditContadorVisita();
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

/* ================= CRUD DE VISITAS DO CONTADOR ================= */
function renderContadorVisitasList(contador) {
  const list = contador.visitas || [];
  document.getElementById('cntVisitasTimeline').innerHTML = list.length
    ? `<div class="timeline-list">` + list.map(v => `
        <div class="timeline-node">
          <div class="cnt-timeline-head">
            <strong class="text-cyan">${safeEscape(v.tipo)}</strong>
            <div class="cnt-visita-actions">
              <small class="text-sec">${fmtBR(v.data_visita)}</small>
              <button type="button" class="btn btn-outline btn-sm" title="Editar visita" onclick="editContadorVisita(${contador.id}, ${v.id})">✏️</button>
              <button type="button" class="btn btn-danger btn-sm" title="Excluir visita" onclick="deleteContadorVisita(${contador.id}, ${v.id})">🗑️</button>
            </div>
          </div>
          <div class="cnt-timeline-desc">${safeEscape(v.resumo)}</div>
          ${v.proxima_acao ? `<small class="text-sec">➡️ Próx.: <strong>${safeEscape(v.proxima_acao)}</strong></small>` : ''}
        </div>
      `).join('') + `</div>`
    : '<small class="text-sec">Nenhuma visita registrada para este escritório ainda.</small>';
}

function editContadorVisita(contadorId, visitaId) {
  const c = allContadores.find(x => Number(x.id) === Number(contadorId));
  if (!c) return;
  const v = (c.visitas || []).find(item => Number(item.id) === Number(visitaId));
  if (!v) return;

  const editIdEl = document.getElementById('cv_edit_id');
  if (editIdEl) editIdEl.value = String(v.id);
  document.getElementById('cv_data').value = v.data_visita || todayStr();
  document.getElementById('cv_tipo').value = v.tipo || 'Visita Presencial';
  document.getElementById('cv_prox').value = v.proxima_acao || '';
  document.getElementById('cv_resumo').value = v.resumo || '';

  const btnSave = document.getElementById('btnSaveCntVisita');
  if (btnSave) btnSave.textContent = '💾 Atualizar Visita';
  const btnCancel = document.getElementById('btnCancelEditCntVisita');
  if (btnCancel) btnCancel.style.display = 'inline-flex';
}

function cancelEditContadorVisita() {
  const editIdEl = document.getElementById('cv_edit_id');
  if (editIdEl) editIdEl.value = '';
  const dataEl = document.getElementById('cv_data');
  if (dataEl) dataEl.value = todayStr();
  const proxEl = document.getElementById('cv_prox');
  if (proxEl) proxEl.value = '';
  const resEl = document.getElementById('cv_resumo');
  if (resEl) resEl.value = '';
  const btnSave = document.getElementById('btnSaveCntVisita');
  if (btnSave) btnSave.textContent = '+ Registrar Visita';
  const btnCancel = document.getElementById('btnCancelEditCntVisita');
  if (btnCancel) btnCancel.style.display = 'none';
}

async function addContadorVisita() {
  const contadorId = Number(document.getElementById('contadorId').value);
  const editId = Number(document.getElementById('cv_edit_id')?.value || 0);
  const resumo = document.getElementById('cv_resumo').value.trim();
  const dataVisita = document.getElementById('cv_data').value || todayStr();
  if (!contadorId || !resumo) return notify('Preencha o resumo da visita.', 'warning');

  const payload = {
    data_visita: dataVisita,
    tipo: document.getElementById('cv_tipo').value,
    resumo,
    proxima_acao: document.getElementById('cv_prox').value.trim() || null
  };

  if (editId > 0) {
    const { error } = await sbClient.from('contadores_visitas').update(payload).eq('id', editId);
    if (error) return notify('Erro ao atualizar visita: ' + error.message, 'error');
    notify('Visita atualizada com sucesso!', 'success');
  } else {
    const { error } = await sbClient.from('contadores_visitas').insert({
      contador_id: contadorId,
      user_id: currentUser.id,
      ...payload
    });
    if (error) return notify('Erro ao salvar visita: ' + error.message, 'error');
    notify('Visita registrada no histórico do contador!', 'success');
  }

  await syncContadorUltimoContato(contadorId);
  cancelEditContadorVisita();
  await loadContadoresData();
  const updated = allContadores.find(x => Number(x.id) === contadorId);
  if (updated) renderContadorVisitasList(updated);
}

async function deleteContadorVisita(contadorId, visitaId) {
  if (!confirm('Deseja excluir este registro de visita?')) return;
  const { error } = await sbClient.from('contadores_visitas').delete().eq('id', Number(visitaId));
  if (error) return notify('Erro ao excluir visita: ' + error.message, 'error');

  notify('Visita excluída.', 'info');
  await loadContadoresData();
  await syncContadorUltimoContato(Number(contadorId));
  await loadContadoresData();
  const updated = allContadores.find(x => Number(x.id) === Number(contadorId));
  if (updated) renderContadorVisitasList(updated);
}

async function syncContadorUltimoContato(contadorId) {
  const { data } = await sbClient
    .from('contadores_visitas')
    .select('data_visita')
    .eq('contador_id', Number(contadorId))
    .order('data_visita', { ascending: false })
    .limit(1);
  const latest = data && data.length ? data[0].data_visita : null;
  await sbClient.from('contadores').update({ ultimo_contato: latest }).eq('id', Number(contadorId));
}

/* ================= INDICAÇÕES VINCULADAS (COM BUSCA NOS SELECTS) ================= */
function filterSelectOptions(inputEl, selectId) {
  const q = (inputEl.value || '').trim().toLowerCase();
  const sel = document.getElementById(selectId);
  if (!sel) return;
  Array.from(sel.options).forEach((opt, idx) => {
    if (idx === 0) {
      opt.hidden = false;
      return;
    }
    const match = !q || opt.textContent.toLowerCase().includes(q);
    opt.hidden = !match;
  });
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
    <div class="cnt-ind-topbar">
      <button type="button" class="btn btn-navy btn-sm" onclick="closeContadorModal(); openProspeccaoModalWithContador(${contadorId})">🚶 + Nova Prospecção deste Contador</button>
      <button type="button" class="btn btn-primary btn-sm" onclick="closeContadorModal(); openLeadModalWithContador(${contadorId})">👥 + Novo Lead deste Contador</button>
    </div>

    <div class="form-section-card">
      <div class="form-section-title">🔗 Vincular Lead ou Prospecção Já Cadastrada a Este Contador</div>
      <div class="cnt-link-grid">
        <div class="form-group">
          <label>Selecionar Lead Existente</label>
          <input type="text" placeholder="🔍 Filtrar lead por nome ou empresa..." oninput="filterSelectOptions(this, 'linkExistingLeadSelect')">
          <div class="cnt-link-row">
            <select id="linkExistingLeadSelect">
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
          <input type="text" placeholder="🔍 Filtrar prospecção por empresa ou contato..." oninput="filterSelectOptions(this, 'linkExistingProspSelect')">
          <div class="cnt-link-row">
            <select id="linkExistingProspSelect">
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
            <small class="text-sec">${safeEscape(l.produto_vendido || l.produto)} • ${fmtMoney(l.valor_fechamento || l.valor_com_perm)}</small>
          </div>
          <div class="cnt-visita-actions">
            <button type="button" class="btn btn-outline btn-sm" onclick="closeContadorModal(); openClientProfile(${l.id})">Abrir Ficha</button>
            <button type="button" class="btn btn-danger btn-sm" title="Desvincular deste contador" onclick="desvincularRegistroContador('lead', ${l.id}, ${contadorId})">Desvincular</button>
          </div>
        </div>
      `).join('') : '<small class="text-sec">Nenhum lead vinculado a este contador.</small>'}
    </div>

    <div class="form-section-card cnt-no-mb">
      <div class="form-section-title">🚶 PROSPECÇÕES INDICADAS (${prospInd.length})</div>
      ${prospInd.length ? prospInd.map(p => `
        <div class="agenda-item">
          <div>
            <strong>${safeEscape(p.nome_empresa)}</strong> (${safeEscape(p.contato)}) • <small>${fmtBR(p.data_visita)}</small><br>
            <small class="text-sec">${safeEscape(p.cidade)} • ${safeEscape(p.observacao || '')}</small>
          </div>
          <div class="cnt-visita-actions">
            <span class="badge ${p.convertido_lead_id ? 'st-Fechado' : 'st-Negociando'}">${p.convertido_lead_id ? 'Virou Lead' : 'Em Prospecção'}</span>
            <button type="button" class="btn btn-danger btn-sm" title="Desvincular deste contador" onclick="desvincularRegistroContador('prospeccao', ${p.id}, ${contadorId})">Desvincular</button>
          </div>
        </div>
      `).join('') : '<small class="text-sec">Nenhuma prospecção vinculada a este contador.</small>'}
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
  const { error } = await sbClient.from('contadores').delete().eq('id', Number(id));
  if (error) return notify('Erro ao excluir contador: ' + error.message, 'error');
  notify('Contador excluído.', 'info');
  await loadContadoresData();
  updateTopMetrics();
}

function exportContadoresCSV() {
  const headers = [
    'Escritorio','Contador','CRC','Telefone','WhatsApp','Email','Cidade','UF',
    'Sistema_Contabil','Nivel_Parceria','Classificacao_Tier','Total_Visitas','Dias_Sem_Visita',
    'Total_Indicacoes','Nao_Convertidas','Pipeline_Aberto','Vendas_Fechadas','Taxa_Conversao_Pct','Faturamento_Gerado'
  ];
  const rows = allContadores.map(c => {
    const m = getContadorMetrics(c.id);
    return [
      c.escritorio, c.contador_nome, c.crc || '', c.telefone || '', c.whatsapp || '',
      c.email || '', c.cidade || '', c.estado || '', c.sistema_contabil || '',
      c.nivel_parceria || '', m.tier.key, (c.visitas || []).length,
      m.diasSemVisita === null ? 'N/A' : m.diasSemVisita,
      m.totalIndicacoes, m.naoConvertidas, m.pipelineAberto.toFixed(2),
      m.vendasFechadas, m.taxaConversao.toFixed(1), m.faturamento.toFixed(2)
    ];
  });
  downloadCSV('contadores_parceiros_crm.csv', headers, rows);
}
/* ================= IMPRESSÃO INTELIGENTE DE CONTADORES ================= */
function getFilteredContadoresForPrint() {
  const q = (document.getElementById('ccp_busca')?.value || '').trim().toLowerCase();
  const qDigits = typeof normalizeSearchDigits === 'function' ? normalizeSearchDigits(q) : q.replace(/\D/g, '');
  const cidade = (document.getElementById('ccp_cidade')?.value || '').trim().toLowerCase();
  const tier = document.getElementById('ccp_tier')?.value || '';
  const nivel = document.getElementById('ccp_nivel')?.value || '';
  const visita = document.getElementById('ccp_visita')?.value || '';
  const minInd = Number(document.getElementById('ccp_min_ind')?.value || 0);
  const ordem = document.getElementById('ccp_ordem')?.value || 'vendas_desc';

  const enriched = (Array.isArray(allContadores) ? allContadores : []).map(c => ({
    ...c,
    metrics: getContadorMetrics(c.id)
  }));

  const filtered = enriched.filter(c => {
    const m = c.metrics;
    if (cidade && !String(c.cidade || '').toLowerCase().includes(cidade)) return false;
    if (tier && m.tier.key !== tier) return false;
    if (nivel && c.nivel_parceria !== nivel) return false;
    if (minInd > 0 && m.totalIndicacoes < minInd) return false;

    if (visita === 'sem_visita' && m.diasSemVisita !== null) return false;
    if (visita === 'critico' && (m.diasSemVisita === null || m.diasSemVisita < 60)) return false;
    if (visita === 'atencao' && (m.diasSemVisita === null || m.diasSemVisita < 30)) return false;

    if (q) {
      const textMatch = [c.escritorio, c.contador_nome, c.crc, c.cidade, c.sistema_contabil, c.observacoes]
        .some(v => String(v || '').toLowerCase().includes(q));
      const phoneMatch = qDigits.length >= 2 && (typeof normalizeSearchDigits === 'function'
        ? normalizeSearchDigits(c.telefone).includes(qDigits)
        : String(c.telefone || '').replace(/\D/g, '').includes(qDigits));
      if (!textMatch && !phoneMatch) return false;
    }
    return true;
  });

  filtered.sort((a, b) => {
    switch (ordem) {
      case 'fat_desc': return b.metrics.faturamento - a.metrics.faturamento;
      case 'conv_desc': return (b.metrics.taxaConversao - a.metrics.taxaConversao) || (b.metrics.vendasFechadas - a.metrics.vendasFechadas);
      case 'pend_desc': return b.metrics.naoConvertidas - a.metrics.naoConvertidas;
      case 'visita_asc': return (b.metrics.diasSemVisita ?? 9999) - (a.metrics.diasSemVisita ?? 9999);
      case 'nome_asc': return String(a.escritorio || '').localeCompare(String(b.escritorio || ''));
      case 'vendas_desc':
      default:
        return (b.metrics.vendasFechadas - a.metrics.vendasFechadas) || (b.metrics.faturamento - a.metrics.faturamento);
    }
  });

  return filtered;
}

function updateContadoresPrintPreview() {
  const box = document.getElementById('cp_cnt_preview_count');
  if (!box) return;
  const list = getFilteredContadoresForPrint();
  const totalVendas = list.reduce((s, c) => s + c.metrics.vendasFechadas, 0);
  const totalFat = list.reduce((s, c) => s + c.metrics.faturamento, 0);
  const totalPend = list.reduce((s, c) => s + c.metrics.naoConvertidas, 0);
  box.textContent = `${list.length} escritório(s) • ${totalVendas} venda(s) • ${totalPend} pendente(s) • Receita: ${fmtMoney(totalFat)}`;
}

function openContadoresPrintModal() {
  const modal = document.getElementById('contadoresPrintModal');
  if (!modal) return triggerDefaultPrint();
  const buscaMain = document.getElementById('cntBusca')?.value || '';
  const cidadeMain = document.getElementById('cntCidade')?.value || '';
  const tierMain = document.getElementById('cntTierFilter')?.value || '';
  const nivelMain = document.getElementById('cntNivel')?.value || '';
  if (document.getElementById('ccp_busca')) document.getElementById('ccp_busca').value = buscaMain;
  if (document.getElementById('ccp_cidade')) document.getElementById('ccp_cidade').value = cidadeMain;
  if (document.getElementById('ccp_tier')) document.getElementById('ccp_tier').value = tierMain;
  if (document.getElementById('ccp_nivel')) document.getElementById('ccp_nivel').value = nivelMain;
  updateContadoresPrintPreview();
  modal.classList.add('open');
}

function closeContadoresPrintModal() {
  document.getElementById('contadoresPrintModal')?.classList.remove('open');
}

function resetContadoresPrintFilters() {
  ['ccp_busca', 'ccp_cidade'].forEach(id => { const el = document.getElementById(id); if (el) el.value = ''; });
  ['ccp_tier', 'ccp_nivel', 'ccp_visita'].forEach(id => { const el = document.getElementById(id); if (el) el.value = ''; });
  if (document.getElementById('ccp_ordem')) document.getElementById('ccp_ordem').value = 'vendas_desc';
  if (document.getElementById('ccp_min_ind')) document.getElementById('ccp_min_ind').value = '0';
  if (document.getElementById('ccp_layout')) document.getElementById('ccp_layout').value = 'tabela';
  ['ccp_kpis', 'ccp_top3', 'ccp_obs'].forEach(id => { const el = document.getElementById(id); if (el) el.checked = true; });
  updateContadoresPrintPreview();
}

function executeContadoresPrintReport() {
  const sheet = document.getElementById('printOnlySheet');
  if (!sheet) return window.print();

  const list = getFilteredContadoresForPrint();
  const layout = document.getElementById('ccp_layout')?.value || 'tabela';
  const showKpis = !!document.getElementById('ccp_kpis')?.checked;
  const showTop3 = !!document.getElementById('ccp_top3')?.checked;
  const showObs = !!document.getElementById('ccp_obs')?.checked;

  const totalInd = list.reduce((s, c) => s + c.metrics.totalIndicacoes, 0);
  const totalPend = list.reduce((s, c) => s + c.metrics.naoConvertidas, 0);
  const totalVendas = list.reduce((s, c) => s + c.metrics.vendasFechadas, 0);
  const totalFat = list.reduce((s, c) => s + c.metrics.faturamento, 0);
  const convMedia = totalInd > 0 ? (totalVendas / totalInd) * 100 : 0;

  const activeFilters = [
    document.getElementById('ccp_cidade')?.value && `Cidade: ${document.getElementById('ccp_cidade').value}`,
    document.getElementById('ccp_tier')?.value && `Tier: ${document.getElementById('ccp_tier').value}`,
    document.getElementById('ccp_nivel')?.value && `Parceria: ${document.getElementById('ccp_nivel').value}`,
    document.getElementById('ccp_visita')?.value && `Visita: ${document.getElementById('ccp_visita').value}`,
    Number(document.getElementById('ccp_min_ind')?.value || 0) > 0 && `Mín. ${document.getElementById('ccp_min_ind').value} indicações`
  ].filter(Boolean);

  const hojeBR = new Date().toLocaleDateString('pt-BR');

  const kpisHtml = showKpis ? `
    <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:8px;margin-bottom:10px;font-size:9pt;">
      <div style="border:1px solid #94A3B8;padding:6px 8px;background:#F8FAFC;"><strong>Escritórios:</strong> ${list.length}</div>
      <div style="border:1px solid #94A3B8;padding:6px 8px;background:#F8FAFC;"><strong>Indicações / Pend.:</strong> ${totalInd} / ${totalPend}</div>
      <div style="border:1px solid #94A3B8;padding:6px 8px;background:#F8FAFC;"><strong>Vendas (Conv.):</strong> ${totalVendas} (${convMedia.toFixed(1)}%)</div>
      <div style="border:1px solid #94A3B8;padding:6px 8px;background:#F8FAFC;"><strong>Receita Gerada:</strong> ${fmtMoney(totalFat)}</div>
    </div>
  ` : '';

  const top3Html = (showTop3 && list.length) ? `
    <div class="print-sheet-section-title">Top 3 no Recorte Selecionado</div>
    <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin-bottom:10px;font-size:8.5pt;">
      ${list.slice(0, 3).map((c, i) => `
        <div style="border:1px solid #94A3B8;padding:6px 8px;background:#FFFFFF;">
          <strong>#${i + 1} ${safeEscape(c.escritorio)}</strong> (${safeEscape(c.metrics.tier.key)})<br>
          ${safeEscape(c.contador_nome)} • ${c.metrics.vendasFechadas} venda(s) • ${fmtMoney(c.metrics.faturamento)}
        </div>
      `).join('')}
    </div>
  ` : '';

  let bodyHtml = '';
  if (layout === 'cards') {
    bodyHtml = `
      <div style="display:grid;grid-template-columns:repeat(2,1fr);gap:8px;">
        ${list.map((c, idx) => {
          const m = c.metrics;
          const urg = getVisitUrgencyInfo(m.diasSemVisita);
          return `
            <div style="border:1px solid #64748B;padding:8px 10px;font-size:8.5pt;background:#FFFFFF;break-inside:avoid;">
              <div style="display:flex;justify-content:space-between;font-weight:800;">
                <span>#${idx + 1} ${safeEscape(c.escritorio)}</span>
                <span>${m.tier.icon} ${safeEscape(m.tier.key)}</span>
              </div>
              <div style="color:#334155;margin:2px 0;">${safeEscape(c.contador_nome)} • ${safeEscape(c.telefone || '—')} • ${safeEscape(c.cidade || '—')}/${safeEscape(c.estado || '')}</div>
              <div style="margin-top:4px;">
                Indicações: <strong>${m.totalIndicacoes}</strong> (${m.naoConvertidas} pend.) •
                Vendas: <strong>${m.vendasFechadas}</strong> (${m.taxaConversao.toFixed(1)}%) •
                Receita: <strong>${fmtMoney(m.faturamento)}</strong>
              </div>
              ${showObs ? `<div style="margin-top:4px;color:#475569;">Visita: ${m.lastVisitDate ? fmtBR(m.lastVisitDate) : 'Sem visita'} (${urg.label})${c.observacoes ? ' • ' + safeEscape(c.observacoes) : ''}</div>` : ''}
            </div>
          `;
        }).join('')}
      </div>
    `;
  } else {
    bodyHtml = `
      <table class="print-sheet-table">
        <thead>
          <tr>
            <th>#</th>
            <th>Escritório / Contador</th>
            <th>Telefone / Cidade</th>
            <th>Tier / Parceria</th>
            <th class="num-right">Ind. (Pend.)</th>
            <th class="num-right">Conv.</th>
            <th class="num-right">Vendas</th>
            <th class="num-right">Receita</th>
            ${showObs ? '<th>Última Visita / Obs.</th>' : ''}
          </tr>
        </thead>
        <tbody>
          ${list.length ? list.map((c, idx) => {
            const m = c.metrics;
            const urg = getVisitUrgencyInfo(m.diasSemVisita);
            return `
              <tr>
                <td>${idx + 1}</td>
                <td><strong>${safeEscape(c.escritorio)}</strong><br><span style="color:#475569;">${safeEscape(c.contador_nome)}${c.crc ? ' • CRC ' + safeEscape(c.crc) : ''}</span></td>
                <td>${safeEscape(c.telefone || '—')}<br><span style="color:#475569;">${safeEscape(c.cidade || '—')}/${safeEscape(c.estado || '')}</span></td>
                <td>${m.tier.icon} ${safeEscape(m.tier.key)}<br><span style="color:#475569;">${safeEscape(c.nivel_parceria || '—')}</span></td>
                <td class="num-right">${m.totalIndicacoes} (${m.naoConvertidas})</td>
                <td class="num-right">${m.taxaConversao.toFixed(1)}%</td>
                <td class="num-right">${m.vendasFechadas}</td>
                <td class="num-right">${fmtMoney(m.faturamento)}</td>
                ${showObs ? `<td>${m.lastVisitDate ? fmtBR(m.lastVisitDate) : 'Sem visita'} (${urg.label})${c.observacoes ? '<br><span style="color:#475569;">' + safeEscape(c.observacoes) + '</span>' : ''}</td>` : ''}
              </tr>
            `;
          }).join('') : `<tr><td colspan="${showObs ? 9 : 8}" style="text-align:center;padding:12px;">Nenhum contador encontrado para os filtros selecionados.</td></tr>`}
        </tbody>
        <tfoot>
          <tr>
            <td colspan="4">TOTAL (${list.length} escritório(s))</td>
            <td class="num-right">${totalInd} (${totalPend})</td>
            <td class="num-right">${convMedia.toFixed(1)}%</td>
            <td class="num-right">${totalVendas}</td>
            <td class="num-right">${fmtMoney(totalFat)}</td>
            ${showObs ? '<td>—</td>' : ''}
          </tr>
        </tfoot>
      </table>
    `;
  }

  sheet.innerHTML = `
    <div class="print-sheet-header">
      <div>
        <h1>CONTADORES PARCEIROS — RELATÓRIO GERENCIAL</h1>
        <p>${activeFilters.length ? 'Filtros: ' + safeEscape(activeFilters.join(' • ')) : 'Filtros: Todos os escritórios cadastrados'}</p>
      </div>
      <div class="print-sheet-meta">
        <strong>BemaSoft Automação Comercial</strong><br>
        Emitido em ${hojeBR}
      </div>
    </div>
    ${kpisHtml}
    ${top3Html}
    ${bodyHtml}
  `;

  closeContadoresPrintModal();
  setTimeout(() => window.print(), 120);
}

window.openContadoresPrintModal = openContadoresPrintModal;
window.closeContadoresPrintModal = closeContadoresPrintModal;
window.resetContadoresPrintFilters = resetContadoresPrintFilters;
window.updateContadoresPrintPreview = updateContadoresPrintPreview;
window.executeContadoresPrintReport = executeContadoresPrintReport;
