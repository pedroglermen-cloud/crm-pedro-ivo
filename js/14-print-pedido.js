// =========================================================================
// MÓDULO 14: IMPRESSÃO DE RELATÓRIOS A4/PDF & FICHA DE PEDIDO BEMASOFT
// =========================================================================

function getTodayLocalISO() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function formatCurrencyBR(val) {
  const num = Number(val) || 0;
  return num.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

function formatDateBRSafe(iso) {
  if (!iso) return '';
  const datePart = String(iso).slice(0, 10);
  if (typeof fmtDateBR === 'function') return fmtDateBR(datePart);
  const parts = datePart.split('-');
  return parts.length === 3 ? `${parts[2]}/${parts[1]}/${parts[0]}` : iso;
}

function formatDateExtensoBR(iso) {
  const raw = iso || (typeof todayISO === 'function' ? todayISO() : getTodayLocalISO());
  const dStr = String(raw).slice(0, 10);
  const parts = dStr.split('-');
  if (parts.length !== 3) return formatDateBRSafe(dStr);
  const meses = [
    'janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho',
    'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'
  ];
  const mIdx = Math.max(0, Math.min(11, parseInt(parts[1], 10) - 1));
  return `${parts[2]} de ${meses[mIdx]} de ${parts[0]}`;
}

function formatCnpjMask(val) {
  const d = String(val || '').replace(/\D/g, '');
  if (d.length !== 14) return val || '';
  return `${d.slice(0,2)}.${d.slice(2,5)}.${d.slice(5,8)}/${d.slice(8,12)}-${d.slice(12,14)}`;
}

function formatCpfMask(val) {
  const d = String(val || '').replace(/\D/g, '');
  if (d.length !== 11) return val || '';
  return `${d.slice(0,3)}.${d.slice(3,6)}.${d.slice(6,9)}-${d.slice(9,11)}`;
}

function formatCepMask(val) {
  const d = String(val || '').replace(/\D/g, '');
  if (d.length !== 8) return val || '';
  return `${d.slice(0,5)}-${d.slice(5,8)}`;
}

function maskCepInput(el) {
  if (!el) return;
  let d = el.value.replace(/\D/g, '').slice(0, 8);
  el.value = d.length > 5 ? `${d.slice(0,5)}-${d.slice(5)}` : d;
}

function parseMoneyInputBR(val) {
  if (typeof val === 'number') return isNaN(val) ? 0 : val;
  let clean = String(val || '').replace(/R\$/gi, '').replace(/\s/g, '');
  if (!clean) return 0;
  // Se contiver vírgula, assume padrão brasileiro (1.234,56)
  if (clean.includes(',')) {
    clean = clean.replace(/\./g, '').replace(',', '.');
  }
  const n = parseFloat(clean);
  return isNaN(n) ? 0 : n;
}

function escapeHtmlPedido(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function parseEnderecoConcatenado(rawEndereco) {
  let end = String(rawEndereco || '').trim();
  let bairro = '';
  let cep = '';

  const cepMatch = end.match(/\s*-\s*CEP\s*([\d.-]+)/i);
  if (cepMatch) {
    cep = cepMatch[1].trim();
    end = end.replace(cepMatch[0], '').trim();
  }

  const bairroMatch = end.match(/\s*-\s*BAIRRO\s+(.+)$/i);
  if (bairroMatch) {
    bairro = bairroMatch[1].trim();
    end = end.replace(bairroMatch[0], '').trim();
  }

  return { endereco: end, bairro, cep };
}

function isModalVisible(el) {
  if (!el) return false;
  return el.classList.contains('open') || window.getComputedStyle(el).display !== 'none';
}

// =========================================================================
// 1. IMPRESSÃO PADRÃO DAS TELAS DO CRM
// =========================================================================
function triggerDefaultPrint() {
  const sheet = document.getElementById('printOnlySheet');
  if (sheet) sheet.innerHTML = '';
  window.print();
}

// =========================================================================
// 2. MODAL DE FILTROS PARA IMPRESSÃO DE RELATÓRIO DE LEADS
// =========================================================================
function getFilteredLeadsForPrintReport() {
  const allLeadsList = getLeadsArraySafe();
  const cidade = (document.getElementById('lp_cidade')?.value || '').trim().toLowerCase();
  const produto = document.getElementById('lp_produto')?.value || '';
  const status = document.getElementById('lp_status')?.value || '';
  const arq = document.getElementById('lp_arquivados')?.value || 'nao';
  const dIni = document.getElementById('lp_data_ini')?.value || '';
  const dFim = document.getElementById('lp_data_fim')?.value || '';

  return allLeadsList.filter(l => {
    if (arq === 'nao' && l.arquivado) return false;
    if (cidade && !String(l.cidade || '').toLowerCase().includes(cidade)) return false;
    if (produto && l.produto !== produto) return false;
    if (status && l.status !== status) return false;
    const dataCad = String(l.data_cadastro || '').slice(0, 10);
    if (dIni && dataCad < dIni) return false;
    if (dFim && dataCad > dFim) return false;
    return true;
  });
}

function updateLeadsPrintPreviewCount() {
  const box = document.getElementById('lp_preview_count');
  if (!box) return;
  const list = getFilteredLeadsForPrintReport();
  const totalVal = list.reduce((acc, l) => acc + (Number(l.valor_fechamento) || Number(l.valor_com_perm) || Number(l.valor_sem_perm) || 0), 0);
  box.textContent = `${list.length} lead(s) selecionado(s) • Volume total estimado: ${formatCurrencyBR(totalVal)}`;
}

function openLeadsPrintModal() {
  const modal = document.getElementById('leadsPrintModal');
  if (!modal) return;
  ['lp_cidade', 'lp_produto', 'lp_status', 'lp_arquivados', 'lp_data_ini', 'lp_data_fim'].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.oninput = el.onchange = updateLeadsPrintPreviewCount;
  });
  updateLeadsPrintPreviewCount();
  modal.classList.add('open');
}

function closeLeadsPrintModal() {
  const modal = document.getElementById('leadsPrintModal');
  if (modal) modal.classList.remove('open');
}

function resetLeadsPrintFilters() {
  if (document.getElementById('lp_cidade')) document.getElementById('lp_cidade').value = '';
  if (document.getElementById('lp_produto')) document.getElementById('lp_produto').value = '';
  if (document.getElementById('lp_status')) document.getElementById('lp_status').value = '';
  if (document.getElementById('lp_arquivados')) document.getElementById('lp_arquivados').value = 'nao';
  if (document.getElementById('lp_data_ini')) document.getElementById('lp_data_ini').value = '';
  if (document.getElementById('lp_data_fim')) document.getElementById('lp_data_fim').value = '';
  updateLeadsPrintPreviewCount();
}

