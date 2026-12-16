/* ==========================================================================
   VISITAS DE PROSPECÇÃO & CONVERSÃO PARA LEAD
   ========================================================================== */
function getFilteredProspeccoes() {
  const q = (document.getElementById('pBusca')?.value || '').trim().toLowerCase();
  const qDigits = normalizeSearchDigits(q);
  const cid = (document.getElementById('pCidade')?.value || '').trim().toLowerCase();
  const cntId = document.getElementById('pContadorFilter')?.value || '';
  const stConv = document.getElementById('pStatusConv')?.value || '';
  const di = document.getElementById('pDataIni')?.value || '';
  const df = document.getElementById('pDataFim')?.value || '';

  return allProspeccoes.filter(p => {
    if (cid && !(p.cidade || '').toLowerCase().includes(cid)) return false;
    if (cntId && String(p.contador_id || '') !== String(cntId)) return false;
    if (stConv === 'PENDENTE' && p.convertido_lead_id) return false;
    if (stConv === 'CONVERTIDA' && !p.convertido_lead_id) return false;
    if (di && (p.data_visita || '') < di) return false;
    if (df && (p.data_visita || '') > df) return false;
    if (q) {
      const cntName = getContadorNameById(p.contador_id) || '';
      const textMatch = [p.nome_empresa, p.contato, p.cidade, p.endereco, p.observacao, cntName]
        .some(v => String(v || '').toLowerCase().includes(q));
      const phoneMatch = qDigits.length >= 2 && normalizeSearchDigits(p.telefone).includes(qDigits);
      if (!textMatch && !phoneMatch) return false;
    }
    return true;
  });
}

function clearProspeccoesFilters() {
  document.getElementById('pBusca').value = '';
  document.getElementById('pCidade').value = '';
  document.getElementById('pContadorFilter').value = '';
  document.getElementById('pStatusConv').value = '';
  document.getElementById('pDataIni').value = '';
  document.getElementById('pDataFim').value = '';
  renderProspeccoesTable();
}

function renderProspeccoesTable() {
  const totalVisitas = allProspeccoes.length;
  const convertidas = allProspeccoes.filter(p => Boolean(p.convertido_lead_id)).length;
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
    const isConv = Boolean(p.convertido_lead_id);
    const linkedLead = isConv ? allLeads.find(l => l.id === p.convertido_lead_id) : null;
    const cntName = getContadorNameById(p.contador_id);
    const statusBadge = isConv
      ? `<span class="badge st-Fechado" style="cursor:pointer;" title="Abrir Ficha do Lead" onclick="${linkedLead ? `openClientProfile(${linkedLead.id})` : ''}">✅ Lead #${p.convertido_lead_id}</span>`
      : `<span class="badge st-Negociando">⏳ Em Prospecção</span>`;

    return `
      <tr class="${isConv ? 'prosp-row-convertida' : 'prosp-row-pendente'}">
        <td style="white-space:nowrap;"><strong>${fmtBR(p.data_visita)}</strong></td>
        <td>
          <div class="lead-client-cell">
            <div class="lead-avatar">${getInitials(p.nome_empresa || p.contato)}</div>
            <div>
              <strong>${p.nome_empresa}</strong><br>
              <small style="color:var(--text-secondary)">👤 ${p.contato}</small>
            </div>
          </div>
        </td>
        <td style="white-space:nowrap;">${p.telefone || '—'}</td>
        <td><strong>${p.cidade || '—'}</strong></td>
        <td>${cntName ? `<span class="tag-pill">🧮 ${cntName}</span>` : '<span style="color:var(--text-muted)">Direto</span>'}</td>
        <td style="max-width:240px;">${p.observacao || '<span style="color:var(--text-muted)">—</span>'}</td>
        <td>${statusBadge}</td>
        <td style="white-space:nowrap;">
          ${!isConv
            ? `<button type="button" class="btn btn-primary btn-sm" title="Gerar Lead a partir desta prospecção" onclick="convertProspeccaoToLead(${p.id})">🚀 Gerar Lead</button>`
            : `<button type="button" class="btn btn-outline btn-sm" title="Ver Lead Gerado" onclick="${linkedLead ? `openClientProfile(${linkedLead.id})` : `notify('Lead #${p.convertido_lead_id} não encontrado na lista ativa.','info')`}">👁️ Ver Lead</button>`
          }
          <button type="button" class="btn btn-success btn-sm" title="WhatsApp" onclick="openWhatsApp('${p.telefone}','${p.contato}')">💬</button>
          <button type="button" class="btn btn-outline btn-sm" title="Editar Visita" onclick="openProspeccaoModal(${p.id})">✏️</button>
          <button type="button" class="btn btn-danger btn-sm" title="Excluir Visita" onclick="deleteProspeccao(${p.id})">🗑️</button>
        </td>
      </tr>
    `;
  }).join('') : '<tr><td colspan="8" style="text-align:center;color:var(--text-secondary);padding:20px;">Nenhuma visita de prospecção encontrada.</td></tr>';
}

