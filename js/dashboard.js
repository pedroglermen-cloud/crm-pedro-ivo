const DashboardModule = {
  chartFunil: null,
  chartCidades: null,

  atualizar() {
    const leads = LeadsModule.getLeadsFiltrados();
    const prospeccoes = AppState.prospeccoes.filter(p => p.status !== "Convertido");
    const fechados = leads.filter(l => l.etapa === "Fechado");

    // Exemplo de regra de comissão: 30% sobre implantação + 50% da 1ª mensalidade
    const totalComissao = fechados.reduce((acc, l) => {
      const imp = parseFloat(l.valor_implantacao) || 0;
      const mens = parseFloat(l.valor_mensalidade) || 0;
      return acc + (imp * 0.30) + (mens * 0.50);
    }, 0);

    document.getElementById("kpi-leads").textContent = leads.length;
    document.getElementById("kpi-prospeccoes").textContent = prospeccoes.length;
    document.getElementById("kpi-fechados").textContent = fechados.length;
    document.getElementById("kpi-comissao").textContent = formatCurrency(totalComissao);

    this.renderGraficos(leads);
  },

  renderGraficos(leads) {
    const ctxFunil = document.getElementById("chart-funil");
    const ctxCidades = document.getElementById("chart-cidades");
    if (!ctxFunil || !ctxCidades || typeof Chart === "undefined") return;

    const contagemEtapas = AppState.etapasFunil.map(
      etapa => leads.filter(l => l.etapa === etapa).length
    );

    if (this.chartFunil) this.chartFunil.destroy();
    this.chartFunil = new Chart(ctxFunil, {
      type: "bar",
      data: {
        labels: AppState.etapasFunil,
        datasets: [{
          label: "Leads",
          data: contagemEtapas,
          backgroundColor: "#3b82f6",
          borderRadius: 6
        }]
      },
      options: { responsive: true, plugins: { legend: { display: false } } }
    });

    const cidades = ["Mineiros", "Jataí", "Santa Rita do Araguaia", "Chapadão do Céu"];
    const contagemCidades = cidades.map(
      c => AppState.leads.filter(l => (l.cidade || "").toLowerCase().includes(c.toLowerCase())).length
    );

    if (this.chartCidades) this.chartCidades.destroy();
    this.chartCidades = new Chart(ctxCidades, {
      type: "doughnut",
      data: {
        labels: cidades,
        datasets: [{
          data: contagemCidades,
          backgroundColor: ["#3b82f6", "#10b981", "#f59e0b", "#8b5cf6"]
        }]
      },
      options: { responsive: true }
    });
  }
};