function executeLeadsPrintReport() {
  const list = getFilteredLeadsForPrintReport();
  const sheet = document.getElementById('printOnlySheet');
  if (!sheet) return;

  const totalVal = list.reduce((acc, l) => acc + (Number(l.valor_fechamento) || Number(l.valor_com_perm) || Number(l.valor_sem_perm) || 0), 0);
  const rowsHtml = list.map((l, idx) => {
    const val = Number(l.valor_fechamento) || Number(l.valor_com_perm) || Number(l.valor_sem_perm) || 0;
    return `
      <tr>
        <td style="border:1px solid #cbd5e1;padding:5px 6px;text-align:center;">${idx + 1}</td>
        <td style="border:1px solid #cbd5e1;padding:5px 6px;">${formatDateBRSafe(l.data_cadastro)}</td>
        <td style="border:1px solid #cbd5e1;padding:5px 6px;"><strong>${escapeHtmlPedido(l.empresa || l.nome_lead)}</strong><br><span style="font-size:9px;color:#475569;">${escapeHtmlPedido(l.nome_lead)}</span></td>
        <td style="border:1px solid #cbd5e1;padding:5px 6px;">${escapeHtmlPedido(l.cidade || '')}/${escapeHtmlPedido(l.estado || 'GO')}</td>
        <td style="border:1px solid #cbd5e1;padding:5px 6px;">${escapeHtmlPedido(l.telefone || l.whatsapp || '')}</td>
        <td style="border:1px solid #cbd5e1;padding:5px 6px;">${escapeHtmlPedido(l.produto || '')}</td>
        <td style="border:1px solid #cbd5e1;padding:5px 6px;font-weight:700;">${escapeHtmlPedido(l.status || '')}</td>
        <td style="border:1px solid #cbd5e1;padding:5px 6px;text-align:right;font-weight:700;">${formatCurrencyBR(val)}</td>
      </tr>
    `;
  }).join('');

  sheet.innerHTML = `
    <div style="font-family:Inter,Arial,sans-serif;color:#0f172a;padding:10px;">
      <div style="display:flex;justify-content:space-between;align-items:center;border-bottom:2px solid #0f172a;padding-bottom:8px;margin-bottom:12px;">
        <div>
          <h2 style="margin:0;font-size:16px;font-weight:900;">RELATÓRIO DE CARTEIRA DE LEADS — BEMASOFT</h2>
          <span style="font-size:11px;color:#475569;">Consultor: Pedro Ivo G. Lermen • Emitido em ${formatDateBRSafe(getTodayLocalISO())}</span>
        </div>
        <div style="text-align:right;font-size:11px;">
          <strong>Total de Registros:</strong> ${list.length}<br>
          <strong>Volume Total:</strong> ${formatCurrencyBR(totalVal)}
        </div>
      </div>
      <table style="width:100%;border-collapse:collapse;font-size:10px;">
        <thead>
          <tr style="background:#0f172a;color:#ffffff;">
            <th style="border:1px solid #0f172a;padding:6px;">#</th>
            <th style="border:1px solid #0f172a;padding:6px;text-align:left;">Cadastro</th>
            <th style="border:1px solid #0f172a;padding:6px;text-align:left;">Empresa / Contato</th>
            <th style="border:1px solid #0f172a;padding:6px;text-align:left;">Cidade/UF</th>
            <th style="border:1px solid #0f172a;padding:6px;text-align:left;">Telefone</th>
            <th style="border:1px solid #0f172a;padding:6px;text-align:left;">Produto</th>
            <th style="border:1px solid #0f172a;padding:6px;text-align:left;">Status</th>
            <th style="border:1px solid #0f172a;padding:6px;text-align:right;">Valor</th>
          </tr>
        </thead>
        <tbody>${rowsHtml || '<tr><td colspan="8" style="text-align:center;padding:14px;">Nenhum registro encontrado.</td></tr>'}</tbody>
      </table>
    </div>
  `;

  closeLeadsPrintModal();
  setTimeout(() => window.print(), 120);
}

// =========================================================================
// 3. FICHA DE PEDIDO BEMASOFT (FOLHA ÚNICA A4, CÁLCULOS E PERSISTÊNCIA)
// =========================================================================

function setFpVal(id, val) {
  const el = document.getElementById(id);
  if (el) el.value = (val !== undefined && val !== null) ? val : '';
}

function setFpChecked(id, boolVal) {
  const el = document.getElementById(id);
  if (el) el.checked = !!boolVal;
}

function getLeadsArraySafe() {
  if (typeof allLeads !== 'undefined' && Array.isArray(allLeads)) return allLeads;
  if (typeof window !== 'undefined' && Array.isArray(window.allLeads)) return window.allLeads;
  if (typeof leads !== 'undefined' && Array.isArray(leads)) return leads;
  if (typeof window !== 'undefined' && Array.isArray(window.leads)) return window.leads;
  return [];
}

function getContadoresArraySafe() {
  if (typeof allContadores !== 'undefined' && Array.isArray(allContadores)) return allContadores;
  if (typeof window !== 'undefined' && Array.isArray(window.allContadores)) return window.allContadores;
  if (typeof contadores !== 'undefined' && Array.isArray(contadores)) return contadores;
  if (typeof window !== 'undefined' && Array.isArray(window.contadores)) return window.contadores;
  return [];
}

function extractLeadFromEditFormFallback(fallbackId) {
  const nome = document.getElementById('f_nome_lead')?.value || '';
  const empresa = document.getElementById('f_empresa')?.value || '';
  const razao = document.getElementById('f_razao_social')?.value || '';
  if (!nome && !empresa && !razao) return null;
  return {
    id: fallbackId || document.getElementById('leadId')?.value || ('tmp_' + Date.now()),
    nome_lead: nome,
    empresa: empresa,
    razao_social: razao,
    cnpj: document.getElementById('f_cnpj')?.value || '',
    telefone: document.getElementById('f_telefone')?.value || '',
    whatsapp: document.getElementById('f_whatsapp')?.value || '',
    email: document.getElementById('f_email')?.value || '',
    cidade: document.getElementById('f_cidade')?.value || '',
    estado: document.getElementById('f_estado')?.value || 'GO',
    endereco: document.getElementById('f_endereco')?.value || '',
    etiquetas: document.getElementById('f_etiquetas')?.value || '',
    produto: document.getElementById('f_produto')?.value || '',
    produto_vendido: document.getElementById('f_produto_vendido')?.value || '',
    contador_id: document.getElementById('f_contador_id')?.value || '',
    valor_sem_perm: document.getElementById('f_valor_sem_perm')?.value || 0,
    valor_com_perm: document.getElementById('f_valor_com_perm')?.value || 0,
    valor_fechamento: document.getElementById('f_valor_fechamento')?.value || 0,
    data_fechamento: document.getElementById('f_data_fechamento')?.value || '',
    condicoes_comerciais: document.getElementById('f_condicoes_comerciais')?.value || '',
    condicoes_pagamento: document.getElementById('f_condicoes_pagamento')?.value || ''
  };
}

function openFichaPedidoFromModal(evt) {
  if (evt && typeof evt.preventDefault === 'function') evt.preventDefault();
  if (evt && typeof evt.stopPropagation === 'function') evt.stopPropagation();
  const leadId = document.getElementById('leadId')?.value || '';
  openFichaPedidoModal(leadId);
}

function populateFichaPedidoContadores(selectedId) {
  const sel = document.getElementById('fp_cnt_select');
  if (!sel) return;
  const list = getContadoresArraySafe();
  sel.innerHTML = '<option value="">-- Selecione um Contador Cadastrado --</option>' +
    list.map(c => `<option value="${escapeHtmlPedido(c.id)}" ${String(selectedId) === String(c.id) ? 'selected' : ''}>${escapeHtmlPedido(c.escritorio)} — ${escapeHtmlPedido(c.contador_nome)}</option>`).join('');
}

function fillFichaPedidoContador(contadorId) {
  const list = getContadoresArraySafe();
  const cnt = list.find(c => String(c.id) === String(contadorId));
  if (!cnt) return;
  setFpVal('fp_cnt_escritorio', cnt.escritorio || '');
  setFpVal('fp_cnt_nome', cnt.contador_nome || '');
  setFpVal('fp_cnt_fone', cnt.telefone || '');
  setFpVal('fp_cnt_cel', cnt.whatsapp || cnt.telefone || '');
  setFpVal('fp_cnt_crc', cnt.crc || '');
  setFpVal('fp_cnt_end', [cnt.endereco, cnt.cidade ? `${cnt.cidade}/${cnt.estado || 'GO'}` : ''].filter(Boolean).join(' - '));
  setFpVal('fp_cnt_email', cnt.email || '');
  setFpVal('fp_cnt_cnpj', cnt.cnpj || '');
  setFpVal('fp_cnt_cpf', cnt.cpf || '');
}

function addFpEquipRow(item = {}) {
  const container = document.getElementById('fpEquipRows');
  if (!container) return;

  const row = document.createElement('div');
  row.className = 'fp-equip-row';
  row.style.cssText = 'display:grid;grid-template-columns:70px 1fr 125px 125px 34px;gap:6px;align-items:center;';

  const qtd = item.qtd !== undefined ? item.qtd : '';
  const desc = item.desc || '';
  const unit = item.unit !== undefined ? item.unit : '';

  row.innerHTML = `
    <input type="number" min="0" step="1" class="fp-eq-qtd" placeholder="Qtd" value="${escapeHtmlPedido(qtd)}" oninput="recalcFpEquipTotals()" style="text-align:center;">
    <input type="text" class="fp-eq-desc" placeholder="Discriminação do equipamento ou serviço..." value="${escapeHtmlPedido(desc)}">
    <input type="number" min="0" step="0.01" class="fp-eq-unit" placeholder="Vlr. Unit. (R$)" value="${escapeHtmlPedido(unit)}" oninput="recalcFpEquipTotals()">
    <input type="text" class="fp-eq-tot" placeholder="Total" readonly style="background:rgba(15,23,42,0.5);font-weight:700;text-align:right;color:var(--bema-cyan-bright);">
    <button type="button" class="btn btn-outline btn-sm" onclick="this.parentElement.remove(); recalcFpEquipTotals();" title="Remover linha" style="padding:0;height:36px;">✕</button>
  `;
  container.appendChild(row);
  recalcFpEquipTotals();
}

