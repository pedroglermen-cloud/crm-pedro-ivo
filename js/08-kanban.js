/* ==========================================================================
   KANBAN — FUNIL VISUAL COM FILTROS, TRIAGEM RÁPIDA & DRAG-AND-DROP
   ========================================================================== */

let kanbanQuickFilter = 'todos';

function setKanbanQuickFilter(filter, btnEl) {
  kanbanQuickFilter = filter;
  document.querySelectorAll('#kanbanQuickPills .quick-filter-pill').forEach(b => b.classList.remove('active'));
  if (btnEl) btnEl.classList.add('active');
  renderKanban();
}

function clearKanbanFilters() {
  const ids = ['kBusca', 'kProduto', 'kCidade', 'kContadorFilter'];
  ids.forEach(id => {
    const el = document.getElementById(id);
    if (el) el.value = '';
  });
  kanbanQuickFilter = 'todos';
  document.querySelectorAll('#kanbanQuickPills .quick-filter-pill').forEach(b => {
    b.classList.toggle('active', b.dataset.kf === 'todos');
  });
  renderKanban();
}

function toggleKanbanExpand(status) {
  kanbanExpandedCols[status] = !kanbanExpandedCols[status];
  renderKanban();
}

function _kanbanDaysSince(dateStr) {
  if (!dateStr) return 999;
  const d = new Date(dateStr + 'T00:00:00');
  const now = new Date(todayStr() + 'T00:00:00');
  return Math.floor((now - d) / 86400000);
}

