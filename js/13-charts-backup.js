/* ==========================================================================
   CHART.JS RENDERER, CONFIGURAÇÕES, DIAGNÓSTICO NUVEM & BACKUP
   CRM Pedro Ivo — BemaSoft Automação Comercial (v20261221cfg2)
   ========================================================================== */
function renderChart(canvasId, type, labels, dataOrDatasets, colors, horizontal = false, isCurrency = false) {
  const ctx = document.getElementById(canvasId);
  if (!ctx) return;
  if (charts[canvasId]) charts[canvasId].destroy();

  const isLight = document.body.classList.contains('light-theme');
  const tickColor = isLight ? '#334155' : '#CBD5E1';
  const gridColor = isLight ? 'rgba(15, 23, 42, 0.10)' : 'rgba(148, 163, 184, 0.12)';
  const legendColor = isLight ? '#0F172A' : '#E2E8F0';
  const isMulti = Array.isArray(dataOrDatasets) && typeof dataOrDatasets[0] === 'object';
  const hasDualAxis = isMulti && dataOrDatasets.some(ds => ds.yAxisID === 'y1');

  const datasets = isMulti ? dataOrDatasets : [{
    label: 'Valor',
    data: dataOrDatasets,
    backgroundColor: colors || '#00B4F0',
    borderColor: type === 'line' ? '#00B4F0' : (isLight ? '#FFFFFF' : '#0C182D'),
    borderWidth: type === 'line' ? 3 : 1,
    borderRadius: type === 'bar' ? 7 : 0,
    tension: 0.35,
    fill: type === 'line'
  }];

  charts[canvasId] = new Chart(ctx, {
    type,
    data: { labels, datasets },
    options: {
      indexAxis: horizontal ? 'y' : 'x',
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { display: type === 'doughnut' || isMulti, labels: { color: legendColor, font: { weight: '700', size: 11.5 } } },
        tooltip: {
          callbacks: {
            label: (context) => {
              const val = context.parsed.y !== undefined ? (horizontal ? context.parsed.x : context.parsed.y) : context.parsed;
              const dsLabel = context.dataset.label || '';
              if (context.dataset.yAxisID === 'y1') return `${dsLabel}: ${val}`;
              return isCurrency ? `${dsLabel ? dsLabel + ': ' : ''}${fmtMoney(val)}` : `${dsLabel ? dsLabel + ': ' : ''}${val}`;
            }
          }
        }
      },
      scales: type === 'doughnut' ? {} : {
        x: {
          ticks: {
            color: tickColor,
            font: { weight: '600', size: 11 },
            callback: function(value) {
              if (horizontal && isCurrency) return fmtMoney(value);
              return this.getLabelForValue(value);
            }
          },
          grid: { color: gridColor }
        },
        y: {
          beginAtZero: true,
          ticks: {
            color: tickColor,
            font: { weight: '600', size: 11 },
            callback: function(value) {
              if (!horizontal && isCurrency) return fmtMoney(value);
              return horizontal ? this.getLabelForValue(value) : value;
            }
          },
          grid: { color: gridColor }
        },
        ...(hasDualAxis ? {
          y1: {
            type: 'linear',
            display: true,
            position: 'right',
            beginAtZero: true,
            ticks: { color: '#10B981', font: { weight: '700', size: 11 } },
            grid: { drawOnChartArea: false }
          }
        } : {})
      }
    }
  });
}

/* ==========================================================================
   CONFIGURAÇÕES & PREFERÊNCIAS (PERSISTÊNCIA LOCAL)
   ========================================================================== */
function getCrmPrefs() {
  return {
    vendedorNome: localStorage.getItem('bema_vendor_name') || 'PEDRO IVO G. LERMEN',
    vendedorTel: localStorage.getItem('bema_vendor_phone') || '',
    theme: localStorage.getItem('bema_crm_theme') || 'light',
    sidebarCollapsed: localStorage.getItem('bema_sidebar_collapsed') === 'true',
    dashMode: localStorage.getItem('bema_dash_mode') || 'full',
    forceUpper: localStorage.getItem('bema_force_upper') === 'true',
    logoSrc: localStorage.getItem('bema_new_logo_src') || '',
    lastBackupAt: localStorage.getItem('bema_last_backup_at') || ''
  };
}