function recalcFpEquipTotals() {
  const rows = document.querySelectorAll('#fpEquipRows .fp-equip-row');
  let grandTotal = 0;
  rows.forEach(r => {
    const q = parseFloat(r.querySelector('.fp-eq-qtd')?.value) || 0;
    const u = parseFloat(r.querySelector('.fp-eq-unit')?.value) || 0;
    const tot = q * u;
    grandTotal += tot;
    const totEl = r.querySelector('.fp-eq-tot');
    if (totEl) totEl.value = tot > 0 ? formatCurrencyBR(tot) : '';
  });
  const liveLabel = document.getElementById('fpEquipLiveTotal');
  if (liveLabel) liveLabel.textContent = formatCurrencyBR(grandTotal);
  return grandTotal;
}

function openFichaPedidoModal(leadId) {
  try {
    const targetId = (leadId !== undefined && leadId !== null && String(leadId).trim() !== '')
      ? String(leadId).trim()
      : String(document.getElementById('leadId')?.value || '').trim();

    const allLeads = getLeadsArraySafe();
    let lead = targetId ? allLeads.find(l => String(l.id) === targetId) : null;

    // 1. Se a Ficha 360 estiver aberta, prioriza buscar pelo título dela (evita puxar o último lead editado)
    const profModal = document.getElementById('clientProfileModal');
    if (!lead && isModalVisible(profModal)) {
      const profTitle = (document.getElementById('profileTitle')?.textContent || '').trim().toUpperCase();
      if (profTitle) {
        lead = allLeads.find(l =>
          (l.empresa && profTitle.includes(String(l.empresa).trim().toUpperCase())) ||
          (l.nome_lead && profTitle.includes(String(l.nome_lead).trim().toUpperCase()))
        );
      }
    }

    // 2. Só lê os inputs do modal de Edição se o modal de Edição estiver realmente aberto
    const editModal = document.getElementById('leadModal');
    if (!lead && isModalVisible(editModal)) {
      lead = extractLeadFromEditFormFallback(targetId);
    }

    if (!lead) {
      if (typeof notify === 'function') {
        notify('Salve ou selecione um Lead válido antes de gerar a Ficha de Pedido.', 'warning');
      }
      return;
    }

    const modal = document.getElementById('fichaPedidoModal');
    if (!modal) {
      if (typeof notify === 'function') {
        notify('Modal da Ficha de Pedido não encontrado no HTML.', 'error');
      }
      return;
    }

    // Recupera dados salvos EXCLUSIVAMENTE no próprio lead (Supabase: dados_pedido)
    let savedData = {};
    if (lead.dados_pedido && typeof lead.dados_pedido === 'object') {
      savedData = lead.dados_pedido;
    }

    // Só extrai Bairro/CEP concatenado se o endereço vier do Lead (evita truncar endereço já editado em savedData)
    const endLeadParsed = savedData.endereco
      ? { endereco: savedData.endereco, bairro: savedData.bairro || '', cep: savedData.cep || '' }
      : parseEnderecoConcatenado(lead.endereco || '');

    setFpVal('fp_lead_id', lead.id);
    const today = (typeof todayISO === 'function' ? todayISO() : getTodayLocalISO());
    setFpVal('fp_data', String(savedData.data || lead.data_fechamento || today).slice(0, 10));
    setFpVal('fp_contato', savedData.contato || lead.nome_lead || '');
    setFpVal('fp_ramo', savedData.ramo || '');
    setFpVal('fp_razao_social', savedData.razao_social || lead.razao_social || lead.empresa || '');
    setFpVal('fp_fantasia', savedData.fantasia || lead.empresa || '');
    // Prioriza CNPJ já salvo na ficha do próprio lead, ou o CNPJ do cadastro do lead
    setFpVal('fp_cnpj', savedData.cnpj || lead.cnpj || '');
    setFpVal('fp_ie', savedData.ie || '');
    setFpVal('fp_email', savedData.email || lead.email || '');
    setFpVal('fp_endereco', endLeadParsed.endereco);
    setFpVal('fp_bairro', savedData.bairro || endLeadParsed.bairro || '');
    const cidadeUfPadrao = lead.cidade ? `${lead.cidade}/${lead.estado || 'GO'}` : '';
    setFpVal('fp_cidade', savedData.cidade || cidadeUfPadrao);
    setFpVal('fp_cep', savedData.cep || endLeadParsed.cep || '');
    setFpVal('fp_telefone', savedData.telefone || lead.telefone || '');
    setFpVal('fp_celular', savedData.celular || lead.whatsapp || lead.telefone || '');
    setFpVal('fp_vendedor', savedData.vendedor || 'PEDRO IVO G. LERMEN');

    // Representantes
    setFpVal('fp_rep1_nome', savedData.rep1_nome || lead.nome_lead || '');
    setFpVal('fp_rep1_cpf', savedData.rep1_cpf || '');
    setFpVal('fp_rep2_nome', savedData.rep2_nome || '');
    setFpVal('fp_rep2_cpf', savedData.rep2_cpf || '');

    // Técnicos & Contrato
    const isMigracao = (lead.produto_vendido || lead.produto) === 'Migração BD' ? 'SIM' : 'NÃO';
    setFpVal('fp_migracao', savedData.migracao || isMigracao);
    setFpVal('fp_checkouts', savedData.checkouts || '');
    setFpVal('fp_nmaq', savedData.nmaq || '');
    setFpVal('fp_certificado', savedData.certificado || 'SIM');
    setFpVal('fp_rede_eletrica', savedData.rede_eletrica || 'SIM');
    setFpVal('fp_rede_comp', savedData.rede_comp || 'SIM');
    setFpVal('fp_permanencia', savedData.permanencia || 'SIM');

    const vSem = Number(lead.valor_sem_perm) || 0;
    const vCom = Number(lead.valor_com_perm) || Number(lead.valor_fechamento) || 0;
    setFpVal('fp_mensal_sem', savedData.mensal_sem || (vSem > 0 ? formatCurrencyBR(vSem) : ''));
    setFpVal('fp_mensal_com', savedData.mensal_com || (vCom > 0 ? formatCurrencyBR(vCom) : ''));

    // Módulos
    const mods = savedData.modulos || {
      nfce: true, nfe: true, orc: false, os: false, mdf: false, est: true, fin: true, tot: false
    };
    setFpChecked('mod_nfce', mods.nfce);
    setFpChecked('mod_nfe', mods.nfe);
    setFpChecked('mod_orc', mods.orc);
    setFpChecked('mod_os', mods.os);
    setFpChecked('mod_mdf', mods.mdf);
    setFpChecked('mod_est', mods.est);
    setFpChecked('mod_fin', mods.fin);
    setFpChecked('mod_tot', mods.tot);
    setFpVal('fp_mod_outros', savedData.mod_outros || '');

    const hasTef = String((lead.etiquetas || '') + ' ' + (lead.condicoes_comerciais || '')).toUpperCase().includes('TEF');
    setFpVal('fp_tef', savedData.tef || (hasTef ? 'SIM' : 'NÃO'));
    setFpVal('fp_pos', savedData.pos || 'NÃO');

    // Contador
    const cntId = savedData.contador_id || lead.contador_id || '';
    populateFichaPedidoContadores(cntId);
    if (savedData.cnt_escritorio || savedData.cnt_nome) {
      setFpVal('fp_cnt_escritorio', savedData.cnt_escritorio || '');
      setFpVal('fp_cnt_nome', savedData.cnt_nome || '');
      setFpVal('fp_cnt_fone', savedData.cnt_fone || '');
      setFpVal('fp_cnt_cel', savedData.cnt_cel || '');
      setFpVal('fp_cnt_crc', savedData.cnt_crc || '');
      setFpVal('fp_cnt_end', savedData.cnt_end || '');
      setFpVal('fp_cnt_email', savedData.cnt_email || '');
      setFpVal('fp_cnt_cnpj', savedData.cnt_cnpj || '');
      setFpVal('fp_cnt_cpf', savedData.cnt_cpf || '');
    } else if (cntId) {
      fillFichaPedidoContador(cntId);
    } else {
      ['fp_cnt_escritorio','fp_cnt_nome','fp_cnt_fone','fp_cnt_cel','fp_cnt_crc','fp_cnt_end','fp_cnt_email','fp_cnt_cnpj','fp_cnt_cpf']
        .forEach(id => setFpVal(id, ''));
    }

    // Equipamentos
    const eqContainer = document.getElementById('fpEquipRows');
    if (eqContainer) {
      eqContainer.innerHTML = '';
      const eqList = Array.isArray(savedData.equipamentos) && savedData.equipamentos.length
        ? savedData.equipamentos
        : [{ qtd: '', desc: '', unit: '' }, { qtd: '', desc: '', unit: '' }];
      eqList.forEach(item => addFpEquipRow(item));
    }

    // Forma de pagamento & condições
    setFpVal('fp_forma_pag', savedData.forma_pag !== undefined ? savedData.forma_pag : '');
    setFpVal('fp_condicoes', savedData.condicoes || lead.condicoes_pagamento || lead.condicoes_comerciais || '');
    setFpVal('fp_obs_gerais', savedData.obs_gerais || lead.observacoes || '');

    switchPedidoModalMode('form');
    modal.style.zIndex = '9999';
    modal.style.display = 'flex';
    modal.classList.add('open');
  } catch (err) {
    console.error('[FichaPedido] Erro ao abrir modal:', err);
    if (typeof notify === 'function') {
      notify('Erro ao abrir Ficha de Pedido: ' + (err?.message || err), 'error');
    }
  }
}

