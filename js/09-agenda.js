/* ==========================================================================
   AGENDA COMERCIAL — v20261218ag2
   Modal de Agendamento próprio (Manual / Lead / Contador / Prospecção)
   Coluna lateral compacta • Feriados unificados • Reagendamento rápido
   ========================================================================== */
const AGENDA_MANUAL_KEY = 'crm_agenda_manual_events_v1';

function getManualAgendaEvents() {
  try {
    const raw = localStorage.getItem(AGENDA_MANUAL_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch (e) {
    return [];
  }
}

function saveManualAgendaEvents(list) {
  try {
    localStorage.setItem(AGENDA_MANUAL_KEY, JSON.stringify(list));
  } catch (e) {
    console.error('Erro ao salvar agendamentos locais:', e);
  }
}

function setAgendaMode(mode) {
  agendaViewMode = mode;
  document.getElementById('btnAgViewDay').className = mode === 'day' ? 'btn btn-primary btn-sm' : 'btn btn-outline btn-sm';
  document.getElementById('btnAgViewWeek').className = mode === 'week' ? 'btn btn-primary btn-sm' : 'btn btn-outline btn-sm';
  document.getElementById('btnAgViewMonth').className = mode === 'month' ? 'btn btn-primary btn-sm' : 'btn btn-outline btn-sm';
  renderAgenda();
}

function goAgendaToday() {
  currentCalDate = new Date();
  renderAgenda();
}

function syncAgendaChips() {
  const st = document.getElementById('agendaStatusFilter')?.value || '';
  document.querySelectorAll('#agendaLegendPills .legend-chip[data-st]').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.st === st);
  });
}

function quickFilterAgendaStatus(st) {
  const sel = document.getElementById('agendaStatusFilter');
  sel.value = (sel.value === st) ? '' : st;
  syncAgendaChips();
  renderAgenda();
}

function clearAgendaFilter() {
  document.getElementById('agendaStatusFilter').value = '';
  const typeSel = document.getElementById('agendaTypeFilter');
  if (typeSel) typeSel.value = 'todos';
  const localSearch = document.getElementById('agendaLocalSearch');
  if (localSearch) localSearch.value = '';
  syncAgendaChips();
  renderAgenda();
}

function navigateAgenda(step) {
  if (agendaViewMode === 'month') currentCalDate.setMonth(currentCalDate.getMonth() + step);
  else if (agendaViewMode === 'week') currentCalDate.setDate(currentCalDate.getDate() + (step * 7));
  else currentCalDate.setDate(currentCalDate.getDate() + step);
  renderAgenda();
}

function openAgendaDayQuick(iso) {
  if (!iso) return;
  const parts = iso.split('-').map(Number);
  if (parts.length === 3) {
    currentCalDate = new Date(parts[0], parts[1] - 1, parts[2]);
    setAgendaMode('day');
  }
}

/* ---- MODAL DE AGENDAMENTO PRÓPRIO ---- */
function openAgendaEventModal(isoDate, event) {
  if (event && event.target && event.target.closest('button')) return;
  const modal = document.getElementById('agendaEventModal');
  if (!modal) return;
  document.getElementById('agendaEventForm').reset();
  document.getElementById('ag_date').value = isoDate || todayStr();
  document.getElementById('ag_link_type').value = 'manual';
  handleAgendaLinkTypeChange();
  modal.classList.add('open');
}

function closeAgendaEventModal() {
  const modal = document.getElementById('agendaEventModal');
  if (modal) modal.classList.remove('open');
}

function handleAgendaLinkTypeChange() {
  const kind = document.getElementById('ag_link_type').value;
  const searchWrap = document.getElementById('ag_search_wrap');
  const selectWrap = document.getElementById('ag_select_wrap');
  const searchLabel = document.getElementById('ag_search_label');
  const selectLabel = document.getElementById('ag_select_label');

  if (kind === 'manual') {
    searchWrap.style.display = 'none';
    selectWrap.style.display = 'none';
    return;
  }
  searchWrap.style.display = 'flex';
  selectWrap.style.display = 'flex';
  const labels = {
    lead: ['Buscar Lead', 'Selecionar Lead'],
    contador: ['Buscar Contador', 'Selecionar Contador'],
    prospeccao: ['Buscar Prospecção', 'Selecionar Prospecção']
  };
  searchLabel.textContent = labels[kind][0];
  selectLabel.textContent = labels[kind][1];
  document.getElementById('ag_link_search').value = '';
  populateAgendaLinkSelect();
}