function applySavedPreferencesOnBoot() {
  const prefs = getCrmPrefs();

  // 1. Tema (Claro / Escuro)
  if (typeof applyTheme === 'function') {
    applyTheme(prefs.theme);
  }

  // 2. Estado da barra lateral (recolhida / expandida)
  if (typeof applySidebarState === 'function') {
    applySidebarState(prefs.sidebarCollapsed);
  }

  // 3. Densidade do Dashboard (completa / executiva)
  if (typeof setDashMode === 'function') {
    setDashMode(prefs.dashMode);
  }

  // 4. Nome padrão do vendedor na Ficha de Pedido
  const fpVend = document.getElementById('fp_vendedor');
  if (fpVend && prefs.vendedorNome) {
    fpVend.value = prefs.vendedorNome;
  }

  // 5. Logo personalizada
  if (typeof initBrandLogos === 'function') {
    initBrandLogos();
  }
}

function loadConfigView() {
  const prefs = getCrmPrefs();
  const elNome = document.getElementById('cfgVendedorNome');
  const elTel = document.getElementById('cfgVendedorTel');
  const elLogo = document.getElementById('cfgLogoUrl');
  const elTheme = document.getElementById('cfgThemeDefault');
  const elSidebar = document.getElementById('cfgSidebarDefault');
  const elDash = document.getElementById('cfgDashModeDefault');
  const elUpper = document.getElementById('cfgForceUpper');

  if (elNome) elNome.value = prefs.vendedorNome;
  if (elTel) elTel.value = prefs.vendedorTel;
  if (elLogo) elLogo.value = prefs.logoSrc;
  if (elTheme) elTheme.value = prefs.theme;
  if (elSidebar) elSidebar.value = prefs.sidebarCollapsed ? 'collapsed' : 'expanded';
  if (elDash) elDash.value = prefs.dashMode;
  if (elUpper) elUpper.checked = prefs.forceUpper;

  // Atualiza KPIs de topo
  const kpiReg = document.getElementById('cfgKpiRegistros');
  const kpiRegSub = document.getElementById('cfgKpiRegistrosSub');
  const kpiBackup = document.getElementById('cfgKpiBackup');
  const kpiBackupSub = document.getElementById('cfgKpiBackupSub');
  const kpiAuth = document.getElementById('cfgKpiAuth');

  const totalReg = (allLeads ? allLeads.length : 0) + (allProspeccoes ? allProspeccoes.length : 0) + (allContadores ? allContadores.length : 0);
  if (kpiReg) kpiReg.textContent = String(totalReg);
  if (kpiRegSub) kpiRegSub.textContent = `${allLeads.length} leads • ${allProspeccoes.length} prosp. • ${allContadores.length} cont.`;

  if (kpiBackup) {
    if (prefs.lastBackupAt) {
      const d = new Date(prefs.lastBackupAt);
      kpiBackup.textContent = isNaN(d.getTime()) ? 'Registrado' : d.toLocaleDateString('pt-BR');
      if (kpiBackupSub) kpiBackupSub.textContent = isNaN(d.getTime()) ? prefs.lastBackupAt : d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
    } else {
      kpiBackup.textContent = 'Pendente';
      if (kpiBackupSub) kpiBackupSub.textContent = 'Nenhum download local';
    }
  }

  if (kpiAuth) kpiAuth.textContent = currentUser ? 'Autenticado' : 'Desconectado';
  const kpiAuthSub = document.getElementById('cfgKpiAuthSub');
  if (kpiAuthSub) kpiAuthSub.textContent = currentUser ? currentUser.email : 'Sessão inativa';

  runFullCloudDiagnostic(true);
}