function closeFichaPedidoModal() {
  const modal = document.getElementById('fichaPedidoModal');
  if (modal) {
    modal.classList.remove('open');
    modal.style.display = '';
  }
}

function collectFichaPedidoData() {
  const eqRows = Array.from(document.querySelectorAll('#fpEquipRows .fp-equip-row')).map(r => {
    const qtd = parseFloat(r.querySelector('.fp-eq-qtd')?.value) || 0;
    const desc = (r.querySelector('.fp-eq-desc')?.value || '').trim();
    const unit = parseFloat(r.querySelector('.fp-eq-unit')?.value) || 0;
    return {
      qtd: qtd > 0 ? qtd : '',
      desc,
      unit: unit > 0 ? unit : '',
      total: qtd * unit
    };
  });

  const totalEquipamentos = eqRows.reduce((s, x) => s + (Number(x.total) || 0), 0);

  return {
    lead_id: document.getElementById('fp_lead_id')?.value || null,
    data: document.getElementById('fp_data')?.value || '',
    contato: (document.getElementById('fp_contato')?.value || '').trim(),
    ramo: (document.getElementById('fp_ramo')?.value || '').trim(),
    razao_social: (document.getElementById('fp_razao_social')?.value || '').trim(),
    fantasia: (document.getElementById('fp_fantasia')?.value || '').trim(),
    cnpj: (document.getElementById('fp_cnpj')?.value || '').trim(),
    ie: (document.getElementById('fp_ie')?.value || '').trim(),
    email: (document.getElementById('fp_email')?.value || '').trim(),
    endereco: (document.getElementById('fp_endereco')?.value || '').trim(),
    bairro: (document.getElementById('fp_bairro')?.value || '').trim(),
    cidade: (document.getElementById('fp_cidade')?.value || '').trim(),
    cep: (document.getElementById('fp_cep')?.value || '').trim(),
    telefone: (document.getElementById('fp_telefone')?.value || '').trim(),
    celular: (document.getElementById('fp_celular')?.value || '').trim(),
    vendedor: (document.getElementById('fp_vendedor')?.value || 'PEDRO IVO G. LERMEN').trim(),
    rep1_nome: (document.getElementById('fp_rep1_nome')?.value || '').trim(),
    rep1_cpf: (document.getElementById('fp_rep1_cpf')?.value || '').trim(),
    rep2_nome: (document.getElementById('fp_rep2_nome')?.value || '').trim(),
    rep2_cpf: (document.getElementById('fp_rep2_cpf')?.value || '').trim(),
    migracao: document.getElementById('fp_migracao')?.value || 'NÃO',
    checkouts: (document.getElementById('fp_checkouts')?.value || '').trim(),
    nmaq: (document.getElementById('fp_nmaq')?.value || '').trim(),
    certificado: document.getElementById('fp_certificado')?.value || 'SIM',
    rede_eletrica: document.getElementById('fp_rede_eletrica')?.value || 'SIM',
    rede_comp: document.getElementById('fp_rede_comp')?.value || 'SIM',
    permanencia: document.getElementById('fp_permanencia')?.value || 'SIM',
    mensal_sem: (document.getElementById('fp_mensal_sem')?.value || '').trim(),
    mensal_com: (document.getElementById('fp_mensal_com')?.value || '').trim(),
    modulos: {
      nfce: !!document.getElementById('mod_nfce')?.checked,
      nfe: !!document.getElementById('mod_nfe')?.checked,
      orc: !!document.getElementById('mod_orc')?.checked,
      os: !!document.getElementById('mod_os')?.checked,
      mdf: !!document.getElementById('mod_mdf')?.checked,
      est: !!document.getElementById('mod_est')?.checked,
      fin: !!document.getElementById('mod_fin')?.checked,
      tot: !!document.getElementById('mod_tot')?.checked
    },
    mod_outros: (document.getElementById('fp_mod_outros')?.value || '').trim(),
    tef: document.getElementById('fp_tef')?.value || 'NÃO',
    pos: document.getElementById('fp_pos')?.value || 'NÃO',
    contador_id: document.getElementById('fp_cnt_select')?.value || null,
    cnt_escritorio: (document.getElementById('fp_cnt_escritorio')?.value || '').trim(),
    cnt_nome: (document.getElementById('fp_cnt_nome')?.value || '').trim(),
    cnt_fone: (document.getElementById('fp_cnt_fone')?.value || '').trim(),
    cnt_cel: (document.getElementById('fp_cnt_cel')?.value || '').trim(),
    cnt_crc: (document.getElementById('fp_cnt_crc')?.value || '').trim(),
    cnt_end: (document.getElementById('fp_cnt_end')?.value || '').trim(),
    cnt_email: (document.getElementById('fp_cnt_email')?.value || '').trim(),
    cnt_cnpj: (document.getElementById('fp_cnt_cnpj')?.value || '').trim(),
    cnt_cpf: (document.getElementById('fp_cnt_cpf')?.value || '').trim(),
    equipamentos: eqRows,
    totalEquipamentos,
    forma_pag: document.getElementById('fp_forma_pag')?.value ?? '',
    condicoes: (document.getElementById('fp_condicoes')?.value || '').trim(),
    obs_gerais: (document.getElementById('fp_obs_gerais')?.value || '').trim()
  };
}

async function persistFichaPedidoData(d) {
  if (!d || !d.lead_id) return;

  const listLeads = getLeadsArraySafe();
  const idx = listLeads.findIndex(l => String(l.id) === String(d.lead_id));
  if (idx >= 0) listLeads[idx].dados_pedido = d;

  const client = (typeof sbClient !== 'undefined' && sbClient) ? sbClient : (typeof sb !== 'undefined' ? sb : null);
  if (client && typeof currentUser !== 'undefined' && currentUser) {
    try {
      const eqId = /^\d+$/.test(String(d.lead_id)) ? Number(d.lead_id) : d.lead_id;
      const { error } = await client.from('leads').update({ dados_pedido: d }).eq('id', eqId);
      if (error) {
        console.error('[FichaPedido] Erro ao persistir no Supabase:', error);
        if (typeof notify === 'function') {
          notify('Aviso: não foi possível salvar os dados do pedido no servidor.', 'warning');
        }
      }
    } catch (err) {
      console.error('[FichaPedido] Falha inesperada ao persistir no Supabase:', err);
      if (typeof notify === 'function') {
        notify('Aviso: erro de conexão ao salvar os dados do pedido.', 'warning');
      }
    }
  }
}

