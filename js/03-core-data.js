/* ==========================================================================
   HELPERS & CARREGAMENTO DE DADOS
   ========================================================================== */
function todayStr() { return new Date().toLocaleDateString('en-CA'); }
function isStale(l) { return !l.arquivado && !['Fechado','Cancelado','Pós-Venda'].includes(l.status) && calcDaysWithoutContact(l.ultimo_contato || l.data_cadastro) > 7; }
function normCidade(s) { return String(s || '').normalize('NFD').replace(/[\u0300-\u0326]/g, '').normalize('NFC').toUpperCase().trim(); }
function telValido(t) { return /^\d{2}(9\d{8}|[2-5]\d{7})$/.test(String(t || '').replace(/\D/g, '')); }
// Neutraliza caracteres que quebram o HTML/onclick
function limpar(rows) { (rows || []).forEach(r => Object.keys(r).forEach(k => { if (typeof r[k] === 'string') r[k] = r[k].replace(/</g,'‹').replace(/>/g,'›').replace(/'/g,'’').replace(/"/g,'”'); })); return rows; }
// Busca em blocos de 1000
async function fetchAll(query) { let all = []; for (let i = 0; ; i += 1000) { const { data, error } = await query().range(i, i + 999); if (error) return { data: null, error }; all = all.concat(data); if (data.length < 1000) return { data: limpar(all), error: null }; } }
function fmtBR(iso) {
  if (!iso) return '—';
  const [y, m, d] = iso.split('-');
  return d && m && y ? `${d}/${m}/${y}` : iso;
}
function fmtMoney(v) { return (Number(v) || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }); }
function getInitials(name) {
  const parts = String(name || 'CL').trim().split(/\s+/);
  return parts.length >= 2 ? (parts[0][0] + parts[1][0]).toUpperCase() : parts[0].slice(0, 2).toUpperCase();
}
function calcDaysWithoutContact(ultimo) {
  if (!ultimo) return 0;
  const d1 = new Date(ultimo + 'T00:00:00');
  const d2 = new Date(todayStr() + 'T00:00:00');
  return Math.max(0, Math.floor((d2 - d1) / 86400000));
}
function maskPhone(el) {
  let v = el.value.replace(/\D/g, '').slice(0, 11);
  if (v.length > 6) el.value = `(${v.slice(0,2)}) ${v.slice(2,7)}-${v.slice(7)}`;
  else if (v.length > 2) el.value = `(${v.slice(0,2)}) ${v.slice(2)}`;
  else el.value = v;
}
function openWhatsApp(phone, nome, customMsg = null) {
  const digits = (phone || '').replace(/\D/g, '');
  if (!digits) return notify('Telefone inválido para WhatsApp.', 'warning');
  const num = digits.startsWith('55') ? digits : '55' + digits;
  const msg = encodeURIComponent(customMsg || `Olá ${nome}, tudo bem? Aqui é o Pedro Ivo da BemaSoft Automação Comercial.`);
  window.open(`https://wa.me/${num}?text=${msg}`, '_blank');
}
function getStatusColors(status) {
  const isLight = document.body && document.body.classList.contains('light-theme');
  const map = isLight ? STATUS_STYLE_MAP_LIGHT : STATUS_STYLE_MAP_DARK;
  return map[status] || (isLight
    ? { bg: '#E2E8F0', fg: '#0F172A', border: '#475569' }
    : { bg: 'rgba(148,163,184,0.26)', fg: '#F8FAFC', border: '#94A3B8' });
}

function getContadorNameById(id) {
  if (!id) return null;
  const c = allContadores.find(x => Number(x.id) === Number(id));
  return c ? `${c.escritorio} (${c.contador_nome})` : null;
}

function calcCommissionBreakdown(lead) {
  const vf = Number(lead.valor_fechamento) || 0;
  const prod = lead.produto_vendido || lead.produto || '';
  const p1 = Boolean(lead.comissao_1a_paga);
  const p2 = Boolean(lead.comissao_2a_paga);
  const pe = Boolean(lead.comissao_equip_paga);
  const hoje = todayStr();

  const fechDate = lead.data_fechamento || lead.data_cadastro || hoje;
  const baseDate = new Date(fechDate + 'T00:00:00');
  const prev1 = lead.comissao_1a_prev || addDaysISO(baseDate, 30);
  const prev2 = lead.comissao_2a_prev || addDaysISO(baseDate, 60);
  const prevE = lead.comissao_equip_prev || addDaysISO(baseDate, 15);

  if (prod === 'Software') {
    const v1 = vf * 1.0, v2 = vf * 0.5;
    const pago = (p1 ? v1 : 0) + (p2 ? v2 : 0);
    const aReceber = (!p1 ? v1 : 0) + (!p2 ? v2 : 0);
    const atrasado = (!p1 && prev1 < hoje) || (!p2 && prev2 < hoje);

    let rowClass = 'com-row-cinza';
    let situacaoLabel = atrasado ? 'Pendente Tudo (Atrasado ⚠️)' : 'Pendente Tudo';
    let situacaoTipo = atrasado ? 'ATRASADO' : 'A_RECEBER';

    if (p1 && p2) {
      rowClass = 'com-row-verde';
      situacaoLabel = 'Pago Total (OK)';
      situacaoTipo = 'PAGO';
    } else if (p1 || p2) {
      rowClass = 'com-row-amarelo';
      situacaoLabel = atrasado ? 'Pendente 1 Parcela (Atrasado ⚠️)' : 'Pendente 1 Parcela';
      situacaoTipo = atrasado ? 'ATRASADO' : 'PARCIAL';
    }

    return {
      valorFechamento: vf, v1, v2, ve: 0, totalComissao: v1 + v2, pago, aReceber, atrasado,
      prev1, prev2, prevE: null, rowClass, situacaoLabel, situacaoTipo
    };
  }
  if (prod === 'Equipamentos') {
    const ve = vf * 0.03;
    const pago = pe ? ve : 0;
    const aReceber = !pe ? ve : 0;
    const atrasado = !pe && prevE < hoje;
    return {
      valorFechamento: vf, v1: 0, v2: 0, ve, totalComissao: ve, pago, aReceber, atrasado,
      prev1: null, prev2: null, prevE,
      rowClass: pe ? 'com-row-verde' : 'com-row-cinza',
      situacaoLabel: pe ? 'Pago Total (OK)' : (atrasado ? 'Pendente Tudo (Atrasado ⚠️)' : 'Pendente Tudo'),
      situacaoTipo: pe ? 'PAGO' : (atrasado ? 'ATRASADO' : 'A_RECEBER')
    };
  }
  return {
    valorFechamento: vf, v1: 0, v2: 0, ve: 0, totalComissao: 0, pago: 0, aReceber: 0, atrasado: false,
    prev1: null, prev2: null, prevE: null, rowClass: 'com-row-verde', situacaoLabel: 'Sem Comissão', situacaoTipo: 'PAGO'
  };
}

async function loadData() {
  if (!sbClient || !currentUser) return;
  const contadoresReq = loadContadoresData();
  const metasReq = Promise.resolve(sbClient.from('metas_comerciais').select('*'));
  const [{ data: leadsData, error }, { data: prospData, error: prospErr }, { data: histData }] = await Promise.all([
    fetchAll(() => sbClient.from('leads').select('*').order('id', { ascending: false })),
    fetchAll(() => sbClient.from('prospeccoes').select('*').order('data_visita', { ascending: false }).order('id', { ascending: false })),
    fetchAll(() => sbClient.from('historico').select('*').order('id', { ascending: false }))
  ]);
  if (error) {
    document.getElementById('sidebarDbStatus').innerHTML = '<span class="dot offline"></span> <span class="db-status-text">Erro de Conexão</span>';
    notify('Erro ao carregar leads: ' + error.message, 'error');
    return;
  }
  document.getElementById('sidebarDbStatus').innerHTML = '<span class="dot"></span> <span class="db-status-text">Banco Conectado</span>';

  allProspeccoes = (!prospErr && prospData) ? prospData : [];

  const histByLead = {};
  (histData || []).forEach(h => {
    if (!histByLead[h.lead_id]) histByLead[h.lead_id] = [];
    histByLead[h.lead_id].push(h);
  });

  await contadoresReq;
  limpar(allContadores);
  allLeads = (leadsData || []).map(l => ({ ...l, historico: histByLead[l.id] || [] }));

  const { data: metasData, error: metaErr } = await metasReq;
  allMetas = {};
  if (!metaErr && metasData) {
    metasData.forEach(m => { allMetas[m.mes_referencia] = m; });
  } else {
    allMetas = JSON.parse(localStorage.getItem('bema_metas_local') || '{}');
  }

  updateTopMetrics();
  renderLeadsTable();
  // As demais telas são desenhadas em seguida, sem travar a resposta
  [renderContadoresTable, renderDashboard, renderProspeccoesTable, renderKanban, renderAgenda, renderCommissions, renderMetas, renderReports].forEach(f => setTimeout(f, 0));
  runFullCloudDiagnostic(true);
}

function updateTopMetrics() {
  const hoje = todayStr();
  const ativos = allLeads.filter(l => !l.arquivado);
  const prospPendentes = allProspeccoes.filter(p => !p.convertido_lead_id).length;
  let late = 0, today = 0, stale = 0;
  ativos.forEach(l => {
    const open = !['Fechado', 'Cancelado'].includes(l.status);
    if (open && l.proximo_contato) {
      if (l.proximo_contato < hoje) late++;
      else if (l.proximo_contato === hoje) today++;
    }
    if (isStale(l)) stale++;
  });
  document.getElementById('navTotalProsp').textContent = prospPendentes;
  document.getElementById('navTotalContadores').textContent = allContadores.length;
  document.getElementById('navTotalLeads').textContent = ativos.length;
  document.getElementById('navAgendaCount').textContent = late + today;
  document.getElementById('navComissoesCount').textContent = ativos.filter(l => ['Fechado', 'Pós-Venda'].includes(l.status) && calcCommissionBreakdown(l).aReceber > 0).length;
  document.getElementById('topLate').textContent = late;
  document.getElementById('topToday').textContent = today;
  document.getElementById('topStale').textContent = stale;
}

function switchView(name, el) {
  document.querySelectorAll('.view').forEach(v => v.classList.remove('active'));
  document.getElementById('view-' + name).classList.add('active');
  document.querySelectorAll('.nav-item').forEach(n => n.classList.remove('active'));
  if (el) el.classList.add('active');
}
function switchViewByName(name) {
  const idxMap = { dashboard:0, prospeccoes:1, contadores:2, leads:3, funil:4, agenda:5, comissoes:6, metas:7, relatorios:8, config:9 };
  const items = document.querySelectorAll('.nav-item');
  switchView(name, items[idxMap[name]]);
}
function normalizeSearchDigits(str) { return String(str || '').replace(/\D/g, ''); }

function matchesGlobalQuery(lead, rawQuery) {
  const q = (rawQuery || '').trim().toLowerCase();
  if (!q) return true;
  const qDigits = normalizeSearchDigits(q);
  const cntName = getContadorNameById(lead.contador_id) || '';

  const textFields = [
    lead.nome_lead, lead.empresa, lead.razao_social, lead.cnpj,
    lead.telefone, lead.whatsapp, lead.cidade, lead.estado,
    lead.email, lead.etiquetas, cntName
  ].map(v => String(v || '').toLowerCase());

  if (textFields.some(field => field.includes(q))) return true;

  if (qDigits.length >= 2) {
    const numFields = [lead.cnpj, lead.telefone, lead.whatsapp].map(normalizeSearchDigits);
    if (numFields.some(nf => nf && nf.includes(qDigits))) return true;
  }
  return false;
}

function handleGlobalSearch() {
  const query = document.getElementById('globalSearch').value;
  const leadsView = document.getElementById('view-leads');
  if (leadsView && !leadsView.classList.contains('active')) switchViewByName('leads');
  renderLeadsTable(query);
}

/* ==========================================================================
   CONSULTA DE CNPJ (BRASILAPI COM FALLBACK AUTOMÁTICO PARA RECEITAWS)
   ========================================================================== */
async function buscarCNPJ(contexto) {
  const isPedido = contexto === 'pedido';
  const inputCnpj = document.getElementById(isPedido ? 'fp_cnpj' : 'f_cnpj');
  const btn = document.getElementById(isPedido ? 'btn_buscar_cnpj_pedido' : 'btn_buscar_cnpj_lead');
  if (!inputCnpj) return;

  const cnpjLimpo = inputCnpj.value.replace(/\D/g, '');
  if (cnpjLimpo.length !== 14) {
    if (typeof notify === 'function') notify('Digite um CNPJ válido com 14 números.', 'warning');
    else alert('Digite um CNPJ válido com 14 números.');
    inputCnpj.focus();
    return;
  }

  const textoOriginal = btn ? btn.innerText : '🔎 Buscar CNPJ';
  if (btn) {
    btn.disabled = true;
    btn.innerText = 'Buscando...';
  }

  const setCampo = (id, valor) => {
    const el = document.getElementById(id);
    if (el && valor !== undefined && valor !== null && String(valor).trim() !== '') {
      el.value = String(valor).trim().toUpperCase();
      el.dispatchEvent(new Event('input', { bubbles: true }));
    }
  };

  const formatarCep = (cep) => {
    const d = String(cep || '').replace(/\D/g, '');
    return d.length === 8 ? `${d.slice(0,5)}-${d.slice(5,8)}` : String(cep || '');
  };

  const aplicarDados = (dados) => {
    const logradouro = [dados.tipo_logradouro, dados.logradouro].filter(Boolean).join(' ').trim();
    const numero = dados.numero ? `, ${dados.numero}` : '';
    const complemento = dados.complemento ? ` - ${dados.complemento}` : '';
    const enderecoBase = `${logradouro}${numero}${complemento}`.trim();

    const bairro = String(dados.bairro || '').trim();
    const municipio = String(dados.municipio || '').trim();
    const uf = String(dados.uf || '').trim().toUpperCase();
    const cepFmt = formatarCep(dados.cep);

    if (isPedido) {
      setCampo('fp_razao_social', dados.razao_social);
      setCampo('fp_fantasia', dados.nome_fantasia || dados.razao_social);
      setCampo('fp_endereco', enderecoBase);
      setCampo('fp_bairro', bairro);
      setCampo('fp_cep', cepFmt);
      setCampo('fp_cidade', municipio ? `${municipio}/${uf || 'GO'}` : '');
    } else {
      const enderecoCompletoLead = [
        enderecoBase,
        bairro ? `BAIRRO ${bairro}` : '',
        cepFmt ? `CEP ${cepFmt}` : ''
      ].filter(Boolean).join(' - ');

      setCampo('f_razao_social', dados.razao_social);
      setCampo('f_empresa', dados.nome_fantasia || dados.razao_social);
      setCampo('f_endereco', enderecoCompletoLead);
      setCampo('f_cidade', municipio);
      const ufEl = document.getElementById('f_estado');
      if (ufEl && uf) {
        ufEl.value = uf;
        ufEl.dispatchEvent(new Event('change', { bubbles: true }));
      }
    }
  };

  try {
    let dadosNormalizados = null;
    let fonteUtilizada = '';

    // 1. Tentativa principal: BrasilAPI
    try {
      const respBrasil = await fetch(`https://brasilapi.com.br/api/cnpj/v1/${cnpjLimpo}`);
      if (!respBrasil.ok) throw new Error('BrasilAPI indisponível ou CNPJ não encontrado.');
      const d = await respBrasil.json();
      dadosNormalizados = {
        razao_social: d.razao_social || '',
        nome_fantasia: d.nome_fantasia || '',
        tipo_logradouro: d.descricao_tipo_de_logradouro || '',
        logradouro: d.logradouro || '',
        numero: d.numero || '',
        complemento: d.complemento || '',
        bairro: d.bairro || '',
        cep: d.cep || '',
        municipio: d.municipio || '',
        uf: d.uf || ''
      };
      fonteUtilizada = 'BrasilAPI';
    } catch (_) {
      // 2. Fallback automático: ReceitaWS
      const respRws = await fetch(`https://receitaws.com.br/v1/cnpj/${cnpjLimpo}`);
      if (!respRws.ok) throw new Error('Não foi possível consultar o CNPJ (BrasilAPI e ReceitaWS falharam).');
      const r = await respRws.json();
      if (r.status === 'ERROR') throw new Error(r.message || 'CNPJ não encontrado na ReceitaWS.');
      dadosNormalizados = {
        razao_social: r.nome || '',
        nome_fantasia: r.fantasia || '',
        tipo_logradouro: '',
        logradouro: r.logradouro || '',
        numero: r.numero || '',
        complemento: r.complemento || '',
        bairro: r.bairro || '',
        cep: r.cep || '',
        municipio: r.municipio || '',
        uf: r.uf || ''
      };
      fonteUtilizada = 'ReceitaWS';
    }

    aplicarDados(dadosNormalizados);
    if (typeof notify === 'function') notify(`Dados do CNPJ preenchidos via ${fonteUtilizada}!`, 'success');
  } catch (err) {
    const msg = err?.message || 'Erro ao consultar CNPJ. Verifique a conexão e tente novamente.';
    if (typeof notify === 'function') notify(msg, 'error');
    else alert(msg);
  } finally {
    if (btn) {
      btn.disabled = false;
      btn.innerText = textoOriginal;
    }
  }
}