function saveConfigPreferences() {
  const elNome = document.getElementById('cfgVendedorNome');
  const elTel = document.getElementById('cfgVendedorTel');
  const elLogo = document.getElementById('cfgLogoUrl');
  const elTheme = document.getElementById('cfgThemeDefault');
  const elSidebar = document.getElementById('cfgSidebarDefault');
  const elDash = document.getElementById('cfgDashModeDefault');
  const elUpper = document.getElementById('cfgForceUpper');

  const nome = (elNome ? elNome.value.trim() : '') || 'PEDRO IVO G. LERMEN';
  const tel = elTel ? elTel.value.trim() : '';
  const logo = elLogo ? elLogo.value.trim() : '';

  localStorage.setItem('bema_vendor_name', nome);
  localStorage.setItem('bema_vendor_phone', tel);
  if (logo) localStorage.setItem('bema_new_logo_src', logo);
  else localStorage.removeItem('bema_new_logo_src');

  if (elTheme) {
    localStorage.setItem('bema_crm_theme', elTheme.value);
    if (typeof applyTheme === 'function') applyTheme(elTheme.value);
  }
  if (elSidebar) {
    const collapsed = elSidebar.value === 'collapsed';
    localStorage.setItem('bema_sidebar_collapsed', collapsed ? 'true' : 'false');
    if (typeof applySidebarState === 'function') applySidebarState(collapsed);
  }
  if (elDash) {
    localStorage.setItem('bema_dash_mode', elDash.value);
    if (typeof setDashMode === 'function') setDashMode(elDash.value);
  }
  if (elUpper) {
    localStorage.setItem('bema_force_upper', elUpper.checked ? 'true' : 'false');
  }

  // Aplica o nome padrão do vendedor na Ficha de Pedido se o campo existir
  const fpVend = document.getElementById('fp_vendedor');
  if (fpVend) fpVend.value = nome;

  if (typeof initBrandLogos === 'function') initBrandLogos();
  notify('Preferências salvas neste navegador!', 'success');
}

function resetBrandLogoDefault() {
  localStorage.removeItem('bema_new_logo_src');
  const elLogo = document.getElementById('cfgLogoUrl');
  if (elLogo) elLogo.value = '';
  if (typeof initBrandLogos === 'function') initBrandLogos();
  notify('Logo restaurada para o padrão do CRM.', 'info');
}

function clearLocalCachesKeepSession() {
  const keysToKeep = [];
  for (let i = 0; i < localStorage.length; i++) {
    const k = localStorage.key(i);
    if (k && (k.startsWith('sb-') || k === 'bema_crm_theme' || k === 'bema_vendor_name' || k === 'bema_vendor_phone')) {
      keysToKeep.push([k, localStorage.getItem(k)]);
    }
  }
  localStorage.clear();
  keysToKeep.forEach(([k, v]) => localStorage.setItem(k, v));
  notify('Cache local limpo (sessão Supabase mantida).', 'success');
}

/* ==========================================================================
   DIAGNÓSTICO COMPLETO SUPABASE (COM LATÊNCIA E CONTAGEM)
   ========================================================================== */
