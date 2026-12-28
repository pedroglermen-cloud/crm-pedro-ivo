/* ==========================================================================
   AGENDA COMERCIAL — v20261218ag3
   - Botão "+ Novo Compromisso" e clique em data vazia abrem o modal próprio
   - Campos: Data, Hora, Nome do Compromisso e Descrição
   - Calendário exibe SOMENTE o nome do compromisso (igual já é)
   - Integra com tabela `compromissos` no Supabase (com fallback local)
   - Mantém 100% os agendamentos vindos das edições de Leads
   ========================================================================== */
const AGENDA_MANUAL_KEY = 'crm_agenda_manual_events_v1';
let allCompromissosCache = null;

function getLocalAgendaEvents() {
  try {
    const raw = localStorage.getItem(AGENDA_MANUAL_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch (e) {
    return [];
  }
}

function saveLocalAgendaEvents(list) {
  try {
    localStorage.setItem(AGENDA_MANUAL_KEY, JSON.stringify(list));
  } catch (e) {
    console.error('Erro ao salvar compromissos localmente:', e);
  }
}

async function fetchCompromissosFromSupabase() {
  if (typeof sbClient === 'undefined' || !sbClient) return getLocalAgendaEvents();
  try {
    const { data, error } = await sbClient
      .from('compromissos')
      .select('*')
      .order('data', { ascending: true });
    if (error) {
      // Se a tabela ainda não existir no Supabase, usa fallback local silenciosamente
      return getLocalAgendaEvents();
    }
    allCompromissosCache = Array.isArray(data) ? data : [];
    return allCompromissosCache.map(r => ({
      id: String(r.id),
      isDb: true,
      date: r.data,
      time: r.hora || '',
      title: r.titulo || '',
      notes: r.descricao || '',
      done: !!r.concluido
    }));
  } catch (e) {
    return getLocalAgendaEvents();
  }
}

function getManualAgendaEvents() {
  if (Array.isArray(allCompromissosCache)) {
    return allCompromissosCache.map(r => ({
      id: String(r.id),
      isDb: true,
      date: r.data,
      time: r.hora || '',
      title: r.titulo || '',
      notes: r.descricao || '',
      done: !!r.concluido
    }));
  }
  return getLocalAgendaEvents();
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

/* ---- MODAL DE COMPROMISSO AVULSO ---- */
function openAgendaEventModal(isoDate, event, editEventId) {
  if (event && event.target && event.target.closest('button')) return;
  const modal = document.getElementById('agendaEventModal');
  if (!modal) return;
  const form = document.getElementById('agendaEventForm');
  if (form) form.reset();

  const idInput = document.getElementById('ag_event_id');
  const titleEl = document.getElementById('agEventModalTitle');
  const delBtn = document.getElementById('btnDeleteAgendaEvent');

  if (editEventId) {
    const existing = getManualAgendaEvents().find(x => String(x.id) === String(editEventId));
    if (existing) {
      if (idInput) idInput.value = existing.id;
      document.getElementById('ag_date').value = existing.date || todayStr();
      document.getElementById('ag_time').value = existing.time || '';
      document.getElementById('ag_title').value = existing.title || '';
      document.getElementById('ag_notes').value = existing.notes || '';
      if (titleEl) titleEl.textContent = '✏️ Editar Compromisso';
      if (delBtn) delBtn.style.display = 'inline-flex';
      modal.classList.add('open');
      modal.style.display = 'flex';
      return;
    }
  }

  if (idInput) idInput.value = '';
  document.getElementById('ag_date').value = isoDate || todayStr();
  document.getElementById('ag_time').value = '';
  document.getElementById('ag_title').value = '';
  document.getElementById('ag_notes').value = '';
  if (titleEl) titleEl.textContent = '📅 Agendar Compromisso';
  if (delBtn) delBtn.style.display = 'none';

  modal.classList.add('open');
  modal.style.display = 'flex';
  setTimeout(() => {
    const t = document.getElementById('ag_title');
    if (t) t.focus();
  }, 60);
}

function closeAgendaEventModal() {
  const modal = document.getElementById('agendaEventModal');
  if (modal) {
    modal.classList.remove('open');
    modal.style.display = 'none';
  }
}

async function saveAgendaEvent(e) {
  e.preventDefault();
  const editId = (document.getElementById('ag_event_id')?.value || '').trim();
  const date = document.getElementById('ag_date').value;
  const time = document.getElementById('ag_time').value || '';
  const title = (document.getElementById('ag_title').value || '').trim().toUpperCase();
  const notes = (document.getElementById('ag_notes').value || '').trim();

  if (!date || !title) {
    notify('Informe a data e o nome do compromisso.', 'warning', 3500);
    return;
  }

  const hasSb = (typeof sbClient !== 'undefined' && sbClient);
  if (hasSb) {
    try {
      const payload = { titulo: title, data: date, hora: time || null, descricao: notes || null };
      if (editId && !String(editId).startsWith('ag_')) {
        const { error } = await sbClient.from('compromissos').update(payload).eq('id', editId);
        if (error) throw error;
      } else {
        const { error } = await sbClient.from('compromissos').insert([payload]);
        if (error) throw error;
      }
      await fetchCompromissosFromSupabase();
      closeAgendaEventModal();
      renderAgenda();
      notify(`Compromisso salvo para ${fmtBR(date)}.`, 'success', 3000);
      return;
    } catch (err) {
      console.warn('Tabela compromissos indisponível no Supabase, salvando localmente:', err);
    }
  }

  // Fallback local
  const list = getLocalAgendaEvents();
  if (editId) {
    const idx = list.findIndex(x => String(x.id) === String(editId));
    if (idx !== -1) {
      list[idx] = { ...list[idx], date, time, title, notes };
    } else {
      list.push({ id: editId, date, time, title, notes, done: false });
    }
  } else {
    list.push({ id: 'ag_' + Date.now(), date, time, title, notes, done: false });
  }
  saveLocalAgendaEvents(list);
  allCompromissosCache = null;
  closeAgendaEventModal();
  renderAgenda();
  notify(`Compromisso salvo para ${fmtBR(date)}.`, 'success', 3000);
}

async function deleteCurrentAgendaEvent() {
  const editId = (document.getElementById('ag_event_id')?.value || '').trim();
  if (!editId) return;
  await removeManualEvent(editId);
  closeAgendaEventModal();
}

async function removeManualEvent(evId) {
  const hasSb = (typeof sbClient !== 'undefined' && sbClient);
  if (hasSb && !String(evId).startsWith('ag_')) {
    try {
      const { error } = await sbClient.from('compromissos').delete().eq('id', evId);
      if (!error) {
        await fetchCompromissosFromSupabase();
        renderAgenda();
        notify('Compromisso removido.', 'success', 2500);
        return;
      }
    } catch (e) {}
  }
  const list = getLocalAgendaEvents().filter(x => String(x.id) !== String(evId));
  saveLocalAgendaEvents(list);
  allCompromissosCache = null;
  renderAgenda();
  notify('Compromisso removido.', 'success', 2500);
}

function toggleDoneManualEvent(evId) {
  removeManualEvent(evId);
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
  getManualAgendaEvents().filter(m => !m.done).forEach(m => {
    items.push({
      kind: 'manual',
      id: m.id,
      date: m.date,
      time: m.time || '',
      title: m.title,
      subtitle: m.notes || 'Compromisso',
      city: '',
      status: 'Compromisso',
      phone: '',
      closed: !!m.done,
      isManual: true
    });
  });
  return items;
}

/* ---- NA AGENDA: VISUALIZAR SOMENTE O NOME DO COMPROMISSO ---- */
function buildCalDotHTML(item) {
  const cls = item.kind === 'lead'
    ? `st-dot-${item.status}`
    : (item.kind === 'contador' ? 'st-dot-Contador' : (item.kind === 'prospeccao' ? 'st-dot-Prospeccao' : 'st-dot-Novo'));
  const handler = item.isManual
    ? `openAgendaEventModal('${item.date}', null, '${item.id}')`
    : (item.kind === 'lead'
      ? `openClientProfile(${item.id})`
      : (item.kind === 'contador' ? `openContadorProfile(${item.id})` : `openProspeccaoModal(${item.id})`));
  const safeTitle = String(item.title || '').replace(/"/g, '&quot;');
  return `<button type="button" class="cal-dot cal-dot-btn ${cls}" onclick="event.stopPropagation(); ${handler}" title="${safeTitle}">${safeTitle}</button>`;
}

function renderAgendaCard(item, urgencyClass) {
  const safePhone = String(item.phone || '').replace(/'/g, '');
  const safeName = String(item.subtitle || item.title || '').replace(/'/g, '');
  const badgeHtml = item.isManual
    ? `<span class="badge st-Novo">Compromisso</span>`
    : (item.kind === 'lead'
      ? `<span class="badge st-${item.status}">${item.status}</span>`
      : (item.kind === 'contador' ? `<span class="badge st-Novo">Contador</span>` : `<span class="badge st-Proposta">Prospecção</span>`));

  const reschedBtns = item.kind === 'lead' ? `
    <button type="button" class="ag-resched-btn" title="Adiar +1d" onclick="rescheduleAgendaLead(${item.id}, 1)">+1d</button>
    <button type="button" class="ag-resched-btn" title="Adiar +3d" onclick="rescheduleAgendaLead(${item.id}, 3)">+3d</button>
    <button type="button" class="ag-resched-btn" title="Adiar +7d" onclick="rescheduleAgendaLead(${item.id}, 7)">+7d</button>
  ` : '';

  const mainBtn = item.isManual
    ? `<button type="button" class="btn btn-outline btn-sm" onclick="openAgendaEventModal('${item.date}', null, '${item.id}')">Editar</button>
       <button type="button" class="btn btn-primary btn-sm" onclick="toggleDoneManualEvent('${item.id}')">✓ Concluir</button>`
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

  // Carrega compromissos do Supabase em segundo plano na primeira abertura
  if (allCompromissosCache === null && typeof sbClient !== 'undefined' && sbClient) {
    fetchCompromissosFromSupabase().then(() => {
      if (Array.isArray(allCompromissosCache)) renderAgenda();
    });
  }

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