function populateAgendaLinkSelect() {
  const kind = document.getElementById('ag_link_type').value;
  const q = (document.getElementById('ag_link_search').value || '').trim().toLowerCase();
  const sel = document.getElementById('ag_link_id');
  if (!sel) return;

  let opts = [];
  if (kind === 'lead' && Array.isArray(allLeads)) {
    opts = allLeads
      .filter(l => !l.arquivado)
      .map(l => ({ id: l.id, label: `${l.empresa || l.nome_lead} ${l.cidade ? '• ' + l.cidade : ''}`.trim(), raw: l }));
  } else if (kind === 'contador' && typeof allContadores !== 'undefined' && Array.isArray(allContadores)) {
    opts = allContadores.map(c => ({ id: c.id, label: `${c.escritorio || c.contador_nome} ${c.cidade ? '• ' + c.cidade : ''}`.trim(), raw: c }));
  } else if (kind === 'prospeccao' && typeof allProspeccoes !== 'undefined' && Array.isArray(allProspeccoes)) {
    opts = allProspeccoes.map(p => ({ id: p.id, label: `${p.nome_empresa || p.contato} ${p.cidade ? '• ' + p.cidade : ''}`.trim(), raw: p }));
  }

  if (q) opts = opts.filter(o => o.label.toLowerCase().includes(q));
  sel.innerHTML = `<option value="">-- Selecione (${opts.length}) --</option>` +
    opts.slice(0, 80).map(o => `<option value="${o.id}">${o.label}</option>`).join('');
}

function applyAgendaLinkedRecord() {
  const kind = document.getElementById('ag_link_type').value;
  const id = Number(document.getElementById('ag_link_id').value);
  if (!id) return;

  if (kind === 'lead') {
    const l = allLeads.find(x => Number(x.id) === id);
    if (!l) return;
    document.getElementById('ag_title').value = l.empresa || l.nome_lead || '';
    document.getElementById('ag_subtitle').value = l.nome_lead || '';
    document.getElementById('ag_city').value = l.cidade || '';
    document.getElementById('ag_phone').value = l.whatsapp || l.telefone || '';
  } else if (kind === 'contador' && typeof allContadores !== 'undefined') {
    const c = allContadores.find(x => Number(x.id) === id);
    if (!c) return;
    document.getElementById('ag_title').value = c.escritorio || c.contador_nome || '';
    document.getElementById('ag_subtitle').value = c.contador_nome || '';
    document.getElementById('ag_city').value = c.cidade || '';
    document.getElementById('ag_phone').value = c.whatsapp || c.telefone || '';
  } else if (kind === 'prospeccao' && typeof allProspeccoes !== 'undefined') {
    const p = allProspeccoes.find(x => Number(x.id) === id);
    if (!p) return;
    document.getElementById('ag_title').value = p.nome_empresa || p.contato || '';
    document.getElementById('ag_subtitle').value = p.contato || '';
    document.getElementById('ag_city').value = p.cidade || '';
    document.getElementById('ag_phone').value = p.telefone || '';
  }
}

async function saveAgendaEvent(e) {
  e.preventDefault();
  const kind = document.getElementById('ag_link_type').value;
  const linkId = Number(document.getElementById('ag_link_id').value) || null;
  const date = document.getElementById('ag_date').value;
  const time = document.getElementById('ag_time').value || '';
  const title = document.getElementById('ag_title').value.trim();
  const subtitle = document.getElementById('ag_subtitle').value.trim();
  const action = document.getElementById('ag_action').value;
  const city = document.getElementById('ag_city').value.trim();
  const phone = document.getElementById('ag_phone').value.trim();
  const notes = document.getElementById('ag_notes').value.trim();

  if (!date || !title) {
    notify('Informe a data e o título do compromisso.', 'warning', 3500);
    return;
  }

  // Se vinculado a um Lead, atualiza proximo_contato no Supabase
  if (kind === 'lead' && linkId) {
    const lead = allLeads.find(l => Number(l.id) === linkId);
    if (lead) {
      try {
        if (typeof sbClient !== 'undefined' && sbClient) {
          const { error } = await sbClient.from('leads').update({ proximo_contato: date }).eq('id', linkId);
          if (error) throw error;
        }
        lead.proximo_contato = date;
      } catch (err) {
        console.error(err);
        notify('Erro ao atualizar data do Lead no banco.', 'error', 4000);
        return;
      }
    }
    closeAgendaEventModal();
    if (typeof updateTopAlerts === 'function') updateTopAlerts();
    renderAgenda();
    notify(`Compromisso agendado para ${fmtBR(date)}.`, 'success', 3000);
    return;
  }

  // Manual, Contador ou Prospecção: salva na lista local de compromissos da Agenda
  const list = getManualAgendaEvents();
  list.push({
    id: 'ag_' + Date.now(),
    kind,
    linkId,
    date,
    time,
    title,
    subtitle: subtitle || (action ? action : ''),
    action,
    city,
    phone,
    notes,
    done: false
  });
  saveManualAgendaEvents(list);
  closeAgendaEventModal();
  renderAgenda();
  notify(`Compromisso salvo para ${fmtBR(date)}.`, 'success', 3000);
}

