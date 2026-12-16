/* ==========================================================================
   AGENDA COMERCIAL
   ========================================================================== */
function setAgendaMode(mode) {
  agendaViewMode = mode;
  document.getElementById('btnAgViewDay').className = mode === 'day' ? 'btn btn-primary btn-sm' : 'btn btn-outline btn-sm';
  document.getElementById('btnAgViewWeek').className = mode === 'week' ? 'btn btn-primary btn-sm' : 'btn btn-outline btn-sm';
  document.getElementById('btnAgViewMonth').className = mode === 'month' ? 'btn btn-primary btn-sm' : 'btn btn-outline btn-sm';
  renderAgenda();
}

function quickFilterAgendaStatus(st) {
  document.getElementById('agendaStatusFilter').value = st;
  renderAgenda();
}
function clearAgendaFilter() {
  document.getElementById('agendaStatusFilter').value = '';
  renderAgenda();
}
function navigateAgenda(step) {
  if (agendaViewMode === 'month') currentCalDate.setMonth(currentCalDate.getMonth() + step);
  else if (agendaViewMode === 'week') currentCalDate.setDate(currentCalDate.getDate() + (step * 7));
  else currentCalDate.setDate(currentCalDate.getDate() + step);
  renderAgenda();
}

function buildCalDotHTML(l) {
  const col = getStatusColors(l.status);
  return `<div class="cal-dot" style="background:${col.bg};color:${col.fg};border-left-color:${col.border};" onclick="openClientProfile(${l.id})" title="${l.empresa} (${l.status})">${l.empresa}</div>`;
}

function renderAgenda() {
  const stFilter = document.getElementById('agendaStatusFilter').value;
  const hoje = todayStr();
  const baseLeads = allLeads.filter(l => !l.arquivado && (!stFilter || l.status === stFilter));
  const scheduled = baseLeads.filter(l => l.proximo_contato);

  const late = scheduled.filter(l => !['Fechado','Cancelado'].includes(l.status) && l.proximo_contato < hoje).sort((a,b)=>a.proximo_contato.localeCompare(b.proximo_contato));
  const today = scheduled.filter(l => l.proximo_contato === hoje);
  const up = scheduled.filter(l => l.proximo_contato > hoje).sort((a,b)=>a.proximo_contato.localeCompare(b.proximo_contato));

  document.getElementById('cntLateBadge').textContent = late.length;
  document.getElementById('cntTodayBadge').textContent = today.length;
  document.getElementById('cntUpBadge').textContent = up.length;

  const renderAgendaCard = (l, border) => `
    <div class="agenda-item" style="border-left-color:${border};">
      <div>
        <strong>${l.empresa}</strong> <span class="badge st-${l.status}">${l.status}</span><br>
        <small style="color:var(--text-secondary)">${l.nome_lead} • ${fmtBR(l.proximo_contato)}</small>
      </div>
      <div style="display:flex;gap:5px;">
        <button type="button" class="btn btn-success btn-sm" title="WhatsApp" onclick="openWhatsApp('${l.whatsapp || l.telefone}','${l.nome_lead}')">💬</button>
        <button type="button" class="btn btn-primary btn-sm" title="Concluir e Agendar Próximo" onclick="completeAgendaContact(${l.id})">✓ Concluir</button>
      </div>
    </div>
  `;

  document.getElementById('agendaLateList').innerHTML = late.length ? late.map(l => renderAgendaCard(l, '#EF4444')).join('') : '<small style="color:var(--text-secondary)">Sem pendências atrasadas.</small>';
  document.getElementById('agendaTodayList').innerHTML = today.length ? today.map(l => renderAgendaCard(l, '#F59E0B')).join('') : '<small style="color:var(--text-secondary)">Nenhum contato para hoje.</small>';
  document.getElementById('agendaUpcomingList').innerHTML = up.length ? up.slice(0,8).map(l => renderAgendaCard(l, '#00B4F0')).join('') : '<small style="color:var(--text-secondary)">Nenhum agendamento futuro.</small>';

  const year = currentCalDate.getFullYear(), month = currentCalDate.getMonth();
  const holMap = getHolidaysForYear(year);
  const meses = ['Janeiro','Fevereiro','Março','Abril','Maio','Junho','Julho','Agosto','Setembro','Outubro','Novembro','Dezembro'];
  const container = document.getElementById('calendarContainer');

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
      const evs = scheduled.filter(l => l.proximo_contato === iso);

      let cellClasses = 'cal-cell';
      if (iso === hoje) cellClasses += ' today';
      else if (hasNatHol) cellClasses += ' holiday';
      else if (hasMunHol) cellClasses += ' holiday-municipal';
      else if (isWeekend) cellClasses += ' weekend';

      html += `
        <div class="${cellClasses}">
          <div style="display:flex;justify-content:space-between;align-items:center;">
            <span class="cal-day-num">${d}</span>
            ${iso === hoje ? '<span class="cal-today-pill">HOJE</span>' : ''}
          </div>
          ${hols.map(h => `<div class="cal-hol-tag ${h.type}" title="${h.name}">🎉 ${h.name}</div>`).join('')}
          ${evs.map(buildCalDotHTML).join('')}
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
      const isWeekend = i === 0 || i === 6;
      const evs = scheduled.filter(l => l.proximo_contato === iso);
      html += `
        <div class="cal-cell ${iso === hoje ? 'today' : (isWeekend ? 'weekend' : '')}" style="min-height:210px;">
          <div style="display:flex;justify-content:space-between;align-items:center;">
            <span class="cal-day-num">${iso.slice(8,10)}/${iso.slice(5,7)}</span>
            ${iso === hoje ? '<span class="cal-today-pill">HOJE</span>' : ''}
          </div>
          ${evs.map(buildCalDotHTML).join('')}
        </div>
      `;
    }
    html += `</div>`;
    container.innerHTML = html;
  } else {
    const iso = addDaysISO(currentCalDate, 0);
    document.getElementById('calMonthTitle').textContent = `Agenda Diária — ${fmtBR(iso)}`;
    const evs = scheduled.filter(l => l.proximo_contato === iso);
    container.innerHTML = evs.length ? evs.map(l => renderAgendaCard(l, '#00B4F0')).join('') : `<p style="color:var(--text-secondary);padding:16px;">Nenhum compromisso agendado para ${fmtBR(iso)}.</p>`;
  }
}

async function completeAgendaContact(id) {
  openLeadModal(id, 3);
  document.getElementById('h_desc').focus();
  notify('Registre o resumo da conversa e a data do próximo passo.', 'info', 4500);
}

