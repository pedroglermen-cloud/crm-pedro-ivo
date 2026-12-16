const ProspeccoesModule = {
  async carregar() {
    if (!supabaseClient) return;
    const { data, error } = await supabaseClient
      .from("prospeccoes")
      .select("*")
      .order("created_at", { ascending: false });

    if (!error && data) {
      AppState.prospeccoes = data;
      this.renderTabela();
      DashboardModule.atualizar();
    }
  },

  renderTabela() {
    const tbody = document.getElementById("tbody-prospeccoes");
    if (!tbody) return;

    const lista = AppState.prospeccoes.filter(p => {
      if (AppState.cidadeFiltro === "TODAS") return true;
      return (p.cidade || "").toLowerCase().includes(AppState.cidadeFiltro.toLowerCase());
    });

    tbody.innerHTML = lista.map(p => `
      <tr>
        <td>${new Date(p.created_at).toLocaleDateString("pt-BR")}</td>
        <td><strong>${p.empresa || p.nome_fantasia || "-"}</strong></td>
        <td>${p.cidade || "-"}</td>
        <td>${p.telefone || "-"}</td>
        <td>${p.sistema_atual || "Não informado"}</td>
        <td><span class="badge ${p.status === "Convertido" ? "badge-success" : "badge-warning"}">${p.status || "Pendente"}</span></td>
        <td>
          ${p.status !== "Convertido"
            ? `<button class="btn btn-primary btn-sm" onclick="ProspeccoesModule.converterEmLead('${p.id}')">Converter em Lead</button>`
            : `<span class="muted">Já convertido</span>`
          }
        </td>
      </tr>
    `).join("");
  },

  async converterEmLead(id) {
    const item = AppState.prospeccoes.find(p => String(p.id) === String(id));
    if (!item) return;

    const novoLead = {
      empresa: item.empresa || item.nome_fantasia || "Sem Nome",
      cnpj: item.cnpj || "",
      cidade: item.cidade || "Mineiros",
      telefone: item.telefone || "",
      etapa: "Prospecção",
      observacoes: `Convertido do App Campo. Sistema anterior: ${item.sistema_atual || "-"}. ${item.observacoes || ""}`
    };

    const { error } = await supabaseClient.from("leads").insert([novoLead]);
    if (!error) {
      await supabaseClient.from("prospeccoes").update({ status: "Convertido" }).eq("id", id);
      await this.carregar();
      await LeadsModule.carregar();
      alert("Prospecção convertida em Lead com sucesso!");
    }
  }
};
