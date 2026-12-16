const LeadsModule = {
  async carregar() {
    if (!supabaseClient) return;
    const { data, error } = await supabaseClient
      .from("leads")
      .select("*")
      .order("created_at", { ascending: false });

    if (!error && data) {
      AppState.leads = data;
      this.renderTudo();
    }
  },

  getLeadsFiltrados() {
    const termo = (document.getElementById("search-leads")?.value || "").toLowerCase();
    return AppState.leads.filter(l => {
      const matchCidade = AppState.cidadeFiltro === "TODAS" ||
        (l.cidade || "").toLowerCase().includes(AppState.cidadeFiltro.toLowerCase());
      const matchTermo = !termo ||
        (l.empresa || "").toLowerCase().includes(termo) ||
        (l.cnpj || "").toLowerCase().includes(termo);
      return matchCidade && matchTermo;
    });
  },

  renderTudo() {
    this.renderTabela();
    this.renderKanban();
    this.renderComissoes();
    DashboardModule.atualizar();
    ContadoresModule.renderTabela();
  },

  renderTabela() {
    const tbody = document.getElementById("tbody-leads");
    if (!tbody) return;

    tbody.innerHTML = this.getLeadsFiltrados().map(l => `
      <tr>
        <td><strong>${l.empresa}</strong><br><small class="muted">${l.telefone || ""}</small></td>
        <td>${l.cnpj || "-"}</td>
        <td>${l.cidade || "-"}</td>
        <td><span class="badge ${l.etapa === "Fechado" ? "badge-success" : "badge-info"}">${l.etapa}</span></td>
        <td>Imp: ${formatCurrency(l.valor_implantacao)}<br>Mens: ${formatCurrency(l.valor_mensalidade)}</td>
        <td>
          <button class="btn btn-secondary btn-sm" onclick="LeadsModule.editarLead('${l.id}')">Editar</button>
          <button class="btn btn-primary btn-sm" onclick="FichaPedidoModule.preencherDeLead('${l.id}')">Ficha Pedido</button>
        </td>
      </tr>
    `).join("");
  },

  renderKanban() {
    const board = document.getElementById("kanban-board");
    if (!board) return;

    const leads = this.getLeadsFiltrados();
    board.innerHTML = AppState.etapasFunil.map(etapa => {
      const cards = leads.filter(l => l.etapa === etapa);
      return `
        <div class="kanban-col">
          <h4><span>${etapa}</span><span>${cards.length}</span></h4>
          ${cards.map(c => `
            <div class="kanban-card" onclick="LeadsModule.editarLead('${c.id}')">
              <strong>${c.empresa}</strong>
              <div class="muted">${c.cidade || ""}</div>
              <div style="margin-top:6px; font-size:0.8rem; color:var(--success);">
                ${formatCurrency(c.valor_mensalidade)}/mês
              </div>
            </div>
          `).join("")}
        </div>
      `;
    }).join("");
  },

  renderComissoes() {
    const tbody = document.getElementById("tbody-comissoes");
    if (!tbody) return;

    const fechados = this.getLeadsFiltrados().filter(l => l.etapa === "Fechado");
    tbody.innerHTML = fechados.map(l => {
      const imp = parseFloat(l.valor_implantacao) || 0;
      const mens = parseFloat(l.valor_mensalidade) || 0;
      const comissao = (imp * 0.30) + (mens * 0.50);
      return `
        <tr>
          <td><strong>${l.empresa}</strong></td>
          <td>${new Date(l.updated_at || l.created_at).toLocaleDateString("pt-BR")}</td>
          <td>${formatCurrency(imp)}</td>
          <td>${formatCurrency(mens)}</td>
          <td><strong class="text-success">${formatCurrency(comissao)}</strong></td>
        </tr>
      `;
    }).join("");
  },

  abrirModalLead(lead = null) {
    document.getElementById("form-lead").reset();
    document.getElementById("lead-id").value = lead ? lead.id : "";
    document.getElementById("modal-lead-title").textContent = lead ? "Editar Lead" : "Novo Lead";

    if (lead) {
      document.getElementById("lead-empresa").value = lead.empresa || "";
      document.getElementById("lead-cnpj").value = lead.cnpj || "";
      document.getElementById("lead-cidade").value = lead.cidade || "";
      document.getElementById("lead-telefone").value = lead.telefone || "";
      document.getElementById("lead-etapa").value = lead.etapa || "Prospecção";
      document.getElementById("lead-contador").value = lead.contador || "";
      document.getElementById("lead-implantacao").value = lead.valor_implantacao || 0;
      document.getElementById("lead-mensalidade").value = lead.valor_mensalidade || 0;
      document.getElementById("lead-obs").value = lead.observacoes || "";
    }
    document.getElementById("modal-lead").classList.remove("hidden");
  },

  editarLead(id) {
    const lead = AppState.leads.find(l => String(l.id) === String(id));
    if (lead) this.abrirModalLead(lead);
  },

  fecharModalLead() {
    document.getElementById("modal-lead").classList.add("hidden");
  },

  async salvarLead(e) {
    e.preventDefault();
    const id = document.getElementById("lead-id").value;
    const payload = {
      empresa: document.getElementById("lead-empresa").value.trim(),
      cnpj: document.getElementById("lead-cnpj").value.trim(),
      cidade: document.getElementById("lead-cidade").value.trim(),
      telefone: document.getElementById("lead-telefone").value.trim(),
      etapa: document.getElementById("lead-etapa").value,
      contador: document.getElementById("lead-contador").value.trim(),
      valor_implantacao: parseFloat(document.getElementById("lead-implantacao").value) || 0,
      valor_mensalidade: parseFloat(document.getElementById("lead-mensalidade").value) || 0,
      observacoes: document.getElementById("lead-obs").value.trim()
    };

    if (id) {
      await supabaseClient.from("leads").update(payload).eq("id", id);
    } else {
      await supabaseClient.from("leads").insert([payload]);
    }
    this.fecharModalLead();
    await this.carregar();
  },

  abrirModalAgenda() {
    alert("Use a edição do Lead para registrar datas de retorno e follow-up.");
  }
};
