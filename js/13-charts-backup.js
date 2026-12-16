/* ==========================================================================
   CHART.JS RENDERER & DIAGNÓSTICO NUVEM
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

async function runFullCloudDiagnostic(silent = false) {
  if (!sbClient) return;
  const { url } = getSupabaseCreds();
  const { error: e1 } = await sbClient.from('leads').select('id', { count: 'exact', head: true });
  const { error: eProsp } = await sbClient.from('prospeccoes').select('id', { count: 'exact', head: true });
  const { error: eCnt } = await sbClient.from('contadores').select('id', { count: 'exact', head: true });
  const { error: e2 } = await sbClient.from('historico').select('id', { count: 'exact', head: true });
  const { error: e3 } = await sbClient.from('metas_comerciais').select('id', { count: 'exact', head: true });

  document.getElementById('cloudDiagBox').innerHTML = `
    <strong>Projeto Supabase:</strong> ${url}<br>
    <strong>Usuário Autenticado:</strong> ${currentUser ? currentUser.email : '—'}<br>
    <strong>Tabela <code>leads</code>:</strong> ${!e1 ? '✅ Conectada (' + allLeads.length + ' registros)' : '❌ ' + e1.message}<br>
    <strong>Tabela <code>prospeccoes</code>:</strong> ${!eProsp ? '✅ Conectada (' + allProspeccoes.length + ' visitas)' : '⚠️ Não criada (execute o SQL de migração)'}<br>
    <strong>Tabela <code>contadores</code>:</strong> ${!eCnt ? '✅ Conectada (' + allContadores.length + ' escritórios)' : '⚠️ Não criada (execute o SQL de migração)'}<br>
    <strong>Tabela <code>historico</code>:</strong> ${!e2 ? '✅ Conectada' : '❌ ' + e2.message}<br>
    <strong>Tabela <code>metas_comerciais</code>:</strong> ${!e3 ? '✅ Conectada' : '⚠️ Opcional não criada (usando fallback local)'}
  `;
  if (!silent) notify('Diagnóstico concluído!', 'info');
}

/* ==========================================================================
   EXPORTAÇÃO CSV & BACKUP JSON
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

function downloadBackupJSON() {
  const blob = new Blob([JSON.stringify({ exportedAt: new Date().toISOString(), leads: allLeads, prospeccoes: allProspeccoes, contadores: allContadores, metas: allMetas }, null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `backup_crm_pedro_ivo_${todayStr()}.json`;
  a.click();
}

async function restoreBackupJSON(event) {
  const file = event.target.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = async (ev) => {
    try {
      const parsed = JSON.parse(ev.target.result);
      const arr = Array.isArray(parsed) ? parsed : (parsed.leads || []);
      for (const item of arr) {
        const { id, historico, created_at, ...clean } = item;
        clean.user_id = currentUser.id;
        await sbClient.from('leads').insert(clean);
      }
      notify(`${arr.length} leads importados para a nuvem!`, 'success');
      await loadData();
    } catch (err) {
      notify('Arquivo JSON inválido: ' + err.message, 'error');
    }
  };
  reader.readAsText(file);
}

