/* ==========================================================================
   VISITAS DE PROSPECÇÃO & CONVERSÃO PARA LEAD (v20261221prosp6)
   - Contrato canônico App (app.html) <-> CRM (index.html)
   - Parser/builder [META:{...}] compatível com colunas estendidas no Supabase
   - Insert/Update inteligente com detecção de schema (EXTENDED_COLS / PGRST204)
   - Preservação de meta.cid e atualização de updated_at no sync
   - Busca CNPJ (BrasilAPI + ReceitaWS) diretamente no modal
   - Exibição e busca por CNPJ, sistema atual, interesse e retorno
   - Ficha 360º completa + conversão para Lead com CNPJ e observação limpa
   ========================================================================== */

let prospQuickFilter = 'todos';

const PROSP_EXTENDED_COLS = [
  'cnpj',
  'cpf_representante',
  'cnae',
  'ie',
  'sistema_atual',
  'segmento',
  'pdvs',
  'resultado_visita',
  'interesse',
  'proxima_acao',
  'retorno_data',
  'retorno_hora',
  'updated_at'
];

let prospExtendedColsAvailable = null; // null = ainda não testado, true/false após 1ª escrita

function normalizeCityName(val) {
  const raw = String(val || '').trim();
  if (!raw) return '';
  return raw
    .replace(/\s*\/\s*[A-Za-z]{2}$/i, '')
    .replace(/\s+/g, ' ')
    .toLowerCase()
    .replace(/(^|\s|-)\S/g, l => l.toUpperCase());
}

function escapeJsStr(val) {
  return String(val ?? '')
    .replace(/\\/g, '\\\\')
    .replace(/'/g, "\\'")
    .replace(/"/g, '&quot;')
    .replace(/\r?\n/g, ' ');
}

function escapeHtmlSafe(val) {
  return String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function onlyDigitsProsp(v) {
  return String(v || '').replace(/\D/g, '');
}

function maskCnpjProsp(el) {
  if (!el) return;
  let v = onlyDigitsProsp(el.value).slice(0, 14);
  if (v.length > 12) v = v.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{0,2}).*/, '$1.$2.$3/$4-$5');
  else if (v.length > 8) v = v.replace(/^(\d{2})(\d{3})(\d{3})(\d{0,4}).*/, '$1.$2.$3/$4');
  else if (v.length > 5) v = v.replace(/^(\d{2})(\d{3})(\d{0,3}).*/, '$1.$2.$3');
  else if (v.length > 2) v = v.replace(/^(\d{2})(\d{0,3}).*/, '$1.$2');
  el.value = v;
}

function maskCpfProsp(el) {
  if (!el) return;
  let v = onlyDigitsProsp(el.value).slice(0, 11);
  if (v.length > 9) v = v.replace(/^(\d{3})(\d{3})(\d{3})(\d{0,2}).*/, '$1.$2.$3-$4');
  else if (v.length > 6) v = v.replace(/^(\d{3})(\d{3})(\d{0,3}).*/, '$1.$2.$3');
  else if (v.length > 3) v = v.replace(/^(\d{3})(\d{0,3}).*/, '$1.$2');
  el.value = v;
}

function getDaysSinceVisit(dateStr) {
  if (!dateStr) return 0;
  const clean = String(dateStr).slice(0, 10);
  const d = new Date(`${clean}T12:00:00`);
  if (isNaN(d.getTime())) return 0;
  const now = new Date();
  now.setHours(12, 0, 0, 0);
  return Math.max(0, Math.floor((now - d) / 86400000));
}

/* ================= PARSER / BUILDER [META:{...}] ================= */
function parseMetaFromObs(obsRaw) {
  const raw = String(obsRaw || '');
  const re = /\s*\[META:(\{[\s\S]*?\})\]\s*/g;
  let meta = {};
  const matches = raw.matchAll(re);
  for (const m of matches) {
    try {
      const parsed = JSON.parse(m[1]);
      if (parsed && typeof parsed === 'object') meta = { ...meta, ...parsed };
    } catch (_) {}
  }
  const cleanObs = raw.replace(re, ' ').replace(/\s{2,}/g, ' ').trim();
  return { cleanObs, meta };
}

function buildCombinedObs(cleanObs, metaObj) {
  const base = String(cleanObs || '').trim();
  const filtered = {};
  Object.keys(metaObj || {}).forEach(k => {
    const val = metaObj[k];
    if (val !== undefined && val !== null && String(val).trim() !== '') {
      filtered[k] = val;
    }
  });
  const hasMeta = Object.keys(filtered).length > 0;
  if (!hasMeta) return base || null;
  const tag = `[META:${JSON.stringify(filtered)}]`;
  return base ? `${base}\n${tag}` : tag;
}

function extractProspFields(p) {
  const { cleanObs, meta } = parseMetaFromObs(p?.observacao || '');
  return {
    cleanObs,
    meta,
    cnpj: p?.cnpj || meta.cnpj || '',
    cpf_representante: p?.cpf_representante || meta.cpf || '',
    cnae: p?.cnae || meta.cnae || '',
    ie: p?.ie || meta.ie || '',
    sistema_atual: p?.sistema_atual || meta.sis || '',
    segmento: p?.segmento || meta.seg || '',
    pdvs: (p?.pdvs !== undefined && p?.pdvs !== null && p?.pdvs !== '') ? p.pdvs : (meta.pdv || ''),
    resultado_visita: p?.resultado_visita || meta.res || '',
    interesse: p?.interesse || meta.int || '',
    proxima_acao: p?.proxima_acao || meta.acao || '',
    retorno_data: p?.retorno_data || meta.ret || '',
    retorno_hora: p?.retorno_hora || meta.hora || '',
    cid: meta.cid || p?._clientId || ''
  };
}

/* ================= SCHEMA-SMART INSERT / UPDATE ================= */
function isSchemaColumnError(err) {
  const msg = String(err?.message || err?.details || '').toLowerCase();
  const code = String(err?.code || '');
  return code === 'PGRST204' || msg.includes('schema cache') || msg.includes('could not find the') || msg.includes('column') && msg.includes('does not exist');
}

function stripExtendedCols(payload) {
  const copy = { ...payload };
  PROSP_EXTENDED_COLS.forEach(col => delete copy[col]);
  return copy;
}

async function insertProspeccaoSmart(fullPayload) {
  if (prospExtendedColsAvailable === false) {
    return await sbClient.from('prospeccoes').insert(stripExtendedCols(fullPayload)).select('id').single();
  }
  const res = await sbClient.from('prospeccoes').insert(fullPayload).select('id').single();
  if (res.error && isSchemaColumnError(res.error)) {
    prospExtendedColsAvailable = false;
    return await sbClient.from('prospeccoes').insert(stripExtendedCols(fullPayload)).select('id').single();
  }
  if (!res.error) prospExtendedColsAvailable = true;
  return res;
}

async function updateProspeccaoSmart(id, fullPayload) {
  if (prospExtendedColsAvailable === false) {
    return await sbClient.from('prospeccoes').update(stripExtendedCols(fullPayload)).eq('id', Number(id));
  }
  const res = await sbClient.from('prospeccoes').update(fullPayload).eq('id', Number(id));
  if (res.error && isSchemaColumnError(res.error)) {
    prospExtendedColsAvailable = false;
    return await sbClient.from('prospeccoes').update(stripExtendedCols(fullPayload)).eq('id', Number(id));
  }
  if (!res.error) prospExtendedColsAvailable = true;
  return res;
}

/* ================= BUSCA CNPJ (BRASILAPI + RECEITAWS) ================= */
async function buscarCnpjProspeccao() {
  const inp = document.getElementById('p_cnpj');
  const fb = document.getElementById('prospCnpjFeedback');
  const btn = document.getElementById('btnBuscarCnpjProsp');
  if (!inp) return;

  const digits = onlyDigitsProsp(inp.value);
  if (digits.length !== 14) {
    if (fb) { fb.style.color = 'var(--danger)'; fb.textContent = 'Informe um CNPJ válido com 14 dígitos.'; }
    return;
  }

  if (btn) btn.disabled = true;
  if (fb) { fb.style.color = 'var(--bema-cyan-bright)'; fb.textContent = 'Consultando Receita Federal...'; }

  try {
    let data = null;
    try {
      const r1 = await fetch(`https://brasilapi.com.br/api/cnpj/v1/${digits}`);
      if (r1.ok) {
        const j = await r1.json();
        data = {
          fantasia: j.nome_fantasia || j.razao_social || '',
          razao: j.razao_social || '',
          telefone: j.ddd_telefone_1 || '',
          cidade: j.municipio || '',
          endereco: [j.logradouro, j.numero, j.bairro].filter(Boolean).join(', '),
          cnae: j.cnae_fiscal_descricao || (j.cnae_fiscal ? String(j.cnae_fiscal) : ''),
          ie: ''
        };
      }
    } catch (_) {}

    if (!data) {
      const r2 = await fetch(`https://receitaws.com.br/v1/cnpj/${digits}`);
      if (r2.ok) {
        const j = await r2.json();
        if (j.status !== 'ERROR') {
          data = {
            fantasia: j.fantasia || j.nome || '',
            razao: j.nome || '',
            telefone: j.telefone || '',
            cidade: j.municipio || '',
            endereco: [j.logradouro, j.numero, j.bairro].filter(Boolean).join(', '),
            cnae: (j.atividade_principal && j.atividade_principal[0]?.text) || '',
            ie: ''
          };
        }
      }
    }

    if (!data) {
      if (fb) { fb.style.color = 'var(--danger)'; fb.textContent = 'CNPJ não encontrado nas APIs públicas.'; }
      return;
    }

    const empEl = document.getElementById('p_nome_empresa');
    if (empEl && !empEl.value.trim()) empEl.value = String(data.fantasia || data.razao || '').toUpperCase();
    const telEl = document.getElementById('p_telefone');
    if (telEl && !telEl.value.trim() && data.telefone) {
      telEl.value = data.telefone;
      if (typeof maskPhone === 'function') maskPhone(telEl);
    }
    const cidEl = document.getElementById('p_cidade');
    if (cidEl && !cidEl.value.trim() && data.cidade) cidEl.value = normalizeCityName(data.cidade);
    const endEl = document.getElementById('p_endereco');
    if (endEl && !endEl.value.trim() && data.endereco) endEl.value = data.endereco;
    const cnaeEl = document.getElementById('p_cnae');
    if (cnaeEl && data.cnae) cnaeEl.value = data.cnae;

    const details = document.getElementById('prospExtraDetails');
    if (details) details.open = true;

    updateProspDupBanner();
    if (fb) { fb.style.color = 'var(--success)'; fb.textContent = `Dados carregados: ${data.razao || data.fantasia}`; }
  } catch (err) {
    if (fb) { fb.style.color = 'var(--danger)'; fb.textContent = 'Falha ao consultar CNPJ. Tente novamente.'; }
  } finally {
    if (btn) btn.disabled = false;
  }
}

/* ================= DATALIST & FILTROS ================= */
function syncProspeccaoCityDatalist() {
  const dl = document.getElementById('prospCityDatalist');
  if (!dl) return;
  const set = new Set(['Mineiros', 'Jataí']);
  (allProspeccoes || []).forEach(p => {
    const c = normalizeCityName(p.cidade);
    if (c) set.add(c);
  });
  (allLeads || []).forEach(l => {
    const c = normalizeCityName(l.cidade);
    if (c) set.add(c);
  });
  (allContadores || []).forEach(cnt => {
    const c = normalizeCityName(cnt.cidade);
    if (c) set.add(c);
  });
  dl.innerHTML = Array.from(set)
    .sort((a, b) => a.localeCompare(b, 'pt-BR'))
    .map(c => `<option value="${escapeHtmlSafe(c)}"></option>`)
    .join('');
}

function setProspQuickFilter(filter, btnEl) {
  prospQuickFilter = filter || 'todos';
  document.querySelectorAll('#prospQuickPills .quick-filter-pill').forEach(b => b.classList.remove('active'));
  if (btnEl) btnEl.classList.add('active');
  renderProspeccoesTable();
}

function getFilteredProspeccoes() {
  const q = (document.getElementById('pBusca')?.value || '').trim().toLowerCase();
  const qDigits = typeof normalizeSearchDigits === 'function' ? normalizeSearchDigits(q) : q.replace(/\D/g, '');
  const cid = (document.getElementById('pCidade')?.value || '').trim().toLowerCase();
  const cntId = document.getElementById('pContadorFilter')?.value || '';
  const stConv = document.getElementById('pStatusConv')?.value || '';
  const di = document.getElementById('pDataIni')?.value || '';
  const df = document.getElementById('pDataFim')?.value || '';
  const today = typeof todayStr === 'function' ? todayStr() : new Date().toISOString().slice(0, 10);

  return (allProspeccoes || []).filter(p => {
    const isConv = Boolean(p.convertido_lead_id);
    const days = getDaysSinceVisit(p.data_visita);
    const ext = extractProspFields(p);

    if (prospQuickFilter === 'pendentes' && isConv) return false;
    if (prospQuickFilter === 'convertidas' && !isConv) return false;
    if (prospQuickFilter === 'contador' && !p.contador_id) return false;
    if (prospQuickFilter === 'hoje' && (p.data_visita || '') !== today) return false;
    if (prospQuickFilter === 'antigas' && (isConv || days < 7)) return false;

    if (cid && !(p.cidade || '').toLowerCase().includes(cid)) return false;
    if (cntId && String(p.contador_id || '') !== String(cntId)) return false;
    if (stConv === 'PENDENTE' && isConv) return false;
    if (stConv === 'CONVERTIDA' && !isConv) return false;
    if (di && (p.data_visita || '') < di) return false;
    if (df && (p.data_visita || '') > df) return false;

    if (q) {
      const cntName = typeof getContadorNameById === 'function' ? (getContadorNameById(p.contador_id) || '') : '';
      const textMatch = [
        p.nome_empresa,
        p.contato,
        p.cidade,
        p.endereco,
        ext.cleanObs,
        ext.cnpj,
        ext.sistema_atual,
        ext.segmento,
        ext.interesse,
        cntName
      ].some(v => String(v || '').toLowerCase().includes(q));
      const phoneMatch = qDigits.length >= 2 && (typeof normalizeSearchDigits === 'function'
        ? normalizeSearchDigits(p.telefone)
        : onlyDigitsProsp(p.telefone)).includes(qDigits);
      const cnpjMatch = qDigits.length >= 4 && onlyDigitsProsp(ext.cnpj).includes(qDigits);
      if (!textMatch && !phoneMatch && !cnpjMatch) return false;
    }
    return true;
  });
}

function clearProspeccoesFilters() {
  ['pBusca', 'pCidade', 'pContadorFilter', 'pStatusConv', 'pDataIni', 'pDataFim'].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.value = '';
  });
  prospQuickFilter = 'todos';
  document.querySelectorAll('#prospQuickPills .quick-filter-pill').forEach(b => {
    b.classList.toggle('active', b.dataset.pqf === 'todos');
  });
  renderProspeccoesTable();
}