function toggleDoneManualEvent(evId) {
  const list = getManualAgendaEvents().filter(x => x.id !== evId);
  saveManualAgendaEvents(list);
  renderAgenda();
  notify('Compromisso concluído e removido da fila.', 'success', 2500);
}

/* ---- COMPATIBILIDADE COM CLIQUE NO DIA ---- */
function openNewLeadForDate(iso, event) {
  openAgendaEventModal(iso, event);
}

function buildAgendaUnifiedItems() {
  const items = [];
  if (Array.isArray(allLeads)) {
    allLeads.forEach(l => {
      if (l.arquivado || !l.proximo_contato) return;
      items.push({
        kind: 'lead',
        id: l.id,
        date: l.proximo_contato,
        time: '',
        title: l.empresa || l.nome_lead || 'Lead',
        subtitle: l.nome_lead || '',
        city: l.cidade || '',
        status: l.status || 'Novo',
        phone: l.whatsapp || l.telefone || '',
        closed: ['Fechado', 'Cancelado'].includes(l.status)
      });
    });
  }
  if (typeof allContadores !== 'undefined' && Array.isArray(allContadores)) {
    allContadores.forEach(c => {
      const dt = c.proximo_contato || c.data_proxima_visita || '';
      if (!dt) return;
      items.push({
        kind: 'contador',
        id: c.id,
        date: dt,
        time: '',
        title: c.escritorio || c.contador_nome || 'Contador',
        subtitle: c.contador_nome || '',
        city: c.cidade || '',
        status: 'Contador',
        phone: c.whatsapp || c.telefone || '',
        closed: false
      });
    });
  }
  if (typeof allProspeccoes !== 'undefined' && Array.isArray(allProspeccoes)) {
    allProspeccoes.forEach(p => {
      const dt = p.proximo_contato || p.data_retorno || '';
      if (!dt) return;
      items.push({
        kind: 'prospeccao',
        id: p.id,
        date: dt,
        time: '',
        title: p.nome_empresa || p.contato || 'Prospecção',
        subtitle: p.contato || '',
        city: p.cidade || '',
        status: 'Prospecção',
        phone: p.telefone || '',
        closed: false
      });
    });
  }
  getManualAgendaEvents().forEach(m => {
    items.push({
      kind: 'manual',
      id: m.id,
      date: m.date,
      time: m.time || '',
      title: m.title,
      subtitle: `${m.action || 'Agendamento'}${m.subtitle ? ' • ' + m.subtitle : ''}`,
      city: m.city || '',
      status: m.kind === 'contador' ? 'Contador' : (m.kind === 'prospeccao' ? 'Prospecção' : 'Novo'),
      phone: m.phone || '',
      closed: !!m.done,
      isManual: true
    });
  });
  return items;
}