function openProspeccaoModal(id = null) {
  document.getElementById('prospeccaoForm').reset();
  document.getElementById('prospId').value = '';
  document.getElementById('p_data_visita').value = todayStr();
  document.getElementById('p_contador_id').value = '';
  document.getElementById('prospModalTitle').textContent = '🚶 Nova Visita de Prospecção';

  if (id) {
    const p = allProspeccoes.find(x => x.id === id);
    if (p) {
      document.getElementById('prospModalTitle').textContent = `✏️ Editar Visita — ${p.nome_empresa}`;
      document.getElementById('prospId').value = p.id;
      document.getElementById('p_data_visita').value = p.data_visita || todayStr();
      document.getElementById('p_contato').value = p.contato || '';
      document.getElementById('p_nome_empresa').value = p.nome_empresa || '';
      document.getElementById('p_telefone').value = p.telefone || '';
      document.getElementById('p_cidade').value = p.cidade || '';
      document.getElementById('p_contador_id').value = p.contador_id || '';
      document.getElementById('p_endereco').value = p.endereco || '';
      document.getElementById('p_observacao').value = p.observacao || '';
    }
  }
  document.getElementById('prospeccaoModal').classList.add('open');
}

function closeProspeccaoModal() { document.getElementById('prospeccaoModal').classList.remove('open'); }

async function saveProspeccao(e) {
  e.preventDefault();
  const id = document.getElementById('prospId').value;
  const payload = {
    user_id: currentUser.id,
    data_visita: document.getElementById('p_data_visita').value || todayStr(),
    contato: document.getElementById('p_contato').value.trim(),
    nome_empresa: document.getElementById('p_nome_empresa').value.trim(),
    telefone: document.getElementById('p_telefone').value.trim(),
    cidade: document.getElementById('p_cidade').value.trim(),
    contador_id: Number(document.getElementById('p_contador_id')?.value) || null,
    endereco: document.getElementById('p_endereco').value.trim() || null,
    observacao: document.getElementById('p_observacao').value.trim() || null
  };

  if (id) {
    const { error } = await sbClient.from('prospeccoes').update(payload).eq('id', Number(id));
    if (error) return notify('Erro ao atualizar prospecção: ' + error.message, 'error', 6000);
    notify('Visita de prospecção atualizada!', 'success');
  } else {
    const { error } = await sbClient.from('prospeccoes').insert(payload);
    if (error) return notify('Erro ao salvar prospecção: ' + error.message, 'error', 6000);
    notify('Visita de prospecção registrada com sucesso!', 'success');
  }

  closeProspeccaoModal();
  await loadData();
}

async function deleteProspeccao(id) {
  if (!confirm('Deseja realmente excluir este registro de prospecção?')) return;
  const { error } = await sbClient.from('prospeccoes').delete().eq('id', id);
  if (error) return notify('Erro ao excluir prospecção: ' + error.message, 'error');
  notify('Prospecção excluída.', 'info');
  await loadData();
}

function convertProspeccaoToLead(prospId) {
  const p = allProspeccoes.find(x => x.id === prospId);
  if (!p) return;

  openLeadModal(null, 1);

  document.getElementById('sourceProspeccaoId').value = p.id;
  document.getElementById('modalTitle').textContent = `🚀 Gerar Lead — ${p.nome_empresa}`;
  document.getElementById('modalSubTitle').textContent = `Dados importados da visita de prospecção (${fmtBR(p.data_visita)}). Complete os demais dados comerciais.`;

  document.getElementById('f_data_cadastro').value = p.data_visita || todayStr();
  document.getElementById('f_nome_lead').value = p.contato || '';
  document.getElementById('f_empresa').value = p.nome_empresa || '';
  document.getElementById('f_telefone').value = p.telefone || '';
  document.getElementById('f_whatsapp').value = p.telefone || '';
  document.getElementById('f_cidade').value = p.cidade || '';
  document.getElementById('f_endereco').value = p.endereco || '';
  document.getElementById('f_observacoes').value = p.observacao || '';
  document.getElementById('f_origem').value = p.contador_id ? 'Contador' : 'Prospecção';
  document.getElementById('f_contador_id').value = p.contador_id || '';

  notify('Dados da prospecção carregados! Complete as informações do Lead e clique em Salvar.', 'info', 4500);
}

function exportProspeccoesCSV() {
  const headers = ['Data_Visita','Contato','Nome_Empresa','Telefone','Cidade','Contador_Indicador','Endereco','Observacao','Status_Conversao'];
  const rows = getFilteredProspeccoes().map(p => [
    p.data_visita, p.contato, p.nome_empresa, p.telefone, p.cidade,
    getContadorNameById(p.contador_id) || 'Direto',
    p.endereco || '', p.observacao || '', p.convertido_lead_id ? `Convertido (Lead #${p.convertido_lead_id})` : 'Pendente'
  ]);
  downloadCSV('visitas_prospeccao_crm.csv', headers, rows);
}