function updateProspQuickCounts() {
  const list = allProspeccoes || [];
  const today = typeof todayStr === 'function' ? todayStr() : new Date().toISOString().slice(0, 10);
  const counts = {
    todos: list.length,
    pendentes: list.filter(p => !p.convertido_lead_id).length,
    convertidas: list.filter(p => Boolean(p.convertido_lead_id)).length,
    contador: list.filter(p => Boolean(p.contador_id)).length,
    hoje: list.filter(p => (p.data_visita || '') === today).length,
    antigas: list.filter(p => !p.convertido_lead_id && getDaysSinceVisit(p.data_visita) >= 7).length
  };
  const set = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v; };
  set('pqfCountTodos', counts.todos);
  set('pqfCountPendentes', counts.pendentes);
  set('pqfCountConvertidas', counts.convertidas);
  set('pqfCountContador', counts.contador);
  set('pqfCountHoje', counts.hoje);
  set('pqfCountAntigas', counts.antigas);
}

/* ================= RENDERIZAÇÃO DA TABELA ================= */
function getInteresseBadgeHtml(interesse) {
  const val = String(interesse || '').trim();
  if (!val) return '';
  const low = val.toLowerCase();
  const cls = low.includes('quente') || low.includes('alto') ? 'danger' : (low.includes('morn') || low.includes('méd') || low.includes('med') ? 'warn' : 'ok');
  return `<span class="urgency-pill ${cls}" style="margin-right:4px;">${escapeHtmlSafe(val)}</span>`;
}

function getRetornoBadgeHtml(retornoData, retornoHora, isConv) {
  if (isConv || !retornoData) return '';
  const today = typeof todayStr === 'function' ? todayStr() : new Date().toISOString().slice(0, 10);
  const cls = retornoData < today ? 'danger' : (retornoData === today ? 'warn' : 'ok');
  const label = retornoData < today ? `Retorno atrasado (${fmtBR(retornoData)})` : (retornoData === today ? `Retorno hoje${retornoHora ? ' ' + retornoHora : ''}` : `Retorno ${fmtBR(retornoData)}`);
  return `<span class="urgency-pill ${cls}" style="margin-top:4px;">📅 ${escapeHtmlSafe(label)}</span>`;
}