function buildFichaPedidoHTML(d) {
  const chk = (on) => `<span style="display:inline-flex;align-items:center;justify-content:center;width:13px;height:13px;border:1.8px solid #000000;font-size:10px;line-height:1;font-weight:900;background:${on ? '#000000' : '#FFFFFF'};color:${on ? '#FFFFFF' : 'transparent'};border-radius:1.5px;vertical-align:middle;-webkit-print-color-adjust:exact;print-color-adjust:exact;">${on ? 'X' : ''}</span>`;

  const cidadeLimpa = (d.cidade || 'MINEIROS/GO').split('/')[0].trim().toUpperCase() || 'MINEIROS';
  const dataExtenso = formatDateExtensoBR(d.data);

  // Garante pelo menos 4 linhas visuais na tabela de equipamentos sem estourar 1 página A4
  const validEq = (d.equipamentos || []).filter(x => x.desc || x.qtd || x.unit);
  const minRows = Math.max(4, validEq.length);
  let eqRowsHtml = '';
  for (let i = 0; i < minRows; i++) {
    const item = validEq[i] || {};
    const qStr = item.qtd ? String(item.qtd) : '';
    const uStr = item.unit ? formatCurrencyBR(item.unit) : '';
    const tStr = item.total > 0 ? formatCurrencyBR(item.total) : '';
    eqRowsHtml += `
      <tr>
        <td style="border:1px solid #1E293B;padding:3px 5px;text-align:center;height:18px;">${escapeHtmlPedido(qStr)}</td>
        <td style="border:1px solid #1E293B;padding:3px 6px;">${escapeHtmlPedido(item.desc || '')}</td>
        <td style="border:1px solid #1E293B;padding:3px 6px;text-align:right;">${escapeHtmlPedido(uStr)}</td>
        <td style="border:1px solid #1E293B;padding:3px 6px;text-align:right;font-weight:700;">${escapeHtmlPedido(tStr)}</td>
      </tr>
    `;
  }

  const mensalSemFmt = d.mensal_sem
    ? (String(d.mensal_sem).includes('R$') ? d.mensal_sem : formatCurrencyBR(parseMoneyInputBR(d.mensal_sem)))
    : 'R$ 0,00';
  const mensalComFmt = d.mensal_com
    ? (String(d.mensal_com).includes('R$') ? d.mensal_com : formatCurrencyBR(parseMoneyInputBR(d.mensal_com)))
    : 'R$ 0,00';

  const thStyle = 'background:#0F172A;color:#FFFFFF;font-weight:800;font-size:9.5px;letter-spacing:0.6px;text-transform:uppercase;padding:4px 8px;border:1px solid #0F172A;text-align:center;';
  const lblStyle = 'background:#F1F5F9;color:#0F172A;font-weight:800;font-size:8.5px;padding:3.5px 6px;border:1px solid #1E293B;white-space:nowrap;text-transform:uppercase;';
  const valStyle = 'background:#FFFFFF;color:#0F172A;font-weight:600;font-size:9px;padding:3.5px 6px;border:1px solid #1E293B;';

  return `
    <div class="bema-pedido-sheet" style="font-family:'Inter',Arial,Helvetica,sans-serif;color:#0F172A;background:#FFFFFF;width:100%;max-width:100%;min-height:272mm;display:flex;flex-direction:column;box-sizing:border-box;line-height:1.2;overflow:hidden;">
      <!-- CABEÇALHO CORPORATIVO (SEM NÚMERO DE PEDIDO) -->
      <div style="display:flex;justify-content:space-between;align-items:center;padding-bottom:7px;margin-bottom:6px;border-bottom:2.5px solid #0F172A;">
        <div style="display:flex;align-items:center;gap:10px;">
          <svg width="38" height="38" viewBox="0 0 48 48" fill="none" xmlns="http://www.w3.org/2000/svg">
            <path d="M16 8L4 24L16 40V8Z" fill="#DC2626"/>
            <rect x="20" y="9" width="8" height="12" rx="4" fill="#DC2626"/>
            <rect x="20" y="27" width="8" height="12" rx="4" fill="#DC2626"/>
            <path d="M32 24L39 17L46 24L39 31L32 24Z" fill="#0284C7"/>
          </svg>
          <div>
            <div style="font-size:21px;font-weight:900;letter-spacing:-0.6px;line-height:1;">
              <span style="color:#0369A1;">Bema</span><span style="color:#0284C7;font-style:italic;">SOFT</span>
            </div>
            <div style="font-size:9.5px;font-weight:800;color:#0F172A;letter-spacing:0.2px;">Automação Comercial</div>
            <div style="font-size:7.5px;font-weight:800;color:#DC2626;letter-spacing:0.4px;">DESENVOLVENDO SOLUÇÕES</div>
          </div>
        </div>
        <div style="text-align:right;font-size:9.5px;font-weight:800;color:#0F172A;line-height:1.45;">
          <div>MINEIROS (64) 3661 - 9142</div>
          <div>JATAÍ (64) 3636 - 7286</div>
        </div>
      </div>

      <!-- TÍTULO PRINCIPAL -->
      <table style="width:100%;border-collapse:collapse;table-layout:fixed;margin-bottom:5px;">
        <colgroup>
          <col style="width:16%;">
          <col style="width:34%;">
          <col style="width:13%;">
          <col style="width:37%;">
        </colgroup>
        <thead>
          <tr><th colspan="4" style="${thStyle}">PEDIDO DE IMPLANTAÇÃO &amp; EQUIPAMENTOS</th></tr>
        </thead>
        <tbody>
          <tr>
            <td style="${lblStyle}">DATA</td>
            <td style="${valStyle}">${escapeHtmlPedido(formatDateBRSafe(d.data))}</td>
            <td style="${lblStyle}">CONTATO</td>
            <td style="${valStyle}">${escapeHtmlPedido(d.contato.toUpperCase())}</td>
          </tr>
          <tr>
            <td style="${lblStyle}">RAZÃO SOCIAL</td>
            <td colspan="3" style="${valStyle}font-weight:700;">${escapeHtmlPedido(d.razao_social.toUpperCase())}</td>
          </tr>
          <tr>
            <td style="${lblStyle}">NOME FANTASIA</td>
            <td colspan="3" style="${valStyle}">${escapeHtmlPedido(d.fantasia.toUpperCase())}</td>
          </tr>
          <tr>
            <td style="${lblStyle}">CNPJ</td>
            <td style="${valStyle}">${escapeHtmlPedido(formatCnpjMask(d.cnpj))}</td>
            <td style="${lblStyle}">INSC. ESTADUAL</td>
            <td style="${valStyle}">${escapeHtmlPedido(d.ie.toUpperCase())}</td>
          </tr>
          <tr>
            <td style="${lblStyle}">RAMO ATIVIDADE</td>
            <td colspan="3" style="${valStyle}">${escapeHtmlPedido(d.ramo.toUpperCase())}</td>
          </tr>
          <tr>
            <td style="${lblStyle}">ENDEREÇO</td>
            <td colspan="3" style="${valStyle}">${escapeHtmlPedido(d.endereco.toUpperCase())}</td>
          </tr>
          <tr>
            <td style="${lblStyle}">BAIRRO</td>
            <td style="${valStyle}">${escapeHtmlPedido(d.bairro.toUpperCase())}</td>
            <td style="${lblStyle}">CIDADE / UF</td>
            <td style="${valStyle}">${escapeHtmlPedido(d.cidade.toUpperCase())}</td>
          </tr>
          <tr>
            <td style="${lblStyle}">CEP</td>
            <td style="${valStyle}">${escapeHtmlPedido(formatCepMask(d.cep))}</td>
            <td style="${lblStyle}">E-MAIL</td>
            <td style="${valStyle}">${escapeHtmlPedido(d.email.toLowerCase())}</td>
          </tr>
          <tr>
            <td style="${lblStyle}">TELEFONE</td>
            <td style="${valStyle}">${escapeHtmlPedido(d.telefone)}</td>
            <td style="${lblStyle}">CELULAR</td>
            <td style="${valStyle}">${escapeHtmlPedido(d.celular)}</td>
          </tr>
        </tbody>
      </table>

      <!-- REPRESENTANTE LEGAL -->
      <table style="width:100%;border-collapse:collapse;table-layout:fixed;margin-bottom:5px;">
        <colgroup>
          <col style="width:16%;">
          <col style="width:51%;">
          <col style="width:8%;">
          <col style="width:25%;">
        </colgroup>
        <thead>
          <tr><th colspan="4" style="${thStyle}">REPRESENTANTE LEGAL</th></tr>
        </thead>
        <tbody>
          <tr>
            <td style="${lblStyle}">NOME</td>
            <td style="${valStyle}">${escapeHtmlPedido(d.rep1_nome.toUpperCase())}</td>
            <td style="${lblStyle}">CPF</td>
            <td style="${valStyle}">${escapeHtmlPedido(formatCpfMask(d.rep1_cpf))}</td>
          </tr>
          <tr>
            <td style="${lblStyle}">NOME</td>
            <td style="${valStyle}">${escapeHtmlPedido(d.rep2_nome.toUpperCase())}</td>
            <td style="${lblStyle}">CPF</td>
            <td style="${valStyle}">${escapeHtmlPedido(formatCpfMask(d.rep2_cpf))}</td>
          </tr>
        </tbody>
      </table>

      <!-- DADOS DO CLIENTE / CONTRATO -->
      <table style="width:100%;border-collapse:collapse;table-layout:fixed;margin-bottom:5px;">
        <colgroup>
          <col style="width:19%;">
          <col style="width:13%;">
          <col style="width:13%;">
          <col style="width:13%;">
          <col style="width:42%;">
        </colgroup>
        <thead>
          <tr><th colspan="5" style="${thStyle}">DADOS TÉCNICOS DO CLIENTE &amp; MENSALIDADE</th></tr>
        </thead>
        <tbody>
          <tr>
            <td style="${lblStyle}">MIGRAÇÃO</td>
            <td style="${valStyle}text-align:center;">SIM ${chk(d.migracao === 'SIM')}</td>
            <td colspan="2" style="${valStyle}text-align:center;">NÃO ${chk(d.migracao !== 'SIM')}</td>
            <td style="${lblStyle}text-align:center;">CONTRATO PERMANÊNCIA: SIM ${chk(d.permanencia === 'SIM')} &nbsp; NÃO ${chk(d.permanencia !== 'SIM')}</td>
          </tr>
          <tr>
            <td style="${lblStyle}">Nº CHECK-OUTS</td>
            <td style="${valStyle}text-align:center;font-weight:800;">${escapeHtmlPedido(d.checkouts)}</td>
            <td style="${lblStyle}text-align:center;">Nº MÁQ.</td>
            <td style="${valStyle}text-align:center;font-weight:800;">${escapeHtmlPedido(d.nmaq)}</td>
            <td rowspan="2" style="${valStyle}text-align:center;vertical-align:middle;background:#F8FAFC;">
              <div style="font-size:7.5px;font-weight:800;color:#475569;text-transform:uppercase;">VALOR MENSALIDADE NO CONTRATO</div>
              <div style="font-size:12px;font-weight:900;color:#0F172A;margin-top:2px;">${escapeHtmlPedido(mensalSemFmt)}</div>
            </td>
          </tr>
          <tr>
            <td style="${lblStyle}">CERTIF. DIGITAL</td>
            <td style="${valStyle}text-align:center;">SIM ${chk(d.certificado === 'SIM')}</td>
            <td colspan="2" style="${valStyle}text-align:center;">NÃO ${chk(d.certificado !== 'SIM')}</td>
          </tr>
          <tr>
            <td style="${lblStyle}">REDE ELÉTRICA</td>
            <td style="${valStyle}text-align:center;">SIM ${chk(d.rede_eletrica === 'SIM')}</td>
            <td colspan="2" style="${valStyle}text-align:center;">NÃO ${chk(d.rede_eletrica !== 'SIM')}</td>
            <td rowspan="2" style="${valStyle}text-align:center;vertical-align:middle;background:#F8FAFC;">
              <div style="font-size:7.5px;font-weight:800;color:#475569;text-transform:uppercase;">VALOR MENSALIDADE C/ PERMANÊNCIA</div>
              <div style="font-size:12px;font-weight:900;color:#0F172A;margin-top:2px;">${escapeHtmlPedido(mensalComFmt)}</div>
            </td>
          </tr>
          <tr>
            <td style="${lblStyle}">REDE COMPUT.</td>
            <td style="${valStyle}text-align:center;">SIM ${chk(d.rede_comp === 'SIM')}</td>
            <td colspan="2" style="${valStyle}text-align:center;">NÃO ${chk(d.rede_comp !== 'SIM')}</td>
          </tr>
        </tbody>
      </table>

      <!-- MÓDULOS DO SISTEMA & CARTÕES -->
      <table style="width:100%;border-collapse:collapse;table-layout:fixed;margin-bottom:5px;">
        <colgroup>
          <col style="width:21%;">
          <col style="width:6%;">
          <col style="width:24%;">
          <col style="width:6%;">
          <col style="width:43%;">
        </colgroup>
        <thead>
          <tr><th colspan="5" style="${thStyle}">MÓDULOS DO SISTEMA &amp; INTEGRAÇÃO DE CARTÕES</th></tr>
        </thead>
        <tbody>
          <tr>
            <td style="${lblStyle}">NFC-e</td>
            <td style="${valStyle}text-align:center;">${chk(d.modulos.nfce)}</td>
            <td style="${lblStyle}">CONTROLE DE ESTOQUE</td>
            <td style="${valStyle}text-align:center;">${chk(d.modulos.est)}</td>
            <td rowspan="4" style="${valStyle}vertical-align:top;">
              <div style="font-size:8px;font-weight:800;color:#0F172A;margin-bottom:4px;">OUTROS MÓDULOS / ESPECIFICAÇÕES:</div>
              <div style="font-size:9px;font-weight:600;min-height:28px;">${escapeHtmlPedido(d.mod_outros.toUpperCase())}</div>
              <div style="border-top:1px solid #CBD5E1;padding-top:4px;margin-top:4px;display:flex;justify-content:space-between;font-size:8.5px;font-weight:800;">
                <span>CARTÕES:</span>
                <span>TEF: SIM ${chk(d.tef === 'SIM')} NÃO ${chk(d.tef !== 'SIM')}</span>
                <span>POS: SIM ${chk(d.pos === 'SIM')} NÃO ${chk(d.pos !== 'SIM')}</span>
              </div>
            </td>
          </tr>
          <tr>
            <td style="${lblStyle}">NF-e</td>
            <td style="${valStyle}text-align:center;">${chk(d.modulos.nfe)}</td>
            <td style="${lblStyle}">FINANCEIRO</td>
            <td style="${valStyle}text-align:center;">${chk(d.modulos.fin)}</td>
          </tr>
          <tr>
            <td style="${lblStyle}">ORÇAMENTO</td>
            <td style="${valStyle}text-align:center;">${chk(d.modulos.orc)}</td>
            <td style="${lblStyle}">TOTALIZAR</td>
            <td style="${valStyle}text-align:center;">${chk(d.modulos.tot)}</td>
          </tr>
          <tr>
            <td style="${lblStyle}">ORDEM DE SERVIÇOS</td>
            <td style="${valStyle}text-align:center;">${chk(d.modulos.os)}</td>
            <td style="${lblStyle}">MANIFESTO DE CARGAS</td>
            <td style="${valStyle}text-align:center;">${chk(d.modulos.mdf)}</td>
          </tr>
        </tbody>
      </table>

      <!-- CONTADOR -->
      <table style="width:100%;border-collapse:collapse;table-layout:fixed;margin-bottom:5px;">
        <colgroup>
          <col style="width:16%;">
          <col style="width:36%;">
          <col style="width:11%;">
          <col style="width:37%;">
        </colgroup>
        <thead>
          <tr><th colspan="4" style="${thStyle}">CONTADOR / ESCRITÓRIO CONTÁBIL</th></tr>
        </thead>
        <tbody>
          <tr>
            <td style="${lblStyle}">ESCRITÓRIO</td>
            <td style="${valStyle}">${escapeHtmlPedido(d.cnt_escritorio.toUpperCase())}</td>
            <td style="${lblStyle}">FONE</td>
            <td style="${valStyle}">${escapeHtmlPedido(d.cnt_fone)}</td>
          </tr>
          <tr>
            <td style="${lblStyle}">NOME CONTADOR</td>
            <td style="${valStyle}">${escapeHtmlPedido(d.cnt_nome.toUpperCase())}</td>
            <td style="${lblStyle}">CELULAR</td>
            <td style="${valStyle}">${escapeHtmlPedido(d.cnt_cel)}</td>
          </tr>
          <tr>
            <td style="${lblStyle}">ENDEREÇO</td>
            <td style="${valStyle}">${escapeHtmlPedido(d.cnt_end.toUpperCase())}</td>
            <td style="${lblStyle}">CRC</td>
            <td style="${valStyle}">${escapeHtmlPedido(d.cnt_crc.toUpperCase())}</td>
          </tr>
          <tr>
            <td style="${lblStyle}">E-MAIL</td>
            <td style="${valStyle}">${escapeHtmlPedido(d.cnt_email.toLowerCase())}</td>
            <td style="${lblStyle}">CNPJ / CPF</td>
            <td style="${valStyle}">${escapeHtmlPedido([formatCnpjMask(d.cnt_cnpj), formatCpfMask(d.cnt_cpf)].filter(Boolean).join(' • '))}</td>
          </tr>
        </tbody>
      </table>

      <!-- PEDIDO DE EQUIPAMENTOS / SERVIÇOS -->
      <table style="width:100%;border-collapse:collapse;table-layout:fixed;margin-bottom:5px;font-size:9px;">
        <colgroup>
          <col style="width:10%;">
          <col style="width:56%;">
          <col style="width:17%;">
          <col style="width:17%;">
        </colgroup>
        <thead>
          <tr><th colspan="4" style="${thStyle}">PEDIDO DE EQUIPAMENTOS / IMPLANTAÇÃO</th></tr>
          <tr style="background:#F1F5F9;color:#0F172A;font-size:8.5px;font-weight:800;">
            <th style="border:1px solid #1E293B;padding:3px 4px;text-align:center;">QTD.</th>
            <th style="border:1px solid #1E293B;padding:3px 6px;text-align:left;">DISCRIMINAÇÃO</th>
            <th style="border:1px solid #1E293B;padding:3px 6px;text-align:right;">VLR. UNIT.</th>
            <th style="border:1px solid #1E293B;padding:3px 6px;text-align:right;">VLR. TOTAL</th>
          </tr>
        </thead>
        <tbody>
          ${eqRowsHtml}
          <tr style="background:#F1F5F9;">
            <td colspan="3" style="border:1px solid #1E293B;padding:4px 8px;text-align:right;font-weight:900;font-size:9px;">VALOR TOTAL DOS PRODUTOS / EQUIPAMENTOS:</td>
            <td style="border:1px solid #1E293B;padding:4px 6px;text-align:right;font-weight:900;font-size:9.5px;color:#0F172A;">${d.totalEquipamentos > 0 ? formatCurrencyBR(d.totalEquipamentos) : 'R$ 0,00'}</td>
          </tr>
        </tbody>
      </table>

      <!-- FORMA DE PAGAMENTO & CONDIÇÕES (SEM DADOS DE CARTÃO / CVV) -->
      <table style="width:100%;border-collapse:collapse;table-layout:fixed;margin-bottom:10px;">
        <colgroup>
          <col style="width:18%;">
          <col style="width:82%;">
        </colgroup>
        <thead>
          <tr><th colspan="2" style="${thStyle}">FORMA E CONDIÇÕES DE PAGAMENTO</th></tr>
        </thead>
        <tbody>
          <tr>
            <td style="${lblStyle}">FORMA PAGAMENTO</td>
            <td style="${valStyle}">
              <div style="display:flex;justify-content:space-between;flex-wrap:wrap;gap:8px;font-weight:800;font-size:8.5px;">
                <span>À VISTA / PIX ${chk(d.forma_pag === 'A VISTA')}</span>
                <span>BOLETO ${chk(d.forma_pag === 'BOLETO')}</span>
                <span>CARTÃO (MAQUININHA / LINK) ${chk(d.forma_pag === 'CARTÃO')}</span>
                <span>CHEQUE ${chk(d.forma_pag === 'CHEQUE')}</span>
              </div>
            </td>
          </tr>
          <tr>
            <td style="${lblStyle}">CONDIÇÕES PAG.</td>
            <td style="${valStyle}min-height:20px;font-weight:700;">${escapeHtmlPedido(d.condicoes.toUpperCase())}</td>
          </tr>
          <tr>
            <td style="${lblStyle}">OBS. GERAIS</td>
            <td style="${valStyle}min-height:30px;font-weight:600;white-space:pre-wrap;">${escapeHtmlPedido((d.obs_gerais || '').toUpperCase())}</td>
          </tr>
        </tbody>
      </table>

      <!-- RODAPÉ DE DATA E ASSINATURAS FIXADO NO FINAL DA FOLHA A4 -->
      <div class="bema-pedido-footer" style="margin-top:auto;padding:18px 12px 4px 12px;">
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:48px;align-items:end;">
          <!-- COLUNA ESQUERDA: DATA ACIMA E ALINHADA À ESQUERDA COM A ASSINATURA DO VENDEDOR -->
          <div>
            <div style="font-size:9.5px;font-weight:800;color:#0F172A;margin-bottom:24px;text-align:left;">
              ${escapeHtmlPedido(cidadeLimpa)}, ${escapeHtmlPedido(dataExtenso)}.
            </div>
            <div style="border-top:1.3px solid #0F172A;padding-top:4px;text-align:center;">
              <div style="font-size:9.5px;font-weight:900;color:#0F172A;">${escapeHtmlPedido(d.vendedor.toUpperCase())}</div>
              <div style="font-size:8px;font-weight:700;color:#475569;text-transform:uppercase;">Ass. Vendedor</div>
            </div>
          </div>

          <!-- COLUNA DIREITA: ASSINATURA DO CLIENTE COMPRADOR NA MESMA ALTURA -->
          <div>
            <div style="font-size:9.5px;margin-bottom:24px;visibility:hidden;">&nbsp;</div>
            <div style="border-top:1.3px solid #0F172A;padding-top:4px;text-align:center;">
              <div style="font-size:9.5px;font-weight:900;color:#0F172A;">${escapeHtmlPedido((d.razao_social || d.fantasia || 'CLIENTE COMPRADOR').toUpperCase())}</div>
              <div style="font-size:8px;font-weight:700;color:#475569;text-transform:uppercase;">Ass. Cliente Comprador</div>
            </div>
          </div>
        </div>
      </div>
    </div>
  `;
}

