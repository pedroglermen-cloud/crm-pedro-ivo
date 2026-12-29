/* Ficha de pedido: dados gravados na tabela fichas_pedido */
(function () {
  const modal = document.getElementById('fichaPedidoModal');
  if (!modal) return;
  const abrir = window.openFichaPedidoModal, fechar = window.closeFichaPedidoModal;
  let pronta = null, timer = null; // só grava depois que a ficha salva foi lida

  window.openFichaPedidoModal = async function (leadId) {
    clearTimeout(timer); pronta = null;
    document.getElementById('fp_lead_id').value = '';
    abrir(leadId);
    const id = document.getElementById('fp_lead_id').value;
    if (!id) return;
    modal.inert = true;
    try {
      const { data, error } = await sbClient.from('fichas_pedido').select('dados').eq('lead_id', Number(id)).maybeSingle();
      if (error) return notify('Não foi possível ler a ficha salva. Nada será gravado: ' + error.message, 'error', 7000);
      const lead = allLeads.find(l => String(l.id) === id);
      if (data && lead) { lead.dados_pedido = data.dados; abrir(id); }
      pronta = id;
    } finally { modal.inert = false; }
  };

  window.persistFichaPedidoData = async function (d) {
    clearTimeout(timer);
    if (!d?.lead_id || String(d.lead_id) !== pronta) return false;
    const { error } = await sbClient.from('fichas_pedido').upsert(
      { lead_id: Number(d.lead_id), user_id: currentUser.id, dados: d, updated_at: new Date().toISOString() },
      { onConflict: 'lead_id' });
    if (error) { notify('A ficha NÃO foi salva: ' + error.message, 'error', 7000); return false; }
    const lead = allLeads.find(l => String(l.id) === String(d.lead_id));
    if (lead) lead.dados_pedido = d;
    return true;
  };

  const salvar = () => persistFichaPedidoData(collectFichaPedidoData());
  const agendar = () => { clearTimeout(timer); timer = setTimeout(salvar, 1500); };
  modal.addEventListener('input', agendar);
  modal.addEventListener('change', agendar);
  modal.addEventListener('click', e => { if (e.target.closest('#fpEquipRows button')) agendar(); });

  window.closeFichaPedidoModal = function () {
    if (pronta) salvar(); // os campos são lidos antes de a janela fechar
    fechar();
  };
})();
