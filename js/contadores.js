const ContadoresModule = {
  async carregar() {
    if (!supabaseClient) return;
    const { data, error } = await supabaseClient
      .from("contadores")
      .select("*")
      .order("nome", { ascending: true });

    if (!error && data) {
      AppState.contadores = data;
      this.renderTabela();
    }
  },

  renderTabela() {
    const tbody = document.getElementById("tbody-contadores");
    if (!tbody) return;

    tbody.innerHTML = AppState.contadores.map(c => {
      const indicados = AppState.leads.filter(
        l => (l.contador || "").toLowerCase() === (c.nome || "").toLowerCase()
      ).length;

      return `
        <tr>
          <td><strong>${c.nome}</strong></td>
          <td>${c.cidade || "-"}</td>
          <td>${c.telefone || "-"}</td>
          <td><span class="badge badge-info">${indicados} leads</span></td>
          <td>${c.ultima_visita ? new Date(c.ultima_visita).toLocaleDateString("pt-BR") : "Pendente"}</td>
          <td>
            <button class="btn btn-secondary btn-sm" onclick="ContadoresModule.registrarVisita('${c.id}')">✔ Visita Hoje</button>
          </td>
        </tr>
      `;
    }).join("");
  },

  abrirModal() {
    document.getElementById("form-contador").reset();
    document.getElementById("modal-contador").classList.remove("hidden");
  },

  fecharModal() {
    document.getElementById("modal-contador").classList.add("hidden");
  },

  async salvar(e) {
    e.preventDefault();
    const payload = {
      nome: document.getElementById("cont-nome").value.trim(),
      cidade: document.getElementById("cont-cidade").value.trim(),
      telefone: document.getElementById("cont-telefone").value.trim(),
      observacoes: document.getElementById("cont-obs").value.trim()
    };

    const { error } = await supabaseClient.from("contadores").insert([payload]);
    if (!error) {
      this.fecharModal();
      await this.carregar();
    }
  },

  async registrarVisita(id) {
    const hoje = new Date().toISOString().split("T")[0];
    await supabaseClient.from("contadores").update({ ultima_visita: hoje }).eq("id", id);
    await this.carregar();
  }
};