async function switchPedidoModalMode(mode) {
  const formEl = document.getElementById('fpFormContainer');
  const prevEl = document.getElementById('fpPreviewContainer');
  const btnToggle = document.getElementById('btnTogglePedidoMode');
  const renderTarget = document.getElementById('fpPreviewSheetRender');

  if (!formEl || !prevEl) return;

  if (mode === 'preview') {
    const data = collectFichaPedidoData();
    if (renderTarget) renderTarget.innerHTML = buildFichaPedidoHTML(data);
    formEl.style.display = 'none';
    prevEl.style.display = 'block';
    if (btnToggle) {
      btnToggle.innerHTML = '✏️ Editar Campos';
      btnToggle.onclick = () => switchPedidoModalMode('form');
    }
    await persistFichaPedidoData(data);
  } else {
    prevEl.style.display = 'none';
    formEl.style.display = 'block';
    if (btnToggle) {
      btnToggle.innerHTML = '👁️ Ver Prévia da Ficha';
      btnToggle.onclick = () => switchPedidoModalMode('preview');
    }
  }
}

async function printFichaPedidoPDF() {
  const data = collectFichaPedidoData();
  await persistFichaPedidoData(data);

  const htmlSheet = buildFichaPedidoHTML(data);
  const printSheet = document.getElementById('printOnlySheet');
  if (printSheet) {
    printSheet.innerHTML = `
      <style>
        @media print {
          @page { size: A4 portrait; margin: 7mm 8mm 7mm 8mm; }
          html, body {
            width: 100% !important;
            margin: 0 !important;
            padding: 0 !important;
            background: #FFFFFF !important;
          }
          body * { visibility: hidden; }
          #printOnlySheet, #printOnlySheet * { visibility: visible; }
          #printOnlySheet {
            position: absolute;
            left: 0;
            top: 0;
            width: 100% !important;
            max-width: 194mm !important;
            margin: 0 !important;
            padding: 0 !important;
            box-sizing: border-box !important;
            background: #FFFFFF !important;
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
          }
          .bema-pedido-sheet {
            width: 100% !important;
            max-width: 100% !important;
            min-height: 278mm !important;
            display: flex !important;
            flex-direction: column !important;
            box-sizing: border-box !important;
            page-break-inside: avoid;
            break-inside: avoid;
          }
          .bema-pedido-footer {
            margin-top: auto !important;
          }
        }
      </style>
      ${htmlSheet}
    `;
  }

  setTimeout(() => {
    window.print();
  }, 120);
}