function renderProspeccoesTable() {
  syncProspeccaoCityDatalist();
  updateProspQuickCounts();

  const totalVisitas = (allProspeccoes || []).length;
  const convertidas = (allProspeccoes || []).filter(p => Boolean(p.convertido_lead_id)).length;
  const pendentes = totalVisitas - convertidas;
  const taxaConv = totalVisitas > 0 ? ((convertidas / totalVisitas) * 100).toFixed(1) : '0.0';

  const kpiEl = document.getElementById('prospSummaryKpis');
  if (kpiEl) {
    kpiEl.innerHTML = `
      <div class="kpi-card cyber-glow"><div class="kpi-head"><span class="kpi-title">Total de Visitas</span><span>🚶</span></div><div class="kpi-val">${totalVisitas}</div><div class="kpi-sub">Prospecções registradas</div></div>
      <div class="kpi-card amber cyber-glow"><div class="kpi-head"><span class="kpi-title">Aguardando Conversão</span><span>⏳</span></div><div class="kpi-val">${pendentes}</div><div class="kpi-sub">Prontas para virar Lead</div></div>
      <div class="kpi-card green cyber-glow"><div class="kpi-head"><span class="kpi-title">Convertidas em Lead</span><span>🚀</span></div><div class="kpi-val">${convertidas}</div><div class="kpi-sub">Enviadas para o funil</div></div>
      <div class="kpi-card purple cyber-glow"><div class="kpi-head"><span class="kpi-title">Conversão Visita → Lead</span><span>🎯</span></div><div class="kpi-val">${taxaConv}%</div><div class="kpi-sub">Aproveitamento de campo</div></div>
    `;
  }

  const filtered = getFilteredProspeccoes();
  const cntInd = document.getElementById('prospCountIndicator');
  if (cntInd) cntInd.textContent = `${filtered.length} visita(s) exibida(s)`;

  const tbody = document.getElementById('prospTableBody');
  if (!tbody) return;

  tbody.innerHTML = filtered.length ? filtered.map(p => {
    const ext = extractProspFields(p);
    const isConv = Boolean(p.convertido_lead_id);
    const linkedLead = isConv ? (allLeads || []).find(l => Number(l.id) === Number(p.convertido_lead_id)) : null;
    const cntName = typeof getContadorNameById === 'function' ? getContadorNameById(p.contador_id) : '';
    const days = getDaysSinceVisit(p.data_visita);
    const ageClass = days >= 14 ? 'danger' : (days >= 7 ? 'warn' : 'ok');
    const ageBadge = !isConv ? `<span class="urgency-pill ${ageClass}" style="margin-top:4px;">${days === 0 ? 'Hoje' : `há ${days}d`}</span>` : '';

    const statusBadge = isConv
      ? `<span class="badge st-Fechado" style="cursor:pointer;" title="Abrir Ficha do Lead" onclick="${linkedLead ? `openClientProfile(${linkedLead.id})` : ''}">✅ Lead #${p.convertido_lead_id}</span>`
      : `<span class="badge st-Negociando">⏳ Em Prospecção</span>${ageBadge}${getRetornoBadgeHtml(ext.retorno_data, ext.retorno_hora, isConv)}`;

    const safeTelJs = escapeJsStr(p.telefone || '');
    const safeContatoJs = escapeJsStr(p.contato || '');

    const metaChips = [
      ext.sistema_atual ? `<span class="tag-pill" style="font-size:10px;margin-right:4px;">💻 ${escapeHtmlSafe(ext.sistema_atual)}</span>` : '',
      ext.interesse ? getInteresseBadgeHtml(ext.interesse) : ''
    ].filter(Boolean).join('');

    return `
      <tr class="prosp-row-clickable ${isConv ? 'prosp-row-convertida' : 'prosp-row-pendente'}" onclick="handleProspRowClick(event, ${p.id})" title="Clique para abrir a Ficha 360º">
        <td style="white-space:nowrap;"><strong>${fmtBR(p.data_visita)}</strong></td>
        <td>
          <div class="lead-client-cell">
            <div class="lead-avatar">${getInitials(p.nome_empresa || p.contato)}</div>
            <div>
              <strong>${escapeHtmlSafe(p.nome_empresa)}</strong><br>
              <small style="color:var(--text-secondary)">👤 ${escapeHtmlSafe(p.contato)}</small>
              ${ext.cnpj ? `<br><small style="color:var(--text-muted)">🧾 ${escapeHtmlSafe(ext.cnpj)}</small>` : ''}
              ${p.endereco ? `<br><small class="prosp-addr-sub">📍 ${escapeHtmlSafe(p.endereco)}</small>` : ''}
            </div>
          </div>
        </td>
        <td style="white-space:nowrap;">
          <div>${escapeHtmlSafe(p.telefone || '—')}</div>
          ${p.telefone ? `<button type="button" class="prosp-whats-inline" onclick="openWhatsApp('${safeTelJs}','${safeContatoJs}')">💬 WhatsApp</button>` : ''}
        </td>
        <td><strong>${escapeHtmlSafe(normalizeCityName(p.cidade) || '—')}</strong></td>
        <td>${cntName ? `<span class="tag-pill">🧮 ${escapeHtmlSafe(cntName)}</span>` : '<span style="color:var(--text-muted)">Direto</span>'}</td>
        <td style="max-width:250px;">
          ${metaChips ? `<div style="margin-bottom:4px;">${metaChips}</div>` : ''}
          ${ext.cleanObs ? escapeHtmlSafe(ext.cleanObs) : (!metaChips ? '<span style="color:var(--text-muted)">—</span>' : '')}
        </td>
        <td>${statusBadge}</td>
        <td style="white-space:nowrap;">
          <div class="prosp-actions-group">
            <button type="button" class="btn btn-outline btn-sm" title="Ficha 360º" onclick="openProspeccao360Modal(${p.id})">👁️ 360°</button>
            ${!isConv
              ? `<button type="button" class="btn btn-primary btn-sm" title="Gerar Lead" onclick="convertProspeccaoToLead(${p.id})">🚀 Lead</button>`
              : `<button type="button" class="btn btn-success btn-sm" title="Ver Lead Gerado" onclick="${linkedLead ? `openClientProfile(${linkedLead.id})` : `notify('Lead #${p.convertido_lead_id} não encontrado na lista ativa.','info')`}">✅ Ver</button>`
            }
            <button type="button" class="btn btn-outline btn-sm" title="Editar Visita" onclick="openProspeccaoModal(${p.id})">✏️</button>
            <button type="button" class="btn btn-danger btn-sm" title="Excluir Visita" onclick="deleteProspeccao(${p.id})">🗑️</button>
          </div>
        </td>
      </tr>
    `;
  }).join('') : '<tr><td colspan="8" style="text-align:center;color:var(--text-secondary);padding:20px;">Nenhuma visita de prospecção encontrada.</td></tr>';
}

/* ================= CADASTRO / EDIÇÃO DE NOVA VISITA ================= */
function fillProspQuickObs(text) {
  const el = document.getElementById('p_observacao');
  if (!el) return;
  const current = el.value.trim();
  if (!current) {
    el.value = text;
  } else if (!current.toLowerCase().includes(text.toLowerCase())) {
    el.value = `${current} • ${text}`;
  }
  el.focus();
}

function updateProspDupBanner() {
  const banner = document.getElementById('prospDupWarning');
  if (!banner) return;
  const id = document.getElementById('prospId')?.value || null;
  const emp = document.getElementById('p_nome_empresa')?.value || '';
  const tel = document.getElementById('p_telefone')?.value || '';
  const cnpj = document.getElementById('p_cnpj')?.value || '';
  const dup = findPossibleDuplicateProsp(emp, tel, id, cnpj);
  if (dup) {
    banner.style.display = 'flex';
    banner.innerHTML = `⚠️ Possível visita já cadastrada: <strong>${escapeHtmlSafe(dup.nome_empresa)}</strong> (${fmtBR(dup.data_visita)}). Você ainda pode salvar se for um novo retorno.`;
  } else {
    banner.style.display = 'none';
    banner.innerHTML = '';
  }
}

function setProspInputValue(id, val) {
  const el = document.getElementById(id);
  if (el) el.value = val ?? '';
}

