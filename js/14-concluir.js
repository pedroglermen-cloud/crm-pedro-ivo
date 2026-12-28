/* Conclusão rápida da agenda */
const CQ_OPCOES = { 'Não atendeu': 1, 'Reagendar a pedido do cliente': 7, 'Sem interesse por ora': 90, 'Visitei': 7, 'Proposta enviada': 3 };

function completeAgendaContact(id) {
  const lead = allLeads.find(l => Number(l.id) === Number(id));
  if (!lead) return;
  document.getElementById('cqModal')?.remove();
  const m = document.createElement('div');
  m.id = 'cqModal'; m.className = 'modal-backdrop open'; m.style.cssText = 'display:flex;z-index:3000';
  const chip = (g, v, t) => `<button type="button" class="btn btn-outline btn-sm" data-g="${g}" data-v="${v}">${t}</button>`;
  m.innerHTML = `<div class="modal" style="max-width:460px"><div class="modal-header"><h3></h3><button type="button" class="btn btn-outline btn-sm" data-x>✕</button></div>
    <div style="padding:16px;display:grid;gap:10px">
      <strong>O que aconteceu?</strong><div style="display:flex;flex-wrap:wrap;gap:6px">${Object.keys(CQ_OPCOES).map(o => chip('res', o, o)).join('')}</div>
      <input type="text" id="cqObs" placeholder="Observação (opcional)">
      <strong>Próximo passo</strong><div style="display:flex;flex-wrap:wrap;gap:6px">${[[1,'Amanhã'],[3,'3 dias'],[7,'7 dias'],[15,'15 dias'],[90,'90 dias'],[0,'Sem retorno']].map(([v,t]) => chip('dia', v, t)).join('')}</div>
      <input type="date" id="cqData" min="${todayStr()}">
      <button type="button" class="btn btn-primary" id="cqSalvar">Salvar</button>
      <a href="#" data-ficha>Abrir ficha completa</a>
    </div></div>`;
  m.querySelector('h3').textContent = lead.empresa || lead.nome_lead || 'Lead';
  document.body.appendChild(m);

  let res = '', semRetorno = false;
  const data = m.querySelector('#cqData');
  const marcar = (g, v) => m.querySelectorAll(`[data-g="${g}"]`).forEach(b => b.className = 'btn btn-sm ' + (b.dataset.v === String(v) ? 'btn-primary' : 'btn-outline'));
  const prazo = d => { marcar('dia', d); semRetorno = d === 0; data.value = d ? addDaysISO(new Date(), d) : ''; };
  data.onchange = () => { semRetorno = false; marcar('dia', ''); };
  m.onclick = async e => {
    const t = e.target;
    if (t === m || t.hasAttribute('data-x')) return m.remove();
    if (t.hasAttribute('data-ficha')) { e.preventDefault(); m.remove(); return openClientProfile(id); }
    if (t.dataset.g === 'res') { res = t.dataset.v; marcar('res', res); prazo(CQ_OPCOES[res]); }
    if (t.dataset.g === 'dia') prazo(Number(t.dataset.v));
    if (t.id !== 'cqSalvar') return;
    if (!res) return notify('Escolha o que aconteceu.', 'warning');
    if (!data.value && !semRetorno) return notify('Escolha o próximo passo.', 'warning');
    t.disabled = true;
    const upd = { proximo_contato: data.value || null };
    if (res !== 'Não atendeu') upd.ultimo_contato = todayStr();
    if (res === 'Proposta enviada' && ['Novo','Negociando'].includes(lead.status)) upd.status = 'Proposta';
    const ok = await salvarRetorno(lead, upd, res, m.querySelector('#cqObs').value.trim() || res);
    if (ok) m.remove(); else t.disabled = false;
  };
}

async function salvarRetorno(lead, upd, resultado, descricao) {
  const { error } = await sbClient.from('leads').update(upd).eq('id', lead.id);
  if (error) { notify('Erro ao salvar: ' + error.message, 'error'); return false; }
  const h = await sbClient.from('historico').insert({ lead_id: lead.id, user_id: currentUser.id, data_hora: todayStr(), tipo: 'Retorno', resultado, descricao });
  if (h.error) notify('Agenda atualizada, mas o histórico falhou: ' + h.error.message, 'warning', 6000);
  else notify('Registrado.', 'success');
  await loadData();
  renderAgenda();
  return true;
}

async function rescheduleAgendaLead(id, days) {
  const lead = allLeads.find(l => Number(l.id) === Number(id));
  if (!lead) return;
  const base = lead.proximo_contato > todayStr() ? lead.proximo_contato : todayStr();
  const nova = addDaysISO(new Date(base + 'T12:00:00'), days);
  await salvarRetorno(lead, { proximo_contato: nova }, 'Remarcado', `Remarcado para ${fmtBR(nova)}.`);
}

async function toggleDoneManualEvent(evId) {
  if (String(evId).startsWith('ag_')) {
    saveLocalAgendaEvents(getLocalAgendaEvents().map(x => String(x.id) === String(evId) ? { ...x, done: true } : x));
  } else {
    const { error } = await sbClient.from('compromissos').update({ concluido: true }).eq('id', evId);
    if (error) return notify('Erro ao concluir: ' + error.message, 'error');
  }
  await fetchCompromissosFromSupabase();
  renderAgenda();
  notify('Compromisso concluído.', 'success');
}
