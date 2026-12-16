/* ==========================================================================
   MÓDULO DE CONTADORES, VISITAS E INDICAÇÕES
   ========================================================================== */
async function loadContadoresData() {
  if (!sbClient || !currentUser) return;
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
    allContadores.map(c => `<option value="${c.id}">${c.escritorio} (${c.contador_nome}${c.cidade ? ' - ' + c.cidade : ''})</option>`).join('');

  document.querySelectorAll('.contador-select-dinamico').forEach(sel => {
    const prev = sel.value;
    sel.innerHTML = optionsHtml;
    sel.value = prev;
  });

  const filterHtml = '<option value="">Contador: Todos</option>' +
    allContadores.map(c => `<option value="${c.id}">🧮 ${c.escritorio}</option>`).join('');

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
  renderContadoresTable();
}

function renderContadoresTable() {
  const q = (document.getElementById('cntBusca')?.value || '').trim().toLowerCase();
  const qDigits = normalizeSearchDigits(q);
  const cid = (document.getElementById('cntCidade')?.value || '').trim().toLowerCase();
  const niv = document.getElementById('cntNivel')?.value || '';

  const filtered = allContadores.filter(c => {
    if (cid && !(c.cidade || '').toLowerCase().includes(cid)) return false;
    if (niv && c.nivel_parceria !== niv) return false;
    if (q) {
      const textMatch = [c.escritorio, c.contador_nome, c.sistema_contabil, c.cidade, c.crc, c.observacoes]
        .some(v => String(v || '').toLowerCase().includes(q));
      const phoneMatch = qDigits.length >= 2 && normalizeSearchDigits(c.telefone).includes(qDigits);
      if (!textMatch && !phoneMatch) return false;
    }
    return true;
  });

  const totalLeadsIndicados = allLeads.filter(l => l.contador_id).length;
  const totalProspIndicadas = allProspeccoes.filter(p => p.contador_id).length;
  const vendasIndicadas = allLeads.filter(l => l.contador_id && ['Fechado', 'Pós-Venda'].includes(l.status));
  const fatIndicado = vendasIndicadas.reduce((s, l) => s + (Number(l.valor_fechamento) || 0), 0);

  const kpiEl = document.getElementById('contadoresSummaryKpis');
  if (kpiEl) {
    kpiEl.innerHTML = `
      <div class="kpi-card cyber-glow"><div class="kpi-head"><span class="kpi-title">Escritórios Parceiros</span><span>🧮</span></div><div class="kpi-val">${allContadores.length}</div><div class="kpi-sub">Base contábil cadastrada</div></div>
      <div class="kpi-card purple cyber-glow"><div class="kpi-head"><span class="kpi-title">Indicações Totais</span><span>🤝</span></div><div class="kpi-val">${totalLeadsIndicados + totalProspIndicadas}</div><div class="kpi-sub">${totalLeadsIndicados} leads • ${totalProspIndicadas} prospecções</div></div>
      <div class="kpi-card green cyber-glow"><div class="kpi-head"><span class="kpi-title">Vendas via Contadores</span><span>🏆</span></div><div class="kpi-val">${vendasIndicadas.length}</div><div class="kpi-sub">Clientes fechados por indicação</div></div>
      <div class="kpi-card amber cyber-glow"><div class="kpi-head"><span class="kpi-title">Receita Gerada</span><span>💰</span></div><div class="kpi-val">${fmtMoney(fatIndicado)}</div><div class="kpi-sub">Faturamento vindo de parceiros</div></div>
    `;
  }

  const indEl = document.getElementById('contadoresCountIndicator');
  if (indEl) indEl.textContent = `${filtered.length} escritório(s) exibido(s)`;

  const tbody = document.getElementById('contadoresTableBody');
  if (!tbody) return;

  tbody.innerHTML = filtered.length ? filtered.map(c => {
    const leadsCnt = allLeads.filter(l => Number(l.contador_id) === Number(c.id));
    const prospCnt = allProspeccoes.filter(p => Number(p.contador_id) === Number(c.id));
    const fechCnt = leadsCnt.filter(l => ['Fechado', 'Pós-Venda'].includes(l.status));
    const ultimaVisita = c.visitas.length ? fmtBR(c.visitas[0].data_visita) : (c.ultimo_contato ? fmtBR(c.ultimo_contato) : 'Sem visita');

    const badgeClass = c.nivel_parceria === 'Estratégico' ? 'st-Fechado'
      : c.nivel_parceria === 'Ativo' ? 'st-Novo'
      : c.nivel_parceria === 'Em Prospecção' ? 'st-Negociando' : 'st-Cancelado';

    const rowClass = c.nivel_parceria === 'Estratégico' ? 'cnt-row-estrategico'
      : c.nivel_parceria === 'Ativo' ? 'cnt-row-ativo'
      : c.nivel_parceria === 'Em Prospecção' ? 'cnt-row-prosp' : '';

    return `
      <tr class="${rowClass}" style="cursor:pointer;" onclick="openContadorModal(${c.id}, 1)">
        <td>
          <div class="lead-client-cell">
            <div class="lead-avatar">${getInitials(c.escritorio)}</div>
            <div>
              <strong>${c.escritorio}</strong><br>
              <small style="color:var(--text-secondary)">👤 ${c.contador_nome} ${c.crc ? '• CRC: ' + c.crc : ''}</small>
            </div>
          </div>
        </td>
        <td><strong>${c.telefone || '—'}</strong><br><small style="color:var(--text-secondary)">📍 ${c.cidade || '—'}/${c.estado || ''}</small></td>
        <td><span class="tag-pill">${c.sistema_contabil || 'Não informado'}</span></td>
        <td><span class="badge ${badgeClass}">${c.nivel_parceria}</span></td>
        <td><strong>${ultimaVisita}</strong><br><small style="color:var(--text-secondary)">${c.visitas.length} visita(s)</small></td>
        <td>
          <span class="tag-pill">${prospCnt.length} Prosp.</span>
          <span class="tag-pill">${leadsCnt.length} Leads</span>
        </td>
        <td><strong style="color:var(--success);">${fechCnt.length} venda(s)</strong></td>
        <td style="white-space:nowrap;" onclick="event.stopPropagation()">
          <button type="button" class="btn btn-primary btn-sm" title="Registrar Visita" onclick="openContadorModal(${c.id}, 2)">📍 Visita</button>
          <button type="button" class="btn btn-outline btn-sm" title="Ver Indicações" onclick="openContadorModal(${c.id}, 3)">🔗 Indicações</button>
          <button type="button" class="btn btn-success btn-sm" title="WhatsApp" onclick="openWhatsApp('${c.whatsapp || c.telefone}','${c.contador_nome}')">💬</button>
          <button type="button" class="btn btn-danger btn-sm" title="Excluir" onclick="deleteContador(${c.id})">🗑️</button>
        </td>
      </tr>
    `;
  }).join('') : '<tr><td colspan="8" style="text-align:center;color:var(--text-secondary);padding:20px;">Nenhum contador cadastrado.</td></tr>';
}