function openProspeccaoModal(id = null) {
  syncProspeccaoCityDatalist();
  document.getElementById('prospeccaoForm').reset();
  setProspInputValue('prospId', '');
  setProspInputValue('prospClientIdHidden', '');
  setProspInputValue('p_data_visita', todayStr());
  setProspInputValue('p_contador_id', '');
  const fb = document.getElementById('prospCnpjFeedback');
  if (fb) fb.textContent = '';

  const details = document.getElementById('prospExtraDetails');
  if (details) details.open = false;

  document.getElementById('prospModalTitle').textContent = '🚶 Nova Visita de Prospecção';
  const sub = document.getElementById('prospModalSubtitle');
  if (sub) sub.textContent = 'Registro completo sincronizado com o App de Campo (app.html)';
  const btnAndLead = document.getElementById('btnSaveProspAndLead');
  if (btnAndLead) btnAndLead.style.display = id ? 'none' : 'inline-flex';

  if (id) {
    const p = (allProspeccoes || []).find(x => Number(x.id) === Number(id));
    if (p) {
      const ext = extractProspFields(p);
      document.getElementById('prospModalTitle').textContent = `✏️ Editar Visita — ${p.nome_empresa}`;
      setProspInputValue('prospId', p.id);
      setProspInputValue('prospClientIdHidden', ext.cid || '');
      setProspInputValue('p_data_visita', p.data_visita || todayStr());
      setProspInputValue('p_contato', p.contato || '');
      setProspInputValue('p_nome_empresa', p.nome_empresa || '');
      setProspInputValue('p_telefone', p.telefone || '');
      setProspInputValue('p_cidade', normalizeCityName(p.cidade || ''));
      setProspInputValue('p_contador_id', p.contador_id || '');
      setProspInputValue('p_endereco', p.endereco || '');
      setProspInputValue('p_observacao', ext.cleanObs || '');

      // Campos extras compatíveis com app.html
      setProspInputValue('p_cnpj', ext.cnpj || '');
      setProspInputValue('p_cpf_representante', ext.cpf_representante || '');
      setProspInputValue('p_sistema_atual', ext.sistema_atual || '');
      setProspInputValue('p_cnae', ext.cnae || '');
      setProspInputValue('p_ie', ext.ie || '');
      setProspInputValue('p_segmento', ext.segmento || '');
      setProspInputValue('p_pdvs', ext.pdvs || '');
      setProspInputValue('p_resultado_visita', ext.resultado_visita || '');
      setProspInputValue('p_interesse', ext.interesse || '');
      setProspInputValue('p_proxima_acao', ext.proxima_acao || '');
      setProspInputValue('p_retorno_data', ext.retorno_data || '');
      setProspInputValue('p_retorno_hora', ext.retorno_hora || '');

      if (details && (ext.cnpj || ext.cpf_representante || ext.sistema_atual || ext.cnae || ext.ie)) {
        details.open = true;
      }
    }
  }
  updateProspDupBanner();
  document.getElementById('prospeccaoModal').classList.add('open');
}

function closeProspeccaoModal() {
  document.getElementById('prospeccaoModal').classList.remove('open');
}

function findPossibleDuplicateProsp(nomeEmpresa, telefone, ignoreId = null, cnpj = '') {
  const digits = onlyDigitsProsp(telefone);
  const cnpjDigits = onlyDigitsProsp(cnpj);
  const empNorm = String(nomeEmpresa || '').trim().toLowerCase();
  if (digits.length < 8 && empNorm.length < 4 && cnpjDigits.length < 14) return null;
  return (allProspeccoes || []).find(p => {
    if (ignoreId && Number(p.id) === Number(ignoreId)) return false;
    const ext = extractProspFields(p);
    const pDigits = onlyDigitsProsp(p.telefone);
    const pCnpjDigits = onlyDigitsProsp(ext.cnpj);
    const sameCnpj = cnpjDigits.length === 14 && pCnpjDigits === cnpjDigits;
    const sameTel = digits.length >= 8 && pDigits.endsWith(digits.slice(-8));
    const sameName = empNorm.length >= 4 && String(p.nome_empresa || '').trim().toLowerCase() === empNorm;
    return sameCnpj || sameTel || sameName;
  }) || null;
}

async function saveProspeccao(e, convertAfter = false) {
  if (e && typeof e.preventDefault === 'function') e.preventDefault();
  const btnSave = document.getElementById('btnSaveProsp');
  const btnLead = document.getElementById('btnSaveProspAndLead');
  if (btnSave) btnSave.disabled = true;
  if (btnLead) btnLead.disabled = true;

  try {
    const id = document.getElementById('prospId').value;
    const existing = id ? (allProspeccoes || []).find(x => Number(x.id) === Number(id)) : null;
    const existingExt = existing ? extractProspFields(existing) : { meta: {}, cid: '' };

    const nomeEmpresa = document.getElementById('p_nome_empresa').value.trim().toUpperCase();
    const contato = document.getElementById('p_contato').value.trim().toUpperCase();
    const telefone = document.getElementById('p_telefone').value.trim();
    const cnpj = (document.getElementById('p_cnpj')?.value || '').trim();
    const cpfRep = (document.getElementById('p_cpf_representante')?.value || '').trim();
    const sistemaAtual = (document.getElementById('p_sistema_atual')?.value || '').trim().toUpperCase();
    const cnae = (document.getElementById('p_cnae')?.value || '').trim();
    const ie = (document.getElementById('p_ie')?.value || '').trim();
    const segmento = (document.getElementById('p_segmento')?.value || '').trim();
    const pdvsRaw = (document.getElementById('p_pdvs')?.value || '').trim();
    const pdvs = pdvsRaw ? Number(pdvsRaw) : null;
    const resultadoVisita = (document.getElementById('p_resultado_visita')?.value || '').trim();
    const interesse = (document.getElementById('p_interesse')?.value || '').trim();
    const proximaAcao = (document.getElementById('p_proxima_acao')?.value || '').trim();
    const retornoData = (document.getElementById('p_retorno_data')?.value || '').trim() || null;
    const retornoHora = (document.getElementById('p_retorno_hora')?.value || '').trim() || null;
    const cleanObs = (document.getElementById('p_observacao')?.value || '').trim();

    const dup = findPossibleDuplicateProsp(nomeEmpresa, telefone, id || null, cnpj);
    if (dup) {
      const ok = confirm(`Possível visita duplicada encontrada: "${dup.nome_empresa}" (${fmtBR(dup.data_visita)}). Deseja salvar mesmo assim?`);
      if (!ok) return;
    }

    const cidToKeep = (document.getElementById('prospClientIdHidden')?.value || existingExt.cid || '').trim();
    const metaPayload = {
      ...existingExt.meta,
      cid: cidToKeep || undefined,
      cnpj: cnpj || undefined,
      cpf: cpfRep || undefined,
      sis: sistemaAtual || undefined,
      cnae: cnae || undefined,
      ie: ie || undefined,
      seg: segmento || undefined,
      pdv: pdvs !== null && !isNaN(pdvs) ? pdvs : undefined,
      res: resultadoVisita || undefined,
      int: interesse || undefined,
      acao: proximaAcao || undefined,
      ret: retornoData || undefined,
      hora: retornoHora || undefined
    };

    const obsFinal = buildCombinedObs(cleanObs, metaPayload);

    const payload = {
      user_id: currentUser.id,
      data_visita: document.getElementById('p_data_visita').value || todayStr(),
      contato,
      nome_empresa: nomeEmpresa,
      telefone,
      cidade: normalizeCityName(document.getElementById('p_cidade').value),
      contador_id: Number(document.getElementById('p_contador_id')?.value) || null,
      endereco: document.getElementById('p_endereco').value.trim() || null,
      observacao: obsFinal,
      // Colunas estendidas (removidas automaticamente se o banco ainda não tiver)
      cnpj: cnpj || null,
      cpf_representante: cpfRep || null,
      cnae: cnae || null,
      ie: ie || null,
      sistema_atual: sistemaAtual || null,
      segmento: segmento || null,
      pdvs: pdvs !== null && !isNaN(pdvs) ? pdvs : null,
      resultado_visita: resultadoVisita || null,
      interesse: interesse || null,
      proxima_acao: proximaAcao || null,
      retorno_data: retornoData,
      retorno_hora: retornoHora,
      updated_at: new Date().toISOString()
    };

    let savedId = id ? Number(id) : null;
    if (id) {
      const { error } = await updateProspeccaoSmart(Number(id), payload);
      if (error) return notify('Erro ao atualizar prospecção: ' + error.message, 'error', 6000);
      notify('Visita de prospecção atualizada!', 'success');
    } else {
      const { data, error } = await insertProspeccaoSmart(payload);
      if (error) return notify('Erro ao salvar prospecção: ' + error.message, 'error', 6000);
      savedId = data?.id || null;
      notify('Visita de prospecção registrada com sucesso!', 'success');
    }

    closeProspeccaoModal();
    await loadData();
    if (convertAfter && savedId) convertProspeccaoToLead(savedId);
  } finally {
    if (btnSave) btnSave.disabled = false;
    if (btnLead) btnLead.disabled = false;
  }
}