function buildCalDotHTML(item) {
  const cls = item.kind === 'lead'
    ? `st-dot-${item.status}`
    : (item.kind === 'contador' ? 'st-dot-Contador' : (item.kind === 'prospeccao' ? 'st-dot-Prospeccao' : 'st-dot-Novo'));
  const handler = item.isManual
    ? `openAgendaDayQuick('${item.date}')`
    : (item.kind === 'lead'
      ? `openClientProfile(${item.id})`
      : (item.kind === 'contador' ? `openContadorProfile(${item.id})` : `openProspeccaoModal(${item.id})`));
  const icon = item.kind === 'contador' ? '🧮 ' : (item.kind === 'prospeccao' ? '🚶 ' : (item.isManual ? '📌 ' : ''));
  const prefix = item.time ? `${item.time} ` : '';
  const safeTitle = String(item.title || '').replace(/"/g, '&quot;');
  return `<button type="button" class="cal-dot cal-dot-btn ${cls}" onclick="event.stopPropagation(); ${handler}" title="${prefix}${safeTitle}">${icon}${prefix}${safeTitle}</button>`;
}

function renderAgendaCard(item, urgencyClass) {
  const safePhone = String(item.phone || '').replace(/'/g, '');
  const safeName = String(item.subtitle || item.title || '').replace(/'/g, '');
  const badgeHtml = item.isManual
    ? `<span class="badge st-Novo">Agend.</span>`
    : (item.kind === 'lead'
      ? `<span class="badge st-${item.status}">${item.status}</span>`
      : (item.kind === 'contador' ? `<span class="badge st-Novo">Contador</span>` : `<span class="badge st-Proposta">Prospecção</span>`));

  const reschedBtns = item.kind === 'lead' ? `
    <button type="button" class="ag-resched-btn" title="Adiar +1d" onclick="rescheduleAgendaLead(${item.id}, 1)">+1d</button>
    <button type="button" class="ag-resched-btn" title="Adiar +3d" onclick="rescheduleAgendaLead(${item.id}, 3)">+3d</button>
    <button type="button" class="ag-resched-btn" title="Adiar +7d" onclick="rescheduleAgendaLead(${item.id}, 7)">+7d</button>
  ` : '';

  const mainBtn = item.isManual
    ? `<button type="button" class="btn btn-primary btn-sm" onclick="toggleDoneManualEvent('${item.id}')">✓ Concluir</button>`
    : (item.kind === 'lead'
      ? `<button type="button" class="btn btn-primary btn-sm" onclick="completeAgendaContact(${item.id})">✓ Concluir</button>`
      : (item.kind === 'contador'
        ? `<button type="button" class="btn btn-primary btn-sm" onclick="openContadorProfile(${item.id})">Abrir</button>`
        : `<button type="button" class="btn btn-primary btn-sm" onclick="openProspeccaoModal(${item.id})">Abrir</button>`));

  const cardClass = item.kind === 'contador'
    ? 'is-contador'
    : (item.kind === 'prospeccao' ? 'is-prospeccao' : urgencyClass);

  return `
    <div class="agenda-item ${cardClass}">
      <div>
        <strong>${item.time ? item.time + ' • ' : ''}${item.title}</strong> ${badgeHtml}
        <small class="agenda-item-meta">${item.subtitle}${item.city ? ` • ${item.city}` : ''} • ${fmtBR(item.date)}</small>
      </div>
      <div class="agenda-item-actions">
        ${reschedBtns}
        ${safePhone ? `<button type="button" class="btn btn-success btn-sm" title="WhatsApp" onclick="openWhatsApp('${safePhone}','${safeName}')">💬</button>` : ''}
        ${mainBtn}
      </div>
    </div>
  `;
}

async function rescheduleAgendaLead(id, days) {
  const lead = allLeads.find(l => Number(l.id) === Number(id));
  if (!lead) return;
  const baseStr = lead.proximo_contato && lead.proximo_contato >= todayStr() ? lead.proximo_contato : todayStr();
  const parts = baseStr.split('-').map(Number);
  const dt = new Date(parts[0], parts[1] - 1, parts[2]);
  const newIso = addDaysISO(dt, days);

  try {
    if (typeof sbClient !== 'undefined' && sbClient) {
      const { error } = await sbClient.from('leads').update({ proximo_contato: newIso }).eq('id', id);
      if (error) throw error;
    }
    lead.proximo_contato = newIso;
    if (typeof updateTopAlerts === 'function') updateTopAlerts();
    renderAgenda();
    notify(`Retorno reagendado para ${fmtBR(newIso)}.`, 'success', 3000);
  } catch (err) {
    console.error(err);
    notify('Erro ao reagendar no banco de dados.', 'error', 4000);
  }
}

function renderAgenda() {
  const stFilter = document.getElementById('agendaStatusFilter')?.value || '';
  const typeFilter = document.getElementById('agendaTypeFilter')?.value || 'todos';
  const localQ = (document.getElementById('agendaLocalSearch')?.value || '').trim().toLowerCase();
  const globalQ = (document.getElementById('globalSearch')?.value || '').trim().toLowerCase();
  const q = localQ || globalQ;
  const hoje = todayStr();
  const next7 = addDaysISO(new Date(), 7);

  const unified = buildAgendaUnifiedItems();
  const scheduled = unified.filter(item => {
    if (typeFilter !== 'todos' && item.kind !== typeFilter && !(typeFilter === 'lead' && item.isManual)) return false;
    if (stFilter && item.status !== stFilter) return false;
    if (q) {
      const hay = `${item.title} ${item.subtitle} ${item.city} ${item.status}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  const late = scheduled.filter(i => !i.closed && i.date < hoje).sort((a, b) => a.date.localeCompare(b.date));
  const today = scheduled.filter(i => i.date === hoje);
  const up = scheduled.filter(i => i.date > hoje).sort((a, b) => a.date.localeCompare(b.date));
  const next7Count = scheduled.filter(i => i.date >= hoje && i.date <= next7).length;

  document.getElementById('cntLateBadge').textContent = late.length;
  document.getElementById('cntTodayBadge').textContent = today.length;
  document.getElementById('cntUpBadge').textContent = up.length;

  const kLate = document.getElementById('agKpiLate');
  const kToday = document.getElementById('agKpiToday');
  const kNext7 = document.getElementById('agKpiNext7');
  const kTotal = document.getElementById('agKpiTotal');
  if (kLate) kLate.textContent = late.length;
  if (kToday) kToday.textContent = today.length;
  if (kNext7) kNext7.textContent = next7Count;
  if (kTotal) kTotal.textContent = scheduled.length;

  document.getElementById('agendaLateList').innerHTML = late.length
    ? late.map(i => renderAgendaCard(i, 'is-late')).join('')
    : '<small class="agenda-empty-msg">Sem pendências atrasadas.</small>';
  document.getElementById('agendaTodayList').innerHTML = today.length
    ? today.map(i => renderAgendaCard(i, 'is-today')).join('')
    : '<small class="agenda-empty-msg">Nenhum contato para hoje.</small>';
  document.getElementById('agendaUpcomingList').innerHTML = up.length
    ? up.slice(0, 12).map(i => renderAgendaCard(i, 'is-up')).join('')
    : '<small class="agenda-empty-msg">Nenhum agendamento futuro.</small>';

  const year = currentCalDate.getFullYear(), month = currentCalDate.getMonth();
  const holMap = getHolidaysForYear(year);
  const meses = ['Janeiro','Fevereiro','Março','Abril','Maio','Junho','Julho','Agosto','Setembro','Outubro','Novembro','Dezembro'];
  const container = document.getElementById('calendarContainer');
  const MAX_DOTS = 3;

  if (agendaViewMode === 'month') {
    document.getElementById('calMonthTitle').textContent = `${meses[month]} de ${year}`;
    const firstDay = new Date(year, month, 1).getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    let html = `<div class="cal-grid">`;
    ['Dom','Seg','Ter','Qua','Qui','Sex','Sáb'].forEach((d, idx) => {
      html += `<div class="cal-day-name ${idx === 0 || idx === 6 ? 'wknd' : ''}">${d}</div>`;
    });
    for (let i = 0; i < firstDay; i++) html += `<div class="cal-cell other"></div>`;

    for (let d = 1; d <= daysInMonth; d++) {
      const iso = `${year}-${String(month+1).padStart(2,'0')}-${String(d).padStart(2,'0')}`;
      const dow = new Date(year, month, d).getDay();
      const isWeekend = dow === 0 || dow === 6;
      const hols = holMap[iso] || [];
      const hasNatHol = hols.some(h => h.type === 'nat');
      const hasMunHol = hols.some(h => h.type === 'mun');
      const evs = scheduled.filter(i => i.date === iso);
      const visibleEvs = evs.slice(0, MAX_DOTS);
      const extraCount = evs.length - visibleEvs.length;

      let cellClasses = 'cal-cell is-clickable';
      if (iso === hoje) cellClasses += ' today';
      else if (hasNatHol) cellClasses += ' holiday';
      else if (hasMunHol) cellClasses += ' holiday-municipal';
      else if (isWeekend) cellClasses += ' weekend';

      html += `
        <div class="${cellClasses}" onclick="openAgendaEventModal('${iso}', event)">
          <div class="cal-cell-head">
            <span class="cal-day-num">${d}</span>
            ${iso === hoje ? '<span class="cal-today-pill">HOJE</span>' : ''}
          </div>
          ${hols.map(h => `<div class="cal-hol-tag ${h.type}" title="${h.name}">🎉 ${h.name}</div>`).join('')}
          ${visibleEvs.map(buildCalDotHTML).join('')}
          ${extraCount > 0 ? `<button type="button" class="cal-more-pill" onclick="event.stopPropagation(); openAgendaDayQuick('${iso}')">+${extraCount} mais</button>` : ''}
        </div>
      `;
    }
    html += `</div>`;
    container.innerHTML = html;
  } else if (agendaViewMode === 'week') {
    const startOfWeek = new Date(currentCalDate);
    startOfWeek.setDate(currentCalDate.getDate() - currentCalDate.getDay());
    const endOfWeek = new Date(startOfWeek);
    endOfWeek.setDate(startOfWeek.getDate() + 6);
    document.getElementById('calMonthTitle').textContent = `Semana: ${fmtBR(addDaysISO(startOfWeek,0))} a ${fmtBR(addDaysISO(endOfWeek,0))}`;

    let html = `<div class="cal-grid">`;
    ['Dom','Seg','Ter','Qua','Qui','Sex','Sáb'].forEach((d, i) => {
      html += `<div class="cal-day-name ${i === 0 || i === 6 ? 'wknd' : ''}">${d}</div>`;
    });
    for (let i = 0; i < 7; i++) {
      const iso = addDaysISO(startOfWeek, i);
      const yr = Number(iso.slice(0, 4));
      const wkHolMap = yr === year ? holMap : getHolidaysForYear(yr);
      const hols = wkHolMap[iso] || [];
      const hasNatHol = hols.some(h => h.type === 'nat');
      const hasMunHol = hols.some(h => h.type === 'mun');
      const isWeekend = i === 0 || i === 6;
      const evs = scheduled.filter(x => x.date === iso);

      let cellClasses = 'cal-cell cal-week-cell is-clickable';
      if (iso === hoje) cellClasses += ' today';
      else if (hasNatHol) cellClasses += ' holiday';
      else if (hasMunHol) cellClasses += ' holiday-municipal';
      else if (isWeekend) cellClasses += ' weekend';

      html += `
        <div class="${cellClasses}" onclick="openAgendaEventModal('${iso}', event)">
          <div class="cal-cell-head">
            <span class="cal-day-num">${iso.slice(8,10)}/${iso.slice(5,7)}</span>
            ${iso === hoje ? '<span class="cal-today-pill">HOJE</span>' : ''}
          </div>
          ${hols.map(h => `<div class="cal-hol-tag ${h.type}" title="${h.name}">🎉 ${h.name}</div>`).join('')}
          ${evs.map(buildCalDotHTML).join('')}
        </div>
      `;
    }
    html += `</div>`;
    container.innerHTML = html;
  } else {
    const iso = addDaysISO(currentCalDate, 0);
    const hols = holMap[iso] || [];
    document.getElementById('calMonthTitle').textContent = `Agenda Diária — ${fmtBR(iso)}`;
    const evs = scheduled.filter(x => x.date === iso);
    const holBanner = hols.map(h => `<div class="cal-hol-tag ${h.type}" style="margin-bottom:8px;display:inline-block;">🎉 ${h.name}</div>`).join(' ');
    container.innerHTML = holBanner + (evs.length
      ? evs.map(i => renderAgendaCard(i, i.date < hoje ? 'is-late' : (i.date === hoje ? 'is-today' : 'is-up'))).join('')
      : `<p class="agenda-empty-msg">Nenhum compromisso agendado para ${fmtBR(iso)}.</p>`);
  }
}

async function completeAgendaContact(id) {
  openLeadModal(id, 3);
  setTimeout(() => {
    const desc = document.getElementById('h_desc');
    if (desc && desc.offsetParent !== null) desc.focus();
  }, 150);
  notify('Registre o resumo da conversa e a data do próximo passo.', 'info', 4500);
}