// =========================================================================
// 3.1 BUSCA GRATUITA DE CNPJ (PUBLICA.CNPJ.WS -> IE + CNAE PRINCIPAL)
// =========================================================================
async function buscarCnpjParaPedido() {
  const input = document.getElementById('fp_cnpj');
  const btn = document.getElementById('btnBuscarCnpjPedido');
  const cnpjLimpo = String(input?.value || '').replace(/\D/g, '');
  if (cnpjLimpo.length !== 14) {
    if (typeof notify === 'function') notify('Informe um CNPJ válido com 14 dígitos.', 'warning');
    return;
  }

  const origText = btn ? btn.innerHTML : '';
  if (btn) { btn.disabled = true; btn.innerHTML = '⏳...'; }

  try {
    let filled = false;
    // Fonte principal gratuita: publica.cnpj.ws (traz Inscrição Estadual + CNAE principal)
    try {
      const resp = await fetch(`https://publica.cnpj.ws/cnpj/${cnpjLimpo}`);
      if (resp.ok) {
        const d = await resp.json();
        const est = d.estabelecimento || {};
        setFpVal('fp_cnpj', formatCnpjMask(cnpjLimpo));
        if (d.razao_social) setFpVal('fp_razao_social', d.razao_social);
        if (est.nome_fantasia) setFpVal('fp_fantasia', est.nome_fantasia);
        if (est.email) setFpVal('fp_email', est.email);

        // Inscrição Estadual (ativa da UF do estabelecimento, ou primeira disponível)
        let ieNum = '';
        if (Array.isArray(est.inscricoes_estaduais) && est.inscricoes_estaduais.length) {
          const ufEst = (est.estado?.sigla || '').toUpperCase();
          const ieAtiva = est.inscricoes_estaduais.find(i => i.ativo && (i.estado?.sigla || '').toUpperCase() === ufEst)
            || est.inscricoes_estaduais.find(i => i.ativo)
            || est.inscricoes_estaduais[0];
          ieNum = ieAtiva?.inscricao_estadual || '';
        }
        if (ieNum) setFpVal('fp_ie', ieNum);

        // Primeiro CNAE (atividade principal) -> Ramo de Atividade
        const cnae = est.atividade_principal;
        if (cnae) {
          const cnaeTxt = [cnae.id, cnae.descricao].filter(Boolean).join(' - ');
          if (cnaeTxt) setFpVal('fp_ramo', cnaeTxt);
        }

        // Endereço
        const logParts = [est.tipo_logradouro, est.logradouro].filter(Boolean).join(' ');
        const endFull = [logParts, est.numero, est.complemento].filter(Boolean).join(', ');
        if (endFull) setFpVal('fp_endereco', endFull);
        if (est.bairro) setFpVal('fp_bairro', est.bairro);
        if (est.cidade?.nome) {
          const uf = est.estado?.sigla || 'GO';
          setFpVal('fp_cidade', `${est.cidade.nome}/${uf}`);
        }
        if (est.cep) setFpVal('fp_cep', formatCepMask(est.cep));
        const fone1 = [est.ddd1, est.telefone1].filter(Boolean).join('');
        if (fone1 && !document.getElementById('fp_telefone')?.value) setFpVal('fp_telefone', fone1);

        filled = true;
      }
    } catch (e1) {
      console.warn('[CNPJ] publica.cnpj.ws indisponível, tentando BrasilAPI...', e1);
    }

    // Fallback gratuito: BrasilAPI (caso publica.cnpj.ws limite requisições)
    if (!filled) {
      const resp2 = await fetch(`https://brasilapi.com.br/api/cnpj/v1/${cnpjLimpo}`);
      if (!resp2.ok) throw new Error('CNPJ não encontrado nas bases públicas.');
      const d = await resp2.json();
      setFpVal('fp_cnpj', formatCnpjMask(cnpjLimpo));
      if (d.razao_social) setFpVal('fp_razao_social', d.razao_social);
      if (d.nome_fantasia) setFpVal('fp_fantasia', d.nome_fantasia);
      if (d.email) setFpVal('fp_email', d.email);
      if (d.cnae_fiscal || d.cnae_fiscal_descricao) {
        setFpVal('fp_ramo', [d.cnae_fiscal, d.cnae_fiscal_descricao].filter(Boolean).join(' - '));
      }
      const endFull = [d.descricao_tipo_de_logradouro, d.logradouro, d.numero, d.complemento].filter(Boolean).join(' ');
      if (endFull) setFpVal('fp_endereco', endFull);
      if (d.bairro) setFpVal('fp_bairro', d.bairro);
      if (d.municipio) setFpVal('fp_cidade', `${d.municipio}/${d.uf || 'GO'}`);
      if (d.cep) setFpVal('fp_cep', formatCepMask(d.cep));
      filled = true;
    }

    if (typeof notify === 'function') notify('Dados do CNPJ preenchidos com sucesso!', 'success');
  } catch (err) {
    if (typeof notify === 'function') notify('Erro ao buscar CNPJ: ' + (err?.message || err), 'error');
  } finally {
    if (btn) { btn.disabled = false; btn.innerHTML = origText; }
  }
}
window.buscarCnpjParaPedido = buscarCnpjParaPedido;