async function saveProspeccaoAndConvert() {
  const form = document.getElementById('prospeccaoForm');
  if (form && !form.reportValidity()) return;
  await saveProspeccao(null, true);
}

async function deleteProspeccao(id) {
  if (!confirm('Deseja realmente excluir este registro de prospecção?')) return;
  const { error } = await sbClient.from('prospeccoes').delete().eq('id', id);
  if (error) return notify('Erro ao excluir prospecção: ' + error.message, 'error');
  notify('Prospecção excluída.', 'info');
  await loadData();
}

function convertProspeccaoToLead(prospId) {
  const p = (allProspeccoes || []).find(x => Number(x.id) === Number(prospId));
  if (!p) return;

  const ext = extractProspFields(p);
  openLeadModal(null, 1);

  document.getElementById('sourceProspeccaoId').value = p.id;
  document.getElementById('modalTitle').textContent = `🚀 Gerar Lead — ${p.nome_empresa}`;
  document.getElementById('modalSubTitle').textContent = `Dados importados da visita de prospecção (${fmtBR(p.data_visita)}). Complete os demais dados comerciais.`;

  document.getElementById('f_data_cadastro').value = p.data_visita || todayStr();
  document.getElementById('f_nome_lead').value = p.contato || '';
  document.getElementById('f_empresa').value = p.nome_empresa || '';
  document.getElementById('f_telefone').value = p.telefone || '';
  document.getElementById('f_whatsapp').value = p.telefone || '';
  document.getElementById('f_cidade').value = normalizeCityName(p.cidade || '');
  document.getElementById('f_endereco').value = p.endereco || '';
  if (document.getElementById('f_cnpj') && ext.cnpj) {
    document.getElementById('f_cnpj').value = ext.cnpj;
  }
  const obsExtras = [
    ext.cleanObs,
    ext.sistema_atual ? `Sistema atual: ${ext.sistema_atual}` : '',
    ext.segmento ? `Segmento: ${ext.segmento}` : '',
    ext.pdvs ? `PDVs: ${ext.pdvs}` : '',
    ext.proxima_acao ? `Próx. ação: ${ext.proxima_acao}` : ''
  ].filter(Boolean).join(' • ');
  document.getElementById('f_observacoes').value = obsExtras;
  document.getElementById('f_origem').value = p.contador_id ? 'Contador' : 'Prospecção';
  document.getElementById('f_contador_id').value = p.contador_id || '';
  if (document.getElementById('f_proximo_contato') && ext.retorno_data) {
    document.getElementById('f_proximo_contato').value = ext.retorno_data;
  }

  notify('Dados da prospecção carregados! Complete as informações do Lead e clique em Salvar.', 'info', 4500);
}

function exportProspeccoesCSV() {
  const headers = [
    'Data_Visita','Contato','Nome_Empresa','CNPJ','Telefone','Cidade','Contador_Indicador',
    'Endereco','Sistema_Atual','Segmento','PDVs','Interesse','Retorno_Data','Observacao','Status_Conversao'
  ];
  const rows = getFilteredProspeccoes().map(p => {
    const ext = extractProspFields(p);
    return [
      p.data_visita, p.contato, p.nome_empresa, ext.cnpj, p.telefone, normalizeCityName(p.cidade),
      getContadorNameById(p.contador_id) || 'Direto',
      p.endereco || '', ext.sistema_atual, ext.segmento, ext.pdvs, ext.interesse, ext.retorno_data,
      ext.cleanObs || '', p.convertido_lead_id ? `Convertido (Lead #${p.convertido_lead_id})` : 'Pendente'
    ];
  });
  downloadCSV('visitas_prospeccao_crm.csv', headers, rows);
}

/* ==========================================================================
   IMPRESSÃO INTELIGENTE DE PROSPECÇÕES (A4 / PDF)
   ========================================================================== */
function syncProspeccoesPrintContadorOptions() {
  const src = document.getElementById('pContadorFilter');
  const dst = document.getElementById('pp_contador');
  if (!src || !dst) return;
  const current = dst.value;
  dst.innerHTML = src.innerHTML;
  if (current) dst.value = current;
}

function openProspeccoesPrintModal() {
  const modal = document.getElementById('prospeccoesPrintModal');
  if (!modal) return;
  syncProspeccoesPrintContadorOptions();

  const setIfEmpty = (dstId, srcId) => {
    const dst = document.getElementById(dstId);
    const src = document.getElementById(srcId);
    if (dst && src && !dst.value && src.value) dst.value = src.value;
  };
  setIfEmpty('pp_busca', 'pBusca');
  setIfEmpty('pp_cidade', 'pCidade');
  setIfEmpty('pp_contador', 'pContadorFilter');
  setIfEmpty('pp_status', 'pStatusConv');
  setIfEmpty('pp_data_ini', 'pDataIni');
  setIfEmpty('pp_data_fim', 'pDataFim');

  updateProspeccoesPrintPreview();
  modal.classList.add('open');
}

function closeProspeccoesPrintModal() {
  document.getElementById('prospeccoesPrintModal')?.classList.remove('open');
}

function resetProspeccoesPrintFilters() {
  ['pp_data_ini', 'pp_data_fim', 'pp_cidade', 'pp_status', 'pp_origem', 'pp_contador', 'pp_busca'].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.value = '';
  });
  if (document.getElementById('pp_ordem')) document.getElementById('pp_ordem').value = 'data_desc';
  if (document.getElementById('pp_agrupar')) document.getElementById('pp_agrupar').value = 'flat';
  ['pp_sec_kpis', 'pp_col_tel', 'pp_col_cnt', 'pp_col_obs', 'pp_col_status'].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.checked = true;
  });
  if (document.getElementById('pp_col_end')) document.getElementById('pp_col_end').checked = false;

  document.querySelectorAll('#prospeccoesPrintModal .rep-quick-btn').forEach(b => {
    b.classList.toggle('active', b.dataset.pp === 'tudo');
  });
  updateProspeccoesPrintPreview();
}

function setProspeccoesPrintQuickPeriod(preset, btnEl) {
  const now = new Date();
  const toISO = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  let ini = '';
  let fim = '';

  if (preset === 'hoje') {
    ini = fim = toISO(now);
  } else if (preset === '7d') {
    fim = toISO(now);
    const d7 = new Date(now);
    d7.setDate(d7.getDate() - 6);
    ini = toISO(d7);
  } else if (preset === 'mes_atual') {
    ini = toISO(new Date(now.getFullYear(), now.getMonth(), 1));
    fim = toISO(new Date(now.getFullYear(), now.getMonth() + 1, 0));
  } else if (preset === 'mes_anterior') {
    ini = toISO(new Date(now.getFullYear(), now.getMonth() - 1, 1));
    fim = toISO(new Date(now.getFullYear(), now.getMonth(), 0));
  }

  if (document.getElementById('pp_data_ini')) document.getElementById('pp_data_ini').value = ini;
  if (document.getElementById('pp_data_fim')) document.getElementById('pp_data_fim').value = fim;

  document.querySelectorAll('#prospeccoesPrintModal .rep-quick-btn').forEach(b => b.classList.remove('active'));
  if (btnEl) btnEl.classList.add('active');
  updateProspeccoesPrintPreview();
}

