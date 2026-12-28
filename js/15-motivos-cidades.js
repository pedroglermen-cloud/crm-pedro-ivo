/* Motivos de perda padronizados e cidades do IBGE */
const MOTIVOS_PADRAO = ['Sistema mais completo','Preço','Concorrência','Adiou o projeto','Sem necessidade por ora','Sem orçamento','Adaptação'];
let motivosPerda = null;

async function carregarMotivos() {
  if (motivosPerda) return;
  const { data, error } = await sbClient.from('configuracoes_crm').select('valor').eq('user_id', currentUser.id).eq('chave', 'motivos_perda').maybeSingle();
  if (!error) motivosPerda = Array.isArray(data?.valor) ? data.valor : [...MOTIVOS_PADRAO];
}

function preencherMotivos(atual) {
  const sel = document.getElementById('f_motivo_perda');
  const lista = [...(motivosPerda || MOTIVOS_PADRAO)];
  if (atual && !lista.includes(atual)) lista.push(atual);
  sel.replaceChildren(new Option('Selecione o motivo...', ''), ...lista.map(m => new Option(m, m)));
  sel.value = atual || '';
}

async function salvarMotivos(lista) {
  const { error } = await sbClient.from('configuracoes_crm').upsert({ user_id: currentUser.id, chave: 'motivos_perda', valor: lista, updated_at: new Date().toISOString() }, { onConflict: 'user_id,chave' });
  if (error) return notify('Erro ao salvar motivos: ' + error.message, 'error');
  motivosPerda = lista;
  preencherMotivos(document.getElementById('f_motivo_perda').value);
}

async function gerenciarMotivos() {
  await carregarMotivos();
  if (!motivosPerda) return notify('Não foi possível carregar os motivos.', 'error');
  document.getElementById('motModal')?.remove();
  const m = document.createElement('div');
  m.id = 'motModal'; m.className = 'modal-backdrop open'; m.style.cssText = 'display:flex;z-index:3100';
  m.innerHTML = `<div class="modal" style="max-width:420px"><div class="modal-header"><h3>Motivos de perda</h3><button type="button" class="btn btn-outline btn-sm" data-x>✕</button></div>
    <div style="padding:16px;display:grid;gap:8px"><div id="motLista" style="display:grid;gap:6px"></div><input type="text" id="motNovo" placeholder="Novo motivo"><button type="button" class="btn btn-primary" data-add>Adicionar</button></div></div>`;
  document.body.appendChild(m);
  const desenhar = () => m.querySelector('#motLista').replaceChildren(...motivosPerda.map((t, i) => {
    const d = document.createElement('div'); d.style.cssText = 'display:flex;justify-content:space-between;gap:8px';
    const s = document.createElement('span'); s.textContent = t;
    const b = document.createElement('button'); b.type = 'button'; b.className = 'btn btn-outline btn-sm'; b.textContent = 'Remover'; b.dataset.i = i;
    d.append(s, b); return d;
  }));
  desenhar();
  m.onclick = async e => {
    const t = e.target;
    if (t === m || t.hasAttribute('data-x')) return m.remove();
    if (t.dataset.i !== undefined) await salvarMotivos(motivosPerda.filter((_, i) => i !== Number(t.dataset.i)));
    else if (t.hasAttribute('data-add')) {
      const v = m.querySelector('#motNovo').value.trim().replace(/[<>"']/g, '');
      if (!v || motivosPerda.some(x => x.toLowerCase() === v.toLowerCase())) return;
      await salvarMotivos([...motivosPerda, v]);
      m.querySelector('#motNovo').value = '';
    } else return;
    desenhar();
  };
}

const cidadesUF = {};
async function carregarCidades() {
  const uf = document.getElementById('f_estado').value;
  const dl = document.getElementById('listaCidades');
  dl.replaceChildren();
  if (!uf) return;
  if (!cidadesUF[uf]) {
    try {
      const r = await fetch(`https://servicodados.ibge.gov.br/api/v1/localidades/estados/${uf}/municipios?orderBy=nome`);
      if (!r.ok) return;
      cidadesUF[uf] = (await r.json()).map(c => c.nome);
    } catch (e) { return; } // sem internet: aceita o que for digitado
  }
  if (document.getElementById('f_estado').value === uf) dl.replaceChildren(...cidadesUF[uf].map(n => new Option(n)));
}

(function () {
  const velho = document.getElementById('f_motivo_perda');
  const sel = document.createElement('select'); sel.id = velho.id; sel.className = velho.className;
  const btn = document.createElement('button'); btn.type = 'button'; btn.className = 'btn btn-outline btn-sm'; btn.textContent = '⚙ Gerenciar motivos'; btn.style.marginTop = '6px'; btn.onclick = gerenciarMotivos;
  velho.replaceWith(sel); sel.after(btn); preencherMotivos('');

  const cidade = document.getElementById('f_cidade');
  cidade.setAttribute('list', 'listaCidades'); cidade.autocomplete = 'off'; cidade.placeholder = 'Digite para buscar...';
  cidade.insertAdjacentHTML('afterend', '<datalist id="listaCidades"></datalist>');
  cidade.addEventListener('focus', carregarCidades);
  document.getElementById('f_estado').addEventListener('change', () => { cidade.value = ''; carregarCidades(); });

  const abrir = window.openLeadModal;
  window.openLeadModal = async function (id = null, tab = 1) {
    preencherMotivos('');
    abrir(id, tab);
    await carregarMotivos();
    const lead = allLeads.find(l => Number(l.id) === Number(id));
    preencherMotivos(lead?.motivo_perda || document.getElementById('f_motivo_perda').value);
    carregarCidades();
  };

  const salvar = window.saveLead;
  window.saveLead = function (e) {
    e.preventDefault();
    const lista = cidadesUF[document.getElementById('f_estado').value];
    if (lista && !lista.some(n => normCidade(n) === normCidade(cidade.value))) return notify('Escolha uma cidade da lista do estado selecionado.', 'warning', 5000);
    return salvar(e);
  };
})();