async function runFullCloudDiagnostic(silent = false) {
  const box = document.getElementById('cloudDiagBox');
  if (!box) return;
  if (!sbClient) {
    box.innerHTML = `<div class="cfg-diag-empty">Cliente Supabase não inicializado.</div>`;
    return;
  }

  const { url } = getSupabaseCreds();
  const t0 = performance.now();
  const tables = [
    { name: 'leads', mem: allLeads.length, required: true },
    { name: 'prospeccoes', mem: allProspeccoes.length, required: false },
    { name: 'contadores', mem: allContadores.length, required: false },
    { name: 'historico', mem: '—', required: true },
    { name: 'metas_comerciais', mem: Object.keys(allMetas || {}).length, required: false }
  ];

  const results = [];
  let okCount = 0;

  for (const tbl of tables) {
    const ts = performance.now();
    const { count, error } = await sbClient.from(tbl.name).select('id', { count: 'exact', head: true });
    const ms = Math.round(performance.now() - ts);
    if (!error) {
      okCount++;
      results.push({ name: tbl.name, status: 'OK', cls: 'ok', count: count ?? tbl.mem, mem: tbl.mem, ms, msg: 'Conectada' });
    } else {
      const isRls = String(error.message || '').toLowerCase().includes('permission') || error.code === '42501';
      results.push({
        name: tbl.name,
        status: isRls ? 'RLS/403' : (tbl.required ? 'ERRO' : 'AUSENTE'),
        cls: isRls ? 'warn' : (tbl.required ? 'err' : 'warn'),
        count: '—',
        mem: tbl.mem,
        ms,
        msg: error.message || 'Falha na consulta'
      });
    }
  }

  const totalMs = Math.round(performance.now() - t0);
  const kpiTab = document.getElementById('cfgKpiTabelas');
  const kpiTabSub = document.getElementById('cfgKpiTabelasSub');
  if (kpiTab) kpiTab.textContent = `${okCount}/${tables.length}`;
  if (kpiTabSub) kpiTabSub.textContent = `Latência total: ${totalMs} ms`;

  const rowsHtml = results.map(r => `
    <tr>
      <td><code>${r.name}</code></td>
      <td><span class="cfg-status-pill ${r.cls}">${r.status}</span></td>
      <td class="com-num-right">${r.count}</td>
      <td class="com-num-right">${r.mem}</td>
      <td class="com-num-right">${r.ms} ms</td>
      <td style="font-size:11.5px;color:var(--text-secondary);">${r.msg}</td>
    </tr>
  `).join('');

  box.innerHTML = `
    <div class="cfg-diag-meta">
      <div><strong>Projeto:</strong> <code>${url}</code></div>
      <div><strong>Usuário:</strong> ${currentUser ? currentUser.email : '—'}</div>
    </div>
    <div class="table-wrap" style="border-radius:10px;">
      <table class="cfg-diag-table">
        <thead>
          <tr>
            <th>Tabela</th>
            <th>Status</th>
            <th class="com-num-right">Nuvem</th>
            <th class="com-num-right">Memória</th>
            <th class="com-num-right">Latência</th>
            <th>Detalhes</th>
          </tr>
        </thead>
        <tbody>${rowsHtml}</tbody>
      </table>
    </div>
  `;

  if (!silent) notify(`Diagnóstico concluído: ${okCount}/${tables.length} tabelas OK (${totalMs} ms).`, okCount === tables.length ? 'success' : 'warning');
}

/* ==========================================================================
   EXPORTAÇÃO CSV & BACKUP / RESTAURAÇÃO JSON COMPLETA
   ========================================================================== */