function getFilteredProspeccoesForPrint() {
  const base = Array.isArray(allProspeccoes) ? allProspeccoes : [];
  const q = (document.getElementById('pp_busca')?.value || '').trim().toLowerCase();
  const qDigits = typeof normalizeSearchDigits === 'function' ? normalizeSearchDigits(q) : q.replace(/\D/g, '');
  const cid = (document.getElementById('pp_cidade')?.value || '').trim().toLowerCase();
  const stConv = document.getElementById('pp_status')?.value || '';
  const origem = document.getElementById('pp_origem')?.value || '';
  const cntId = document.getElementById('pp_contador')?.value || '';
  const di = document.getElementById('pp_data_ini')?.value || '';
  const df = document.getElementById('pp_data_fim')?.value || '';
  const ordem = document.getElementById('pp_ordem')?.value || 'data_desc';

  const list = base.filter(p => {
    const ext = extractProspFields(p);
    if (cid && !(p.cidade || '').toLowerCase().includes(cid)) return false;
    if (cntId && String(p.contador_id || '') !== String(cntId)) return false;
    if (origem === 'CONTADOR' && !p.contador_id) return false;
    if (origem === 'DIRETO' && p.contador_id) return false;
    if (stConv === 'PENDENTE' && p.convertido_lead_id) return false;
    if (stConv === 'CONVERTIDA' && !p.convertido_lead_id) return false;
    if (di && (p.data_visita || '') < di) return false;
    if (df && (p.data_visita || '') > df) return false;
    if (q) {
      const cntName = typeof getContadorNameById === 'function' ? (getContadorNameById(p.contador_id) || '') : '';
      const textMatch = [p.nome_empresa, p.contato, p.cidade, p.endereco, ext.cleanObs, ext.cnpj, ext.sistema_atual, cntName]
        .some(v => String(v || '').toLowerCase().includes(q));
      const phoneMatch = qDigits.length >= 2 && (typeof normalizeSearchDigits === 'function' ? normalizeSearchDigits(p.telefone) : onlyDigitsProsp(p.telefone)).includes(qDigits);
      if (!textMatch && !phoneMatch) return false;
    }
    return true;
  });

  list.sort((a, b) => {
    if (ordem === 'data_asc') return String(a.data_visita || '').localeCompare(String(b.data_visita || ''));
    if (ordem === 'cidade_asc') return normalizeCityName(a.cidade).localeCompare(normalizeCityName(b.cidade), 'pt-BR');
    if (ordem === 'empresa_asc') return String(a.nome_empresa || '').localeCompare(String(b.nome_empresa || ''), 'pt-BR');
    if (ordem === 'status_asc') return (a.convertido_lead_id ? 1 : 0) - (b.convertido_lead_id ? 1 : 0);
    return String(b.data_visita || '').localeCompare(String(a.data_visita || ''));
  });

  return list;
}

function updateProspeccoesPrintPreview() {
  const box = document.getElementById('pp_preview_count');
  if (!box) return;
  const list = getFilteredProspeccoesForPrint();
  const conv = list.filter(p => Boolean(p.convertido_lead_id)).length;
  const pend = list.length - conv;
  const taxa = list.length > 0 ? ((conv / list.length) * 100).toFixed(1) : '0.0';
  box.textContent = `${list.length} visita(s) selecionada(s) • ${pend} pendente(s) • ${conv} convertida(s) (${taxa}%)`;
}

function executeProspeccoesPrintReport() {
  const list = getFilteredProspeccoesForPrint();
  const sheet = document.getElementById('printOnlySheet');
  if (!sheet) return;

  const showKpis = !!document.getElementById('pp_sec_kpis')?.checked;
  const showTel = !!document.getElementById('pp_col_tel')?.checked;
  const showCnt = !!document.getElementById('pp_col_cnt')?.checked;
  const showEnd = !!document.getElementById('pp_col_end')?.checked;
  const showObs = !!document.getElementById('pp_col_obs')?.checked;
  const showStatus = !!document.getElementById('pp_col_status')?.checked;
  const groupByCity = (document.getElementById('pp_agrupar')?.value || 'flat') === 'cidade';

  const total = list.length;
  const conv = list.filter(p => Boolean(p.convertido_lead_id)).length;
  const pend = total - conv;
  const taxa = total > 0 ? ((conv / total) * 100).toFixed(1) : '0.0';

  const filterChips = [];
  const di = document.getElementById('pp_data_ini')?.value || '';
  const df = document.getElementById('pp_data_fim')?.value || '';
  const cid = document.getElementById('pp_cidade')?.value?.trim() || '';
  const stConv = document.getElementById('pp_status')?.value || '';
  const origem = document.getElementById('pp_origem')?.value || '';
  const cntId = document.getElementById('pp_contador')?.value || '';
  const busca = document.getElementById('pp_busca')?.value?.trim() || '';

  if (di || df) filterChips.push(`Período: ${di ? fmtBR(di) : 'Início'} até ${df ? fmtBR(df) : 'Atual'}`);
  if (cid) filterChips.push(`Cidade: ${cid}`);
  if (stConv) filterChips.push(`Status: ${stConv === 'PENDENTE' ? 'Aguardando Conversão' : 'Já Gerou Lead'}`);
  if (origem) filterChips.push(`Origem: ${origem === 'CONTADOR' ? 'Contador' : 'Direto'}`);
  if (cntId && typeof getContadorNameById === 'function') filterChips.push(`Contador: ${getContadorNameById(cntId)}`);
  if (busca) filterChips.push(`Busca: "${busca}"`);

  const headers = [
    '<th>#</th>',
    '<th>Data</th>',
    '<th>Empresa / Contato</th>',
    showTel ? '<th>Telefone</th>' : '',
    '<th>Cidade</th>',
    showCnt ? '<th>Contador</th>' : '',
    showEnd ? '<th>Endereço</th>' : '',
    showObs ? '<th>Observação</th>' : '',
    showStatus ? '<th>Status</th>' : ''
  ].filter(Boolean).join('');

  const renderRow = (p, idx) => {
    const ext = extractProspFields(p);
    const cntName = typeof getContadorNameById === 'function' ? (getContadorNameById(p.contador_id) || 'Direto') : 'Direto';
    const statusTxt = p.convertido_lead_id ? `Convertida (Lead #${p.convertido_lead_id})` : 'Em Prospecção';
    return `
      <tr>
        <td>${idx + 1}</td>
        <td style="white-space:nowrap;">${escapeHtmlSafe(typeof fmtBR === 'function' ? fmtBR(p.data_visita) : (p.data_visita || ''))}</td>
        <td><strong>${escapeHtmlSafe(p.nome_empresa || '')}</strong><br><span style="font-size:7pt;color:#475569;">${escapeHtmlSafe(p.contato || '')}${ext.cnpj ? ' • ' + escapeHtmlSafe(ext.cnpj) : ''}</span></td>
        ${showTel ? `<td style="white-space:nowrap;">${escapeHtmlSafe(p.telefone || '—')}</td>` : ''}
        <td>${escapeHtmlSafe(normalizeCityName(p.cidade) || '—')}</td>
        ${showCnt ? `<td>${escapeHtmlSafe(cntName)}</td>` : ''}
        ${showEnd ? `<td>${escapeHtmlSafe(p.endereco || '—')}</td>` : ''}
        ${showObs ? `<td>${escapeHtmlSafe(ext.cleanObs || '—')}</td>` : ''}
        ${showStatus ? `<td style="white-space:nowrap;font-weight:700;">${escapeHtmlSafe(statusTxt)}</td>` : ''}
      </tr>
    `;
  };

  let bodyHtml = '';
  if (!list.length) {
    const colCount = headers.split('<th>').length - 1;
    bodyHtml = `<table class="print-sheet-table"><thead><tr>${headers}</tr></thead><tbody><tr><td colspan="${colCount}" style="text-align:center;padding:12px;">Nenhuma visita encontrada para os filtros selecionados.</td></tr></tbody></table>`;
  } else if (groupByCity) {
    const groups = new Map();
    list.forEach(p => {
      const key = normalizeCityName(p.cidade) || 'Sem Cidade';
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(p);
    });
    bodyHtml = Array.from(groups.entries()).map(([city, items]) => {
      const cityConv = items.filter(x => Boolean(x.convertido_lead_id)).length;
      const cityPend = items.length - cityConv;
      return `
        <div class="print-sheet-section-title">Cidade: ${escapeHtmlSafe(city)} (${items.length} visita(s) • ${cityPend} pendente(s) • ${cityConv} convertida(s))</div>
        <table class="print-sheet-table">
          <thead><tr>${headers}</tr></thead>
          <tbody>${items.map((p, i) => renderRow(p, i)).join('')}</tbody>
        </table>
      `;
    }).join('');
  } else {
    bodyHtml = `
      <table class="print-sheet-table">
        <thead><tr>${headers}</tr></thead>
        <tbody>${list.map((p, i) => renderRow(p, i)).join('')}</tbody>
      </table>
    `;
  }

  const nowStr = new Date().toLocaleString('pt-BR');
  sheet.innerHTML = `
    <div class="print-sheet-header">
      <div>
        <h1>RELATÓRIO DE VISITAS DE PROSPECÇÃO — BEMASOFT</h1>
        <p>${filterChips.length ? escapeHtmlSafe(filterChips.join(' • ')) : 'Filtros: Todas as visitas registradas'}</p>
      </div>
      <div class="print-sheet-meta">
        <strong>Emitido em:</strong> ${escapeHtmlSafe(nowStr)}<br>
        <strong>Total exibido:</strong> ${total} visita(s)
      </div>
    </div>
    ${showKpis ? `
      <table class="print-sheet-table" style="margin-bottom:8px;">
        <tbody>
          <tr>
            <td><strong>Total de Visitas:</strong> ${total}</td>
            <td><strong>Aguardando Conversão:</strong> ${pend}</td>
            <td><strong>Convertidas em Lead:</strong> ${conv}</td>
            <td><strong>Taxa de Conversão:</strong> ${taxa}%</td>
          </tr>
        </tbody>
      </table>
    ` : ''}
    ${bodyHtml}
  `;

  closeProspeccoesPrintModal();
  setTimeout(() => window.print(), 120);
}

