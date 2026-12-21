/* ==========================================================================
   05-PROSPECCOES.JS — Módulo Completo de Prospecções de Campo (BemaSoft CRM)
   Inclui:
   - Metadados estruturados [META:...] compatíveis com Supabase (sem quebrar schema)
   - Qualificação em 1 clique (Resultado, Interesse, Segmento, PDVs, Dor, Retorno)
   - Alerta de duplicidade ao vivo e no salvamento
   - Conversão direta para Lead reaproveitando retorno, segmento, interesse e notas
   - Ficha 360º com leitura de metadados e ações rápidas
   ========================================================================== */

const PROSP_META_PREFIX = '[META:';

function escapeHtmlSafe(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function normalizeTextKey(v) {
  return String(v || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
}

function normalizePhoneDigits(v) {
  return String(v || '').replace(/\D/g, '');
}

function parseProspMeta(rawObs) {
  const txt = String(rawObs || '');
  const match = txt.match(/^\[META:(.*?)\]\s*(?:\r?\n)?([\s\S]*)$/);
  const meta = {
    resultado: 'Falou com decisor',
    interesse: 'Morno',
    segmento: '',
    pdvs: '',
    dor: '',
    retorno: ''
  };
  if (!match) return { meta, notes: txt };

  match[1].split('|').forEach(pair => {
    const idx = pair.indexOf('=');
    if (idx === -1) return;
    const k = pair.slice(0, idx).trim().toLowerCase();
    const v = pair.slice(idx + 1).trim();
    if (k in meta) meta[k] = v;
  });

  return { meta, notes: (match[2] || '').trim() };
}

function composeProspObservacao(meta, notes) {
  const cleanNotes = String(notes || '').trim();
  const safeMeta = meta || {};
  const parts = [
    `resultado=${safeMeta.resultado || 'Falou com decisor'}`,
    `interesse=${safeMeta.interesse || 'Morno'}`
  ];
  if (safeMeta.segmento) parts.push(`segmento=${safeMeta.segmento}`);
  if (safeMeta.pdvs) parts.push(`pdvs=${safeMeta.pdvs}`);
  if (safeMeta.dor) parts.push(`dor=${safeMeta.dor}`);
  if (safeMeta.retorno) parts.push(`retorno=${safeMeta.retorno}`);

  const header = `${PROSP_META_PREFIX}${parts.join('|')}]`;
  return cleanNotes ? `${header}\n${cleanNotes}` : header;
}

function findPossibleDuplicateProsp(nomeEmpresa, telefone, ignoreId = null) {
  const keyNome = normalizeTextKey(nomeEmpresa);
  const keyTel = normalizePhoneDigits(telefone);
  const list = Array.isArray(window.allProspeccoes) ? window.allProspeccoes : [];

  const foundProsp = list.find(p => {
    if (!p || (ignoreId && String(p.id) === String(ignoreId))) return false;
    const pNome = normalizeTextKey(p.nome_empresa);
    const pTel = normalizePhoneDigits(p.telefone);
    const sameNome = keyNome.length >= 4 && pNome === keyNome;
    const sameTel = keyTel.length >= 8 && pTel && pTel === keyTel;
    return sameNome || sameTel;
  });
  if (foundProsp) return foundProsp;

  const leads = Array.isArray(window.allLeads) ? window.allLeads : [];
  const foundLead = leads.find(l => {
    if (!l) return false;
    const lNome = normalizeTextKey(l.empresa || l.nome_empresa);
    const lTel = normalizePhoneDigits(l.telefone || l.celular);
    const sameNome = keyNome.length >= 4 && lNome === keyNome;
    const sameTel = keyTel.length >= 8 && lTel && lTel === keyTel;
    return sameNome || sameTel;
  });

  if (foundLead) {
    return {
      id: foundLead.id,
      nome_empresa: foundLead.empresa || foundLead.nome_empresa || 'Lead existente',
      data_visita: foundLead.created_at || foundLead.data_cadastro || '',
      cidade: foundLead.cidade || 'Base de Leads'
    };
  }
  return null;
}

function selectProspInteresse(val, btnEl) {
  const target = val || 'Morno';
  const hid = document.getElementById('p_interesse');
  if (hid) hid.value = target;
  document.querySelectorAll('#pInteresseChips .prosp-choice-chip').forEach(b => {
    b.classList.toggle('active', b.dataset.val === target || b === btnEl);
  });
}

function selectProspPdvs(val, btnEl) {
  const hid = document.getElementById('p_pdvs');
  const current = hid ? hid.value : '';
  const next = current === val ? '' : (val || '');
  if (hid) hid.value = next;
  document.querySelectorAll('#pPdvsChips .prosp-choice-chip').forEach(b => {
    b.classList.toggle('active', Boolean(next) && (b.dataset.val === next || b === btnEl));
  });
}

function setProspRetornoDays(days) {
  const hid = document.getElementById('p_retorno_data');
  const inp = document.getElementById('p_retorno_input');
  if (!days) {
    if (hid) hid.value = '';
    if (inp) inp.value = '';
    return;
  }
  const d = new Date();
  d.setDate(d.getDate() + Number(days));
  const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  if (hid) hid.value = iso;
  if (inp) inp.value = iso;
}

function checkProspLiveDuplicate() {
  const box = document.getElementById('prospDupAlert');
  if (!box) return;
  const id = document.getElementById('prospId')?.value || null;
  const nome = document.getElementById('p_nome_empresa')?.value || '';
  const tel = document.getElementById('p_telefone')?.value || '';
  const dup = findPossibleDuplicateProsp(nome, tel, id);
  if (dup) {
    box.style.display = 'flex';
    const dt = dup.data_visita && typeof fmtBR === 'function' ? fmtBR(dup.data_visita) : '';
    box.innerHTML = `⚠️ Já existe registro semelhante: <strong>${escapeHtmlSafe(dup.nome_empresa)}</strong>${dt ? ` (${escapeHtmlSafe(dt)}` : ''}${dup.cidade ? `${dt ? ' • ' : ' ('}${escapeHtmlSafe(dup.cidade)}` : ''}${dt || dup.cidade ? ')' : ''}.`;
  } else {
    box.style.display = 'none';
    box.innerHTML = '';
  }
}

function openProspModalWhatsApp() {
  const tel = document.getElementById('p_telefone')?.value || '';
  const contato = document.getElementById('p_contato')?.value || '';
  if (!normalizePhoneDigits(tel)) {
    if (typeof notify === 'function') notify('Informe um telefone válido para abrir o WhatsApp.', 'info');
    return;
  }
  if (typeof openWhatsApp === 'function') {
    openWhatsApp(tel, contato);
  }
}

function populateContadorSelects() {
  const selects = document.querySelectorAll('.contador-select-dinamico');
  const contadores = Array.isArray(window.allContadores) ? window.allContadores : [];
  selects.forEach(sel => {
    const prev = sel.value;
    const firstOpt = sel.querySelector('option[value=""]');
    sel.innerHTML = '';
    if (firstOpt) {
      sel.appendChild(firstOpt);
    } else {
      const opt = document.createElement('option');
      opt.value = '';
      opt.textContent = 'Nenhum / Direto';
      sel.appendChild(opt);
    }
    contadores.forEach(c => {
      const opt = document.createElement('option');
      opt.value = c.id;
      opt.textContent = c.escritorio ? `${c.nome} (${c.escritorio})` : c.nome;
      sel.appendChild(opt);
    });
    if (prev) sel.value = prev;
  });
}

function openProspeccaoModal(id = null) {
  populateContadorSelects();
  const modal = document.getElementById('prospeccaoModal');
  const form = document.getElementById('prospeccaoForm');
  if (!modal || !form) return;

  form.reset();
  document.getElementById('prospId').value = '';
  document.getElementById('prospModalTitle').textContent = '🚶 Nova Visita de Prospecção';
  selectProspInteresse('Morno');
  selectProspPdvs('');
  setProspRetornoDays(0);

  const today = new Date();
  const isoToday = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
  const dataEl = document.getElementById('p_data_visita');
  if (dataEl) dataEl.value = isoToday;

  if (id) {
    const p = (window.allProspeccoes || []).find(item => String(item.id) === String(id));
    if (p) {
      document.getElementById('prospModalTitle').textContent = '✏️ Editar Visita de Prospecção';
      document.getElementById('prospId').value = p.id;
      if (dataEl) dataEl.value = (p.data_visita || isoToday).slice(0, 10);
      document.getElementById('p_contato').value = p.contato || '';
      document.getElementById('p_nome_empresa').value = p.nome_empresa || '';
      document.getElementById('p_telefone').value = p.telefone || '';
      document.getElementById('p_cidade').value = p.cidade || '';
      document.getElementById('p_endereco').value = p.endereco || '';
      if (document.getElementById('p_contador_id')) {
        document.getElementById('p_contador_id').value = p.contador_id || '';
      }

      const { meta, notes } = parseProspMeta(p.observacao);
      if (document.getElementById('p_resultado')) {
        document.getElementById('p_resultado').value = meta.resultado || 'Falou com decisor';
      }
      if (document.getElementById('p_segmento')) {
        document.getElementById('p_segmento').value = meta.segmento || '';
      }
      if (document.getElementById('p_dor')) {
        document.getElementById('p_dor').value = meta.dor || '';
      }
      selectProspInteresse(meta.interesse || 'Morno');
      if (meta.pdvs) {
        const hidPdvs = document.getElementById('p_pdvs');
        if (hidPdvs) hidPdvs.value = '';
        selectProspPdvs(meta.pdvs);
      }
      const hidRet = document.getElementById('p_retorno_data');
      const inpRet = document.getElementById('p_retorno_input');
      if (hidRet) hidRet.value = meta.retorno || '';
      if (inpRet) inpRet.value = meta.retorno || '';
      document.getElementById('p_observacao').value = notes;
    }
  }

  checkProspLiveDuplicate();
  modal.classList.add('open');
}

function closeProspeccaoModal() {
  const modal = document.getElementById('prospeccaoModal');
  if (modal) modal.classList.remove('open');
}

function collectProspPayloadFromForm() {
  const id = document.getElementById('prospId')?.value || null;
  const meta = {
    resultado: document.getElementById('p_resultado')?.value || 'Falou com decisor',
    interesse: document.getElementById('p_interesse')?.value || 'Morno',
    segmento: (document.getElementById('p_segmento')?.value || '').trim(),
    pdvs: (document.getElementById('p_pdvs')?.value || '').trim(),
    dor: document.getElementById('p_dor')?.value || '',
    retorno: (document.getElementById('p_retorno_input')?.value || document.getElementById('p_retorno_data')?.value || '').trim()
  };
  const notes = document.getElementById('p_observacao')?.value || '';
  const observacao = composeProspObservacao(meta, notes);

  const payload = {
    data_visita: document.getElementById('p_data_visita')?.value,
    contato: (document.getElementById('p_contato')?.value || '').trim(),
    nome_empresa: (document.getElementById('p_nome_empresa')?.value || '').trim(),
    telefone: (document.getElementById('p_telefone')?.value || '').trim(),
    cidade: (document.getElementById('p_cidade')?.value || '').trim(),
    endereco: (document.getElementById('p_endereco')?.value || '').trim() || null,
    contador_id: document.getElementById('p_contador_id')?.value || null,
    observacao: observacao || null
  };

  return { id, payload, meta, notes };
}

async function saveProspeccao(event, options = {}) {
  if (event && typeof event.preventDefault === 'function') event.preventDefault();
  const { id, payload, meta, notes } = collectProspPayloadFromForm();

  if (!payload.data_visita || !payload.contato || !payload.nome_empresa || !payload.telefone || !payload.cidade) {
    if (typeof notify === 'function') notify('Preencha todos os campos obrigatórios (*).', 'error');
    return null;
  }

  if (!options.skipDuplicateCheck) {
    const dup = findPossibleDuplicateProsp(payload.nome_empresa, payload.telefone, id);
    if (dup) {
      const ok = confirm(`Já existe registro semelhante (${dup.nome_empresa}). Deseja salvar mesmo assim?`);
      if (!ok) return null;
    }
  }

  const btn = document.getElementById('btnSaveProsp');
  if (btn) btn.disabled = true;

  try {
    let savedRecord = null;
    if (window.sbClient) {
      if (id) {
        const { data, error } = await window.sbClient
          .from('prospeccoes')
          .update(payload)
          .eq('id', id)
          .select()
          .single();
        if (error) throw error;
        savedRecord = data;
      } else {
        const { data, error } = await window.sbClient
          .from('prospeccoes')
          .insert([payload])
          .select()
          .single();
        if (error) throw error;
        savedRecord = data;
      }
    } else {
      savedRecord = Object.assign({ id: id || `local_${Date.now()}` }, payload);
    }

    if (typeof loadAllData === 'function') {
      await loadAllData();
    } else if (typeof renderProspeccoes === 'function') {
      renderProspeccoes();
    }

    if (!options.keepModalOpen) {
      closeProspeccaoModal();
    }
    if (typeof notify === 'function') {
      notify(id ? 'Prospecção atualizada!' : 'Visita de prospecção salva!', 'success');
    }
    return { record: savedRecord, meta, notes };
  } catch (err) {
    console.error('Erro ao salvar prospecção:', err);
    if (typeof notify === 'function') notify(`Erro ao salvar: ${err.message || err}`, 'error');
    return null;
  } finally {
    if (btn) btn.disabled = false;
  }
}

async function saveProspeccaoAndConvert() {
  const result = await saveProspeccao(null, { keepModalOpen: false });
  if (result && result.record && result.record.id) {
    await convertProspeccaoToLead(result.record.id);
  }
}

async function convertProspeccaoToLead(prospId) {
  const p = (window.allProspeccoes || []).find(item => String(item.id) === String(prospId));
  if (!p) return;

  const { meta, notes } = parseProspMeta(p.observacao);

  if (typeof openLeadModal === 'function') {
    openLeadModal(null);
  }

  const setVal = (elId, val) => {
    const el = document.getElementById(elId);
    if (el && val !== undefined && val !== null) el.value = val;
  };

  setVal('f_empresa', p.nome_empresa || '');
  setVal('f_contato', p.contato || '');
  setVal('f_telefone', p.telefone || '');
  setVal('f_cidade', p.cidade || '');
  setVal('f_endereco', p.endereco || '');
  setVal('f_origem', p.contador_id ? 'Indicação Contador' : 'Prospecção de Campo');
  setVal('f_etapa', 'Novo');
  setVal('f_proximo_contato', meta.retorno || '');

  const tags = ['PROSPECÇÃO'];
  if (meta.segmento) tags.push(meta.segmento.toUpperCase());
  if (meta.interesse) tags.push(meta.interesse.toUpperCase());
  setVal('f_etiquetas', tags.join(', '));

  const obsParts = [];
  if (meta.resultado) obsParts.push(`Resultado da visita: ${meta.resultado}`);
  if (meta.pdvs) obsParts.push(`Porte: ${meta.pdvs} PDVs`);
  if (meta.dor) obsParts.push(`Dor/Sistema: ${meta.dor}`);
  if (notes) obsParts.push(notes);
  setVal('f_observacoes', obsParts.join(' | '));

  if (typeof notify === 'function') {
    notify('Dados da prospecção carregados no novo Lead!', 'info');
  }
}

function getProspeccaoSummaryBadges(rawObs) {
  const { meta } = parseProspMeta(rawObs);
  const iconMap = {
    Quente: '🔥',
    Morno: '🌤️',
    Frio: '❄️',
    Nenhum: '⛔'
  };
  const icon = iconMap[meta.interesse] || '🌤️';
  const badges = [
    `${icon} ${meta.interesse || 'Morno'}`,
    `📌 ${meta.resultado || 'Falou com decisor'}`
  ];
  if (meta.segmento) badges.push(`🏷️ ${meta.segmento}`);
  if (meta.pdvs) badges.push(`🖥️ ${meta.pdvs} PDVs`);
  if (meta.retorno) badges.push(`⏰ Retorno ${typeof fmtBR === 'function' ? fmtBR(meta.retorno) : meta.retorno}`);
  return badges;
}