function downloadCSV(filename, headers, rows) {
  const csv = [headers.join(';'), ...rows.map(r => r.map(v => `"${String(v ?? '').replace(/"/g, '""')}"`).join(';'))].join('\n');
  const blob = new Blob(["\uFEFF" + csv], { type: 'text/csv;charset=utf-8;' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  a.click();
}

function exportLeadsCSV() {
  const headers = ['Data_Cadastro','Empresa','Contato','CNPJ','Telefone','Cidade','UF','Produto','Origem','Contador_Indicador','Status','Probabilidade','Valor_Proposta','Valor_Fechado','Motivo_Perda'];
  const rows = getFilteredLeads().map(l => [
    l.data_cadastro, l.empresa, l.nome_lead, l.cnpj || '', l.telefone, l.cidade, l.estado,
    l.produto, l.origem, getContadorNameById(l.contador_id) || 'Direto',
    l.status, l.probabilidade || 0, l.valor_com_perm || l.valor_sem_perm || 0, l.valor_fechamento || 0, l.motivo_perda || ''
  ]);
  downloadCSV('leads_bemasoft_crm.csv', headers, rows);
}

function exportAnalyticalReportCSV() {
  const di = document.getElementById('rDataIni').value;
  const df = document.getElementById('rDataFim').value;
  const list = getReportDataset(di, df);
  const headers = ['Data_Ref','Empresa','Contato','Cidade','UF','Produto','Origem','Status','Valor_Fechamento','Comissao_Total','Comissao_Paga','Comissao_Pendente','Motivo_Perda'];
  const rows = list.map(l => {
    const c = calcCommissionBreakdown(l);
    return [l.data_fechamento || l.data_cadastro, l.empresa, l.nome_lead, l.cidade, l.estado, l.produto_vendido || l.produto, l.origem, l.status, c.valorFechamento, c.totalComissao, c.pago, c.aReceber, l.motivo_perda || ''];
  });
  downloadCSV('relatorio_analitico_crm.csv', headers, rows);
}

// Preferências e dados guardados só neste navegador (sem chaves de acesso ou login)
function chavesLocaisBackup() {
  return Object.keys(localStorage).filter(k => !/^sb-|sb_key|sb_url|token|auth|remember|user|senha|pass/i.test(k));
}

async function lerTabela(tabela) {
  const ordem = tabela === 'fichas_pedido' ? 'lead_id' : tabela === 'configuracoes_crm' ? 'chave' : 'id';
  let linhas = [];
  for (let i = 0; ; i += 1000) {
    const { data, error } = await sbClient.from(tabela).select('*').order(ordem).range(i, i + 999);
    if (error) throw new Error(`${tabela}: ${error.message}`);
    linhas = linhas.concat(data);
    if (data.length < 1000) return linhas;
  }
}

async function downloadBackupJSON() {
  const nomes = ['leads','historico','prospeccoes','contadores','contadores_visitas','compromissos','metas_comerciais','configuracoes_crm','fichas_pedido'];
  let t;
  try { t = Object.fromEntries(await Promise.all(nomes.map(async n => [n, await lerTabela(n)]))); }
  catch (e) { return notify('Backup cancelado, nada foi baixado. ' + e.message, 'error', 8000); }
  const nowIso = new Date().toISOString();
  const payload = {
    version: '20261229completo',
    exportedAt: nowIso,
    leads: t.leads.map(l => ({ ...l, historico: t.historico.filter(h => h.lead_id === l.id) })),
    prospeccoes: t.prospeccoes,
    contadores: t.contadores,
    metas: Object.fromEntries(t.metas_comerciais.map(m => [m.mes_referencia, m])),
    visitas: t.contadores_visitas,
    compromissos: t.compromissos,
    configuracoes: t.configuracoes_crm,
    fichas_pedido: t.fichas_pedido,
    local: Object.fromEntries(chavesLocaisBackup().map(k => [k, localStorage.getItem(k)]))
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `backup_crm_pedro_ivo_${todayStr()}.json`;
  a.click();

  localStorage.setItem('bema_last_backup_at', nowIso);
  const kpiBackup = document.getElementById('cfgKpiBackup');
  const kpiBackupSub = document.getElementById('cfgKpiBackupSub');
  if (kpiBackup) kpiBackup.textContent = new Date(nowIso).toLocaleDateString('pt-BR');
  if (kpiBackupSub) kpiBackupSub.textContent = new Date(nowIso).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  notify('Backup completo (.JSON) gerado com sucesso!', 'success');
}

async function restoreBackupJSON(event) {
  const file = event.target.files[0];
  if (!file) return;
  const wantLeads = document.getElementById('cfgImpLeads') ? document.getElementById('cfgImpLeads').checked : true;
  const wantProsp = document.getElementById('cfgImpProsp') ? document.getElementById('cfgImpProsp').checked : true;
  const wantCnt = document.getElementById('cfgImpCnt') ? document.getElementById('cfgImpCnt').checked : true;
  const wantMetas = document.getElementById('cfgImpMetas') ? document.getElementById('cfgImpMetas').checked : false;

  const reader = new FileReader();
  reader.onload = async (ev) => {
    try {
      const parsed = JSON.parse(ev.target.result);
      const arrLeads = Array.isArray(parsed) ? parsed : (parsed.leads || []);
      const arrProsp = Array.isArray(parsed) ? [] : (parsed.prospeccoes || []);
      const arrCnt = Array.isArray(parsed) ? [] : (parsed.contadores || []);
      const objMetas = Array.isArray(parsed) ? {} : (parsed.metas || {});

      const summary = [];
      if (wantLeads) summary.push(`${arrLeads.length} leads`);
      if (wantProsp) summary.push(`${arrProsp.length} prospecções`);
      if (wantCnt) summary.push(`${arrCnt.length} contadores`);
      if (wantMetas) summary.push(`${Object.keys(objMetas).length} metas`);

      if (!summary.length) {
        notify('Selecione ao menos uma entidade para importar.', 'warning');
        event.target.value = '';
        return;
      }

      const ok = confirm(`Importar para o Supabase?\n\nItens selecionados: ${summary.join(', ')}.\nNota: registros são inseridos como novos (sem apagar os existentes).`);
      if (!ok) {
        event.target.value = '';
        return;
      }

      let okCount = 0;
      let errCount = 0;

      const mapCnt = {}, mapLead = {};
      const ins = async (table, item) => {
        const { id, historico, created_at, ...clean } = item;
        clean.user_id = currentUser.id;
        const { data, error } = await sbClient.from(table).insert(clean).select('id').single();
        if (error) { errCount++; return null; }
        okCount++; return data.id;
      };
      const cnt = v => mapCnt[v] || (wantCnt ? null : v);
      if (wantCnt) {
        for (const c of arrCnt) mapCnt[c.id] = await ins('contadores', c);
        for (const v of parsed.visitas || []) if (mapCnt[v.contador_id]) await ins('contadores_visitas', { ...v, contador_id: mapCnt[v.contador_id] });
      }
      if (wantLeads) {
        for (const l of arrLeads) {
          const novo = mapLead[l.id] = await ins('leads', { ...l, contador_id: cnt(l.contador_id) });
          if (novo) for (const h of l.historico || []) await ins('historico', { ...h, lead_id: novo });
        }
        for (const c of parsed.compromissos || []) await ins('compromissos', c);
        for (const fp of parsed.fichas_pedido || []) {
          const novo = mapLead[fp.lead_id];
          if (!novo) continue;
          const { error } = await sbClient.from('fichas_pedido').insert({ lead_id: novo, user_id: currentUser.id, dados: { ...fp.dados, lead_id: String(novo) } });
          if (error) errCount++; else okCount++;
        }
      }
      if (wantProsp) for (const p of arrProsp) await ins('prospeccoes', { ...p, contador_id: cnt(p.contador_id), convertido_lead_id: mapLead[p.convertido_lead_id] || (wantLeads ? null : p.convertido_lead_id) });
      if (wantMetas) for (const m of Object.values(objMetas)) {
        const { id, created_at, ...meta } = m;
        const { error } = await sbClient.from('metas_comerciais').upsert({ ...meta, user_id: currentUser.id }, { onConflict: 'user_id,mes_referencia' });
        if (error) errCount++; else okCount++;
      }

      for (const c of parsed.configuracoes || []) {
        const { error } = await sbClient.from('configuracoes_crm').upsert({ user_id: currentUser.id, chave: c.chave, valor: c.valor, updated_at: new Date().toISOString() }, { onConflict: 'user_id,chave' });
        if (error) errCount++; else okCount++;
      }
      // Dados locais: só repõe o que não existe neste navegador
      Object.entries(parsed.local || {}).forEach(([k, v]) => { if (localStorage.getItem(k) === null) localStorage.setItem(k, v); });

      notify(`Importação concluída: ${okCount} sucesso(s)${errCount ? ', ' + errCount + ' falha(s)' : ''}.`, errCount ? 'warning' : 'success');
      if (typeof loadData === 'function') await loadData();
      if (typeof loadConfigView === 'function') loadConfigView();
    } catch (err) {
      notify('Arquivo JSON inválido: ' + err.message, 'error');
    } finally {
      event.target.value = '';
    }
  };
  reader.readAsText(file);
}

// Aplica as preferências assim que o CRM carrega, força maiúsculas (se ativo) e carrega a aba Configurações
document.addEventListener('DOMContentLoaded', () => {
  applySavedPreferencesOnBoot();

  document.addEventListener('input', (e) => {
    if (localStorage.getItem('bema_force_upper') !== 'true') return;
    const el = e.target;
    if (!el || (el.tagName !== 'INPUT' && el.tagName !== 'TEXTAREA')) return;
    const type = (el.type || '').toLowerCase();
    if (['email', 'password', 'url', 'date', 'time', 'month', 'number', 'checkbox', 'file'].includes(type)) return;
    if (el.id === 'cfgLogoUrl') return;

    const start = el.selectionStart;
    const end = el.selectionEnd;
    el.value = el.value.toUpperCase();
    if (start !== null && end !== null) {
      el.setSelectionRange(start, end);
    }
  });

  const navConfig = document.querySelector('.nav-item[onclick*="\'config\'"]');
  if (navConfig) {
    navConfig.addEventListener('click', () => {
      setTimeout(() => { if (typeof loadConfigView === 'function') loadConfigView(); }, 80);
    });
  }
});