/* ==========================================================================
   FICHA 360º DA PROSPECÇÃO
   ========================================================================== */
function handleProspRowClick(event, prospId) {
  if (!event || !event.target) return;
  if (event.target.closest('button, a, input, select, textarea, .badge, .prosp-actions-group, .prosp-whats-inline')) {
    return;
  }
  openProspeccao360Modal(prospId);
}

function copyProspInfo(text, label = 'Informação') {
  const val = String(text || '').trim();
  if (!val) return notify(`${label} indisponível para copiar.`, 'info');
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(val)
      .then(() => notify(`${label} copiado!`, 'success'))
      .catch(() => notify(`Não foi possível copiar ${label.toLowerCase()}.`, 'info'));
  } else {
    notify(val, 'info');
  }
}

function copyProspResumo(prospId) {
  const p = (allProspeccoes || []).find(x => Number(x.id) === Number(prospId));
  if (!p) return;
  const ext = extractProspFields(p);
  const cntName = typeof getContadorNameById === 'function' ? (getContadorNameById(p.contador_id) || 'Direto') : 'Direto';
  const resumo = [
    `Empresa: ${p.nome_empresa || '—'}`,
    ext.cnpj ? `CNPJ: ${ext.cnpj}` : '',
    `Contato: ${p.contato || '—'}`,
    `Telefone: ${p.telefone || '—'}`,
    `Cidade: ${normalizeCityName(p.cidade) || '—'}`,
    `Endereço: ${p.endereco || '—'}`,
    ext.sistema_atual ? `Sistema Atual: ${ext.sistema_atual}` : '',
    ext.interesse ? `Interesse: ${ext.interesse}` : '',
    ext.retorno_data ? `Retorno: ${fmtBR(ext.retorno_data)}${ext.retorno_hora ? ' ' + ext.retorno_hora : ''}` : '',
    `Origem: ${cntName}`,
    `Data da Visita: ${fmtBR(p.data_visita)}`,
    ext.cleanObs ? `Observações: ${ext.cleanObs}` : ''
  ].filter(Boolean).join('\n');
  copyProspInfo(resumo, 'Resumo da visita');
}