function switchContadorTab(tabNum) {
  ['cntTab1', 'cntTab2', 'cntTab3'].forEach((id, idx) => {
    document.getElementById(id).classList.toggle('active', (idx + 1) === tabNum);
  });
  document.querySelectorAll('#contadorModal .modal-step-btn').forEach((btn, idx) => {
    btn.classList.toggle('active', (idx + 1) === tabNum);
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
            <strong style="color:var(--bema-cyan-bright);font-size:12px;">${v.tipo}</strong>
            <small style="color:var(--text-secondary);">${fmtBR(v.data_visita)}</small>
          </div>
          <div style="font-size:12.5px;">${v.resumo}</div>
          ${v.proxima_acao ? `<small style="color:var(--text-secondary);">➡️ Próx.: <strong>${v.proxima_acao}</strong></small>` : ''}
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
                return `<option value="${l.id}">${l.empresa} (${l.nome_lead}) • ${l.status}${atualCnt ? ' [Atual: ' + atualCnt + ']' : ''}</option>`;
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
                return `<option value="${p.id}">${p.nome_empresa} (${p.contato}) • ${fmtBR(p.data_visita)}${atualCnt ? ' [Atual: ' + atualCnt + ']' : ''}</option>`;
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
            <strong>${l.empresa}</strong> (${l.nome_lead}) • <span class="badge st-${l.status}">${l.status}</span><br>
            <small style="color:var(--text-secondary)">${l.produto_vendido || l.produto} • ${fmtMoney(l.valor_fechamento || l.valor_com_perm)}</small>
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
            <strong>${p.nome_empresa}</strong> (${p.contato}) • <small>${fmtBR(p.data_visita)}</small><br>
            <small style="color:var(--text-secondary)">${p.cidade} • ${p.observacao || ''}</small>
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
  const headers = ['Escritorio','Contador','CRC','Telefone','WhatsApp','Email','Cidade','UF','Sistema_Contabil','Nivel_Parceria','Total_Visitas','Leads_Indicados','Prospeccoes_Indicadas'];
  const rows = allContadores.map(c => {
    const leadsCnt = allLeads.filter(l => Number(l.contador_id) === Number(c.id)).length;
    const prospCnt = allProspeccoes.filter(p => Number(p.contador_id) === Number(c.id)).length;
    return [
      c.escritorio, c.contador_nome, c.crc || '', c.telefone || '', c.whatsapp || '',
      c.email || '', c.cidade || '', c.estado || '', c.sistema_contabil || '',
      c.nivel_parceria || '', c.visitas.length, leadsCnt, prospCnt
    ];
  });
  downloadCSV('contadores_parceiros_crm.csv', headers, rows);
}