function _kanbanInitials(name) {
  if (!name) return 'PI';
  const parts = String(name).trim().split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

function _kanbanGetContadorName(id) {
  if (!id || typeof allContadores === 'undefined') return '';
  const c = allContadores.find(x => String(x.id) === String(id));
  return c ? (c.escritorio || c.contador_nome || '') : '';
}

function _kanbanMatchesQuick(l, qf) {
  const today = todayStr();
  const isClosed = ['Fechado', 'Pós-Venda', 'Cancelado'].includes(l.status);
  if (qf === 'quentes') return !isClosed && Number(l.probabilidade ?? 30) >= 70;
  if (qf === 'parados') return !isClosed && _kanbanDaysSince(l.ultimo_contato || l.data_cadastro) > 7;
  if (qf === 'hoje') return !isClosed && l.proximo_contato === today;
  return true;
}

function renderKanban() {
  const board = document.getElementById('kanbanBoard');
  if (!board) return;

  const activeLeads = (allLeads || []).filter(l => !l.arquivado);
  const today = todayStr();

  // Atualizar subtítulo com contagem total
  const subEl = document.getElementById('kanbanSubtitleCount');
  if (subEl) {
    subEl.textContent = `${activeLeads.length} lead${activeLeads.length !== 1 ? 's' : ''} ativo${activeLeads.length !== 1 ? 's' : ''} • Pedro Ivo • BemaSoft`;
  }

  // Atualizar contadores nos chips de triagem rápida
  const qfTodos = document.getElementById('kfCountTodos');
  const qfQuentes = document.getElementById('kfCountQuentes');
  const qfParados = document.getElementById('kfCountParados');
  const qfHoje = document.getElementById('kfCountHoje');
  if (qfTodos) qfTodos.textContent = activeLeads.length;
  if (qfQuentes) qfQuentes.textContent = activeLeads.filter(l => _kanbanMatchesQuick(l, 'quentes')).length;
  if (qfParados) qfParados.textContent = activeLeads.filter(l => _kanbanMatchesQuick(l, 'parados')).length;
  if (qfHoje) qfHoje.textContent = activeLeads.filter(l => _kanbanMatchesQuick(l, 'hoje')).length;

  // Ler filtros da toolbar do Kanban
  const busca = (document.getElementById('kBusca')?.value || '').trim().toLowerCase();
  const fProd = document.getElementById('kProduto')?.value || '';
  const fCid = (document.getElementById('kCidade')?.value || '').trim().toLowerCase();
  const fCnt = document.getElementById('kContadorFilter')?.value || '';

  const filteredLeads = activeLeads.filter(l => {
    if (!_kanbanMatchesQuick(l, kanbanQuickFilter)) return false;
    if (fProd && l.produto !== fProd) return false;
    if (fCid && !(l.cidade || '').toLowerCase().includes(fCid)) return false;
    if (fCnt && String(l.contador_id || '') !== String(fCnt)) return false;
    if (busca) {
      const hay = [
        l.empresa, l.razao_social, l.nome_lead, l.cnpj,
        l.telefone, l.whatsapp, l.cidade, l.etiquetas, l.produto
      ].filter(Boolean).join(' ').toLowerCase();
      if (!hay.includes(busca)) return false;
    }
    return true;
  });

  const KANBAN_INITIAL_LIMIT = 6;

  board.innerHTML = STATUS_LIST.map(status => {
    const stCol = getStatusColors(status);
    const items = filteredLeads
      .filter(l => l.status === status)
      .sort((a, b) => (b.id || 0) - (a.id || 0));

    const total = items.reduce((s, l) => s + Number(l.valor_fechamento || l.valor_com_perm || l.valor_sem_perm || 0), 0);
    const avg = items.length ? total / items.length : 0;
    const isClosed = ['Fechado', 'Pós-Venda', 'Cancelado'].includes(status);
    const quentesCount = !isClosed ? items.filter(l => Number(l.probabilidade ?? 30) >= 70).length : 0;
    const paradosCount = !isClosed ? items.filter(l => _kanbanDaysSince(l.ultimo_contato || l.data_cadastro) > 7).length : 0;

    let colMetaText = `Média ${fmtMoney(avg)}`;
    if (!isClosed && quentesCount > 0) colMetaText += ` • ${quentesCount} quente${quentesCount > 1 ? 's' : ''}`;
    else if (!isClosed && paradosCount > 0) colMetaText += ` • ${paradosCount} parado${paradosCount > 1 ? 's' : ''}`;
    else if (status === 'Fechado') colMetaText = `Ticket ${fmtMoney(avg)}`;
    else if (status === 'Pós-Venda') colMetaText = `${items.length} ativo${items.length !== 1 ? 's' : ''}`;

    const isExpanded = Boolean(kanbanExpandedCols[status]);
    const limite = ['Fechado','Cancelado'].includes(status) ? 0 : KANBAN_INITIAL_LIMIT;
    const visibleItems = isExpanded ? items : items.slice(0, limite);
    const hiddenCount = Math.max(0, items.length - visibleItems.length);

    return `
      <div class="kanban-col" ondragover="event.preventDefault(); this.classList.add('drag-over');" ondragleave="this.classList.remove('drag-over');" ondrop="this.classList.remove('drag-over'); dropLead(event, '${status}')">
        <div class="kanban-header">
          <div class="kanban-header-top">
            <span class="badge st-${status}">${status} (${items.length})</span>
            <strong class="kanban-col-total">${fmtMoney(total)}</strong>
          </div>
          <div class="kanban-col-meta">${colMetaText}</div>
        </div>
        ${visibleItems.length === 0 ? `<div class="kanban-empty">Nenhum lead nesta etapa</div>` : ''}
        ${visibleItems.map(l => {
          const val = Number(l.valor_fechamento || l.valor_com_perm || l.valor_sem_perm || 0);
          const prob = Number(l.probabilidade ?? 30);
          const daysNoContact = _kanbanDaysSince(l.ultimo_contato || l.data_cadastro);
          const isStale = !isClosed && daysNoContact > 7;
          const isToday = !isClosed && l.proximo_contato === today;
          const isHot = !isClosed && prob >= 70;
          const cntName = _kanbanGetContadorName(l.contador_id);
          const phoneClean = (l.whatsapp || l.telefone || '').replace(/\D/g, '');
          const waHref = phoneClean ? `https://wa.me/55${phoneClean}` : '';

          const tags = [];
          if (l.produto) tags.push(`<span class="tag-pill">${l.produto}</span>`);
          if (isHot) tags.push(`<span class="k-tag hot">🔥 Quente</span>`);
          else if (isToday) tags.push(`<span class="k-tag today">📞 Hoje</span>`);
          else if (isStale) tags.push(`<span class="k-tag stale">⚠️ Parado >7d</span>`);
          else if (cntName) tags.push(`<span class="k-tag cnt">🧮 Indicação</span>`);
          else if (status === 'Fechado' || status === 'Pós-Venda') tags.push(`<span class="k-tag win">✅ Ganho</span>`);

          const proxFmt = l.proximo_contato ? l.proximo_contato.split('-').reverse().slice(0, 2).join('/') : '';

          return `
            <div class="kanban-card" style="border-left-color:${stCol.border};" draggable="true" ondragstart="event.dataTransfer.setData('text/plain', ${l.id})" onclick="openClientProfile(${l.id})">
              <div class="kanban-card-head">
                <h4>${l.empresa}</h4>
                <span class="kanban-card-prob">${prob}%</span>
              </div>
              <p class="kanban-card-sub">${l.nome_lead || 'Sem contato'} • ${l.cidade || '—'}</p>
              <div class="kanban-tags-row">${tags.join('')}</div>
              <div class="kanban-footer">
                <span class="kanban-card-val">${fmtMoney(val)}</span>
                <div class="kanban-card-actions">
                  ${proxFmt && !isClosed ? `<span class="k-date-pill" title="Próximo contato">📅 ${proxFmt}</span>` : ''}
                  ${waHref ? `<a class="k-icon-btn wa" href="${waHref}" target="_blank" rel="noopener" title="Abrir WhatsApp" onclick="event.stopPropagation()">💬</a>` : ''}
                  <button type="button" class="k-icon-btn" title="Editar Lead" onclick="event.stopPropagation(); openLeadModal(${l.id})">✏️</button>
                  <span class="k-avatar-mini" title="${l.responsavel || 'Pedro Ivo'}">${_kanbanInitials(l.responsavel || 'Pedro Ivo')}</span>
                </div>
              </div>
            </div>
          `;
        }).join('')}
        ${items.length > limite ? `
          <button type="button" class="kanban-more-btn" onclick="toggleKanbanExpand('${status}')">
            ${isExpanded ? '▲ Recolher' : `▼ Ver mais (+${hiddenCount} cards)`}
          </button>
        ` : ''}
      </div>
    `;
  }).join('');
}

async function dropLead(e, newStatus) {
  e.preventDefault();
  const id = Number(e.dataTransfer.getData('text/plain'));
  const lead = allLeads.find(l => l.id === id);
  if (!lead || lead.status === newStatus) return;

  const updates = { status: newStatus, ultimo_contato: todayStr() };
  if (['Fechado','Pós-Venda'].includes(newStatus)) updates.probabilidade = 100;
  if (newStatus === 'Cancelado') updates.probabilidade = 0;
  if (['Fechado','Pós-Venda'].includes(newStatus) && !lead.data_fechamento) {
    updates.data_fechamento = todayStr();
    updates.valor_fechamento = Number(lead.valor_fechamento || lead.valor_com_perm || lead.valor_sem_perm || 0);
  }
  const { error } = await sbClient.from('leads').update(updates).eq('id', id);
  if (error) return notify('Erro ao mover: ' + error.message, 'error');
  await sbClient.from('historico').insert({
    lead_id: id, user_id: currentUser.id, data_hora: todayStr(),
    tipo: 'Funil Kanban', resultado: `Movido para ${newStatus}`,
    descricao: `Status alterado de ${lead.status} para ${newStatus}.`
  });
  notify(`Lead movido para ${newStatus}.`, 'success', 2200);
  await loadData();
}