function openProspeccao360Modal(prospId) {
  const modal = document.getElementById('prospeccao360Modal');
  if (!modal) return;
  const p = (allProspeccoes || []).find(x => Number(x.id) === Number(prospId));
  if (!p) return notify('Visita de prospecção não encontrada.', 'error');

  const ext = extractProspFields(p);
  const isConv = Boolean(p.convertido_lead_id);
  const linkedLead = isConv ? (allLeads || []).find(l => Number(l.id) === Number(p.convertido_lead_id)) : null;
  const contador = p.contador_id ? (allContadores || []).find(c => Number(c.id) === Number(p.contador_id)) : null;
  const cntName = contador ? contador.escritorio : (typeof getContadorNameById === 'function' ? getContadorNameById(p.contador_id) : '');
  const days = getDaysSinceVisit(p.data_visita);
  const cidadeNorm = normalizeCityName(p.cidade) || '—';
  const urgClass = isConv ? 'ok' : (days >= 14 ? 'danger' : (days >= 7 ? 'warn' : 'ok'));
  const urgLabel = isConv ? 'Convertida' : (days === 0 ? 'Hoje' : `Há ${days}d`);

  const headerTitle = document.getElementById('p360HeaderTitle');
  const headerActions = document.getElementById('p360HeaderActions');
  const bodyEl = document.getElementById('p360Body');

  const safeTelJs = escapeJsStr(p.telefone || '');
  const safeContatoJs = escapeJsStr(p.contato || '');
  const mapsQuery = encodeURIComponent([p.endereco, cidadeNorm, 'GO, Brasil'].filter(Boolean).join(', '));
  const mapsUrl = `https://www.google.com/maps/search/?api=1&query=${mapsQuery}`;

  if (headerTitle) {
    headerTitle.innerHTML = `🚶 ${escapeHtmlSafe(String(p.nome_empresa || 'PROSPECÇÃO').toUpperCase())} — <span class="badge ${isConv ? 'st-Fechado' : 'st-Negociando'}">${isConv ? `✅ Lead #${p.convertido_lead_id}` : '⏳ Em Prospecção'}</span>`;
  }

  if (headerActions) {
    headerActions.innerHTML = `
      <a class="btn btn-outline btn-sm" target="_blank" rel="noopener" href="${mapsUrl}">🗺️ Maps</a>
      ${p.telefone ? `<button type="button" class="btn btn-success btn-sm" onclick="openWhatsApp('${safeTelJs}','${safeContatoJs}')">💬 WhatsApp</button>` : ''}
      <button type="button" class="btn btn-primary btn-sm" onclick="closeProspeccao360Modal();openProspeccaoModal(${p.id})">✏️ Editar Cadastro</button>
      <button type="button" class="btn btn-outline btn-sm p360-close-btn" onclick="closeProspeccao360Modal()" aria-label="Fechar">✕</button>
    `;
  }

  const progressPct = isConv ? 100 : (days >= 14 ? 40 : 65);
  const progressSummary = isConv
    ? `Etapa concluída • Vinculada ao Lead #${p.convertido_lead_id}`
    : (days >= 14 ? 'Atenção: visita há 14+ dias sem conversão' : 'Pronta para follow-up ou conversão em Lead');

  const timelineItems = [];
  timelineItems.push({
    date: p.data_visita ? fmtBR(p.data_visita) : '—',
    icone: '📍',
    title: 'Visita de Prospecção (Relacionamento em Campo)',
    desc: ext.cleanObs
      ? escapeHtmlSafe(ext.cleanObs).replace(/\r?\n/g, '<br>')
      : 'Visita registrada sem observações adicionais.',
    cor: 'var(--bema-cyan-bright)'
  });
  if (cntName) {
    timelineItems.push({
      date: p.data_visita ? fmtBR(p.data_visita) : '—',
      icone: '🧮',
      title: `Indicação Vinculada: ${escapeHtmlSafe(cntName)}`,
      desc: contador ? `Contador: ${escapeHtmlSafe(contador.contador_nome || '—')} • ${escapeHtmlSafe(contador.cidade || '')}` : 'Parceiro contábil vinculado.',
      cor: '#8B5CF6'
    });
  }
  if (isConv) {
    timelineItems.unshift({
      date: linkedLead && linkedLead.data_cadastro ? fmtBR(linkedLead.data_cadastro) : fmtBR(p.data_visita),
      icone: '🏆',
      title: `Convertida em Lead #${p.convertido_lead_id}`,
      desc: linkedLead
        ? `Status atual: <span class="badge st-${linkedLead.status}">${escapeHtmlSafe(linkedLead.status || 'Novo')}</span>${linkedLead.produto ? ` • ${escapeHtmlSafe(linkedLead.produto)}` : ''}`
        : 'Enviada para o funil comercial.',
      cor: 'var(--success)'
    });
  }

  if (bodyEl) {
    bodyEl.innerHTML = `
      <div class="cnt-profile-kpis">
        <div class="kpi-card ${isConv ? 'green' : 'amber'}">
          <div class="kpi-head"><span class="kpi-title">Status Conversão</span><span class="cnt-kpi-ico ${isConv ? 'green' : 'amber'}">${isConv ? '🏆' : '⏳'}</span></div>
          <div class="kpi-val cnt-kpi-val-sm">${isConv ? `Lead #${p.convertido_lead_id}` : 'Pendente'}</div>
          <div class="kpi-sub">${isConv ? 'No funil comercial' : 'Aguardando conversão'}</div>
        </div>

        <div class="kpi-card cyber-glow">
          <div class="kpi-head"><span class="kpi-title">Sistema / Interesse</span><span class="cnt-kpi-ico cyan">💻</span></div>
          <div class="kpi-val cnt-kpi-val-sm">${escapeHtmlSafe(ext.interesse || 'Não def.')}</div>
          <div class="kpi-sub">${escapeHtmlSafe(ext.sistema_atual || 'Sistema atual não informado')}</div>
        </div>

        <div class="kpi-card purple">
          <div class="kpi-head"><span class="kpi-title">Praça / Cidade</span><span class="cnt-kpi-ico purple">📍</span></div>
          <div class="kpi-val cnt-kpi-val-sm">${escapeHtmlSafe(cidadeNorm)}</div>
          <div class="kpi-sub">${escapeHtmlSafe(p.endereco || 'Endereço não informado')}</div>
        </div>

        <div class="kpi-card ${urgClass === 'danger' ? 'danger' : 'amber'}">
          <div class="kpi-head"><span class="kpi-title">Relacionamento</span><span class="cnt-kpi-ico amber">📅</span></div>
          <div class="kpi-val cnt-kpi-val-sm">${p.data_visita ? fmtBR(p.data_visita) : '—'}</div>
          <div class="kpi-sub"><span class="urgency-pill ${urgClass}">${urgLabel}</span></div>
        </div>
      </div>

      <div class="cnt-tier-progress-box">
        <div class="cnt-tier-progress-head">
          <span><strong>Estágio da Prospecção:</strong> ${isConv ? '✅ Convertida em Lead' : '⏳ Em Prospecção'}</span>
          <span>${escapeHtmlSafe(progressSummary)} (${progressPct}%)</span>
        </div>
        <div class="cnt-conv-track cnt-conv-track-full">
          <div class="cnt-conv-fill" style="width:${progressPct}%;"></div>
        </div>
      </div>

      <div class="cnt-profile-quickbar">
        ${!isConv
          ? `<button type="button" class="btn btn-success btn-sm" onclick="closeProspeccao360Modal();convertProspeccaoToLead(${p.id})">🚀 Gerar Lead</button>`
          : (linkedLead ? `<button type="button" class="btn btn-success btn-sm" onclick="closeProspeccao360Modal();openClientProfile(${linkedLead.id})">👁️ Abrir Ficha do Lead</button>` : '')
        }
        ${contador ? `<button type="button" class="btn btn-navy btn-sm" onclick="closeProspeccao360Modal();openContadorProfile(${contador.id})">🧮 Ver Ficha do Contador</button>` : ''}
        <button type="button" class="btn btn-outline btn-sm" onclick="copyProspResumo(${p.id})">📋 Copiar Resumo</button>
        <button type="button" class="btn btn-danger btn-sm" onclick="closeProspeccao360Modal();deleteProspeccao(${p.id})">🗑️ Excluir</button>
      </div>

      <div class="grid-2 cnt-profile-grid">
        <div class="form-section-card cnt-no-mb">
          <div class="form-section-title">🏢 Dados da Visita, Fiscal &amp; Migração</div>
          <div class="cnt-info-list">
            <div><strong>Empresa:</strong> ${escapeHtmlSafe(p.nome_empresa || '—')}</div>
            <div><strong>Contato:</strong> ${escapeHtmlSafe(p.contato || '—')}</div>
            <div><strong>CNPJ:</strong> ${escapeHtmlSafe(ext.cnpj || '—')}</div>
            <div><strong>CPF Rep.:</strong> ${escapeHtmlSafe(ext.cpf_representante || '—')}</div>
            <div><strong>IE / CNAE:</strong> ${escapeHtmlSafe(ext.ie || '—')} ${ext.cnae ? `• ${escapeHtmlSafe(ext.cnae)}` : ''}</div>
            <div><strong>Sistema Atual:</strong> ${escapeHtmlSafe(ext.sistema_atual || '—')}</div>
            <div><strong>Telefone / WhatsApp:</strong> ${escapeHtmlSafe(p.telefone || '—')}</div>
            <div><strong>Cidade:</strong> ${escapeHtmlSafe(cidadeNorm)}</div>
            <div><strong>Endereço:</strong> ${escapeHtmlSafe(p.endereco || '—')}</div>
            <div><strong>Contador Indicador:</strong> ${cntName ? `<span class="tag-pill">🧮 ${escapeHtmlSafe(cntName)}</span>` : 'Nenhum / Direto'}</div>
          </div>
        </div>

        <div class="form-section-card cnt-no-mb">
          <div class="form-section-title">📝 Qualificação, Retorno &amp; Observações</div>
          <div class="cnt-scroll-box">
            <div class="cnt-info-list" style="margin-bottom:8px;">
              <div><strong>Segmento / PDVs:</strong> ${escapeHtmlSafe(ext.segmento || '—')} ${ext.pdvs ? `(${escapeHtmlSafe(ext.pdvs)} PDV)` : ''}</div>
              <div><strong>Resultado:</strong> ${escapeHtmlSafe(ext.resultado_visita || '—')}</div>
              <div><strong>Interesse:</strong> ${escapeHtmlSafe(ext.interesse || '—')}</div>
              <div><strong>Próxima Ação:</strong> ${escapeHtmlSafe(ext.proxima_acao || '—')}</div>
              <div><strong>Retorno:</strong> ${ext.retorno_data ? `${fmtBR(ext.retorno_data)}${ext.retorno_hora ? ' às ' + escapeHtmlSafe(ext.retorno_hora) : ''}` : '—'}</div>
            </div>
            <div class="p360-notes-box">
              ${ext.cleanObs
                ? escapeHtmlSafe(ext.cleanObs).replace(/\r?\n/g, '<br>')
                : '<div class="cnt-empty-state"><div class="cnt-empty-ico">📋</div><small>Nenhuma observação registrada nesta visita.</small></div>'
              }
            </div>
            ${isConv && linkedLead ? `
              <div class="p360-lead-inline-info">
                <strong>Lead vinculado:</strong> #${linkedLead.id} — ${escapeHtmlSafe(linkedLead.empresa || linkedLead.nome_lead || '')}<br>
                <span>Status: ${escapeHtmlSafe(linkedLead.status || '—')} • Produto: ${escapeHtmlSafe(linkedLead.produto || '—')}</span>
              </div>
            ` : ''}
          </div>
        </div>
      </div>

      <div class="form-section-card cnt-no-mb">
        <div class="form-section-title">🕒 Histórico Completo de Relacionamento (${timelineItems.length})</div>
        <div class="cnt-scroll-box">
          <div class="timeline-list">
            ${timelineItems.map(ev => `
              <div class="timeline-node cnt-timeline-item">
                <div class="cnt-timeline-head">
                  <strong style="color:${ev.cor};">${ev.icone} ${ev.title}</strong>
                  <small class="text-sec">${ev.date}</small>
                </div>
                <div class="cnt-timeline-desc">${ev.desc}</div>
              </div>
            `).join('')}
          </div>
        </div>
      </div>
    `;
  }

  modal.classList.add('open');
}

function closeProspeccao360Modal() {
  const modal = document.getElementById('prospeccao360Modal');
  if (modal) modal.classList.remove('open');
}

window.setProspQuickFilter = setProspQuickFilter;
window.saveProspeccaoAndConvert = saveProspeccaoAndConvert;
window.openProspeccoesPrintModal = openProspeccoesPrintModal;
window.closeProspeccoesPrintModal = closeProspeccoesPrintModal;
window.resetProspeccoesPrintFilters = resetProspeccoesPrintFilters;
window.setProspeccoesPrintQuickPeriod = setProspeccoesPrintQuickPeriod;
window.updateProspeccoesPrintPreview = updateProspeccoesPrintPreview;
window.executeProspeccoesPrintReport = executeProspeccoesPrintReport;
window.fillProspQuickObs = fillProspQuickObs;
window.updateProspDupBanner = updateProspDupBanner;
window.buscarCnpjProspeccao = buscarCnpjProspeccao;
window.maskCnpjProsp = maskCnpjProsp;
window.maskCpfProsp = maskCpfProsp;
window.parseMetaFromObs = parseMetaFromObs;
window.buildCombinedObs = buildCombinedObs;
window.extractProspFields = extractProspFields;
window.handleProspRowClick = handleProspRowClick;
window.openProspeccao360Modal = openProspeccao360Modal;
window.closeProspeccao360Modal = closeProspeccao360Modal;
window.copyProspInfo = copyProspInfo;
window.copyProspResumo = copyProspResumo;