// =========================================================================
// 4. EXPOSIÇÃO GLOBAL & PROTEÇÃO DE EVENTOS DOS MODAIS
// =========================================================================
window.triggerDefaultPrint = triggerDefaultPrint;
window.openLeadsPrintModal = openLeadsPrintModal;
window.closeLeadsPrintModal = closeLeadsPrintModal;
window.resetLeadsPrintFilters = resetLeadsPrintFilters;
window.executeLeadsPrintReport = executeLeadsPrintReport;
window.openFichaPedidoFromModal = openFichaPedidoFromModal;
window.openFichaPedidoModal = openFichaPedidoModal;
window.closeFichaPedidoModal = closeFichaPedidoModal;
window.switchPedidoModalMode = switchPedidoModalMode;
window.printFichaPedidoPDF = printFichaPedidoPDF;
window.addFpEquipRow = addFpEquipRow;
window.recalcFpEquipTotals = recalcFpEquipTotals;
window.fillFichaPedidoContador = fillFichaPedidoContador;
window.maskCepInput = maskCepInput;

// Garante que o botão "Gerar Ficha de Pedido" apareça sempre que um Lead existente estiver aberto em edição
// e impede que cliques na Ficha 360 fechem a tela por propagação ou falta de ID.
(function bindFichaPedidoSafetyGuards() {
  function syncModalPedidoButtonVisibility() {
    const btn = document.getElementById('btnModalFichaPedido');
    const leadIdVal = document.getElementById('leadId')?.value;
    if (btn) {
      btn.style.display = (leadIdVal && String(leadIdVal).trim() !== '') ? 'inline-flex' : 'none';
    }
  }

  document.addEventListener('DOMContentLoaded', () => {
    const leadModalEl = document.getElementById('leadModal');
    if (leadModalEl && typeof MutationObserver !== 'undefined') {
      const obs = new MutationObserver(() => syncModalPedidoButtonVisibility());
      obs.observe(leadModalEl, { attributes: true, attributeFilter: ['class', 'style'] });
    }
    syncModalPedidoButtonVisibility();
  });

  // Fase de captura (true): impede fechar a Ficha 360 e abre a Ficha de Pedido direto
  document.addEventListener('click', (e) => {
    if (!(e.target instanceof Element)) return;
    const trigger = e.target.closest('[onclick*="openFichaPedidoModal"], [onclick*="openFichaPedidoFromModal"]');
    if (!trigger) return;
    if (e.target.closest('#clientProfileModal')) {
      e.preventDefault();
      e.stopPropagation();
      const onclickAttr = trigger.getAttribute('onclick') || '';
      if (onclickAttr.includes('openFichaPedidoFromModal')) {
        openFichaPedidoFromModal(e);
        return;
      }
      const match = onclickAttr.match(/openFichaPedidoModal\(([^)]*)\)/);
      const rawArg = match ? match[1].replace(/['"\s]/g, '') : '';
      openFichaPedidoModal(rawArg);
    }
  }, true);
})();
