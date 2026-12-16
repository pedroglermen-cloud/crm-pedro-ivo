/* ==========================================================================
   KANBAN
   ========================================================================== */
function toggleKanbanExpand(status) {
  kanbanExpandedCols[status] = !kanbanExpandedCols[status];
  renderKanban();
}

function renderKanban() {
  const board = document.getElementById('kanbanBoard');
  const activeLeads = allLeads.filter(l => !l.arquivado);
  const KANBAN_INITIAL_LIMIT = 6;

  board.innerHTML = STATUS_LIST.map(status => {
    const stCol = getStatusColors(status);
    const items = activeLeads
      .filter(l => l.status === status)
      .sort((a, b) => (b.id || 0) - (a.id || 0));

    const total = items.reduce((s, l) => s + Number(l.valor_fechamento || l.valor_com_perm || l.valor_sem_perm || 0), 0);
    const isExpanded = Boolean(kanbanExpandedCols[status]);
    const visibleItems = isExpanded ? items : items.slice(0, KANBAN_INITIAL_LIMIT);
    const hiddenCount = Math.max(0, items.length - visibleItems.length);

    return `
      <div class="kanban-col" ondragover="event.preventDefault()" ondrop="dropLead(event, '${status}')">
        <div class="kanban-header">
          <span class="badge st-${status}">${status} (${items.length})</span>
          <strong style="font-size:11.5px;color:var(--text-secondary);">${fmtMoney(total)}</strong>
        </div>
        ${visibleItems.map(l => {
          const val = Number(l.valor_fechamento || l.valor_com_perm || l.valor_sem_perm || 0);
          return `
            <div class="kanban-card" style="border-left-color:${stCol.border};" draggable="true" ondragstart="event.dataTransfer.setData('text/plain', ${l.id})" onclick="openClientProfile(${l.id})">
              <h4>${l.empresa}</h4>
              <p>${l.nome_lead} • ${l.cidade}</p>
              <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;">
                <span class="tag-pill">${l.produto}</span>
                <small style="color:var(--text-secondary);font-weight:700;">${l.probabilidade ?? 30}%</small>
              </div>
              <div class="kanban-footer">
                <span style="color:var(--bema-cyan-bright);">${fmtMoney(val)}</span>
                <button type="button" class="btn btn-outline btn-sm" onclick="event.stopPropagation(); openLeadModal(${l.id})">✏️</button>
              </div>
            </div>
          `;
        }).join('')}
        ${items.length > KANBAN_INITIAL_LIMIT ? `
          <button type="button" class="kanban-more-btn" onclick="toggleKanbanExpand('${status}')">
            ${isExpanded ? '▲ Mostrar menos (top 6)' : `▼ Ver mais (+${hiddenCount} cards)`}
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
  if (['Fechado','Pós-Venda'].includes(newStatus) && !lead.data_fechamento) {
    updates.data_fechamento = todayStr();
    updates.valor_fechamento = Number(lead.valor_fechamento || lead.valor_com_perm || lead.valor_sem_perm || 0);
  }
  await sbClient.from('leads').update(updates).eq('id', id);
  await sbClient.from('historico').insert({
    lead_id: id, user_id: currentUser.id, data_interacao: todayStr(),
    tipo: 'Funil Kanban', resultado: `Movido para ${newStatus}`,
    descricao: `Status alterado de ${lead.status} para ${newStatus}.`
  });
  notify(`Lead movido para ${newStatus}.`, 'success', 2200);
  await loadData();
}

