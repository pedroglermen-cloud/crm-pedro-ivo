const AppController = {
  init() {
    // Navegação Sidebar
    document.querySelectorAll(".nav-item[data-view]").forEach(btn => {
      btn.addEventListener("click", () => this.navegarPara(btn.dataset.view));
    });

    // Recolher Sidebar
    document.getElementById("btn-toggle-sidebar")?.addEventListener("click", () => {
      document.getElementById("sidebar").classList.toggle("collapsed");
    });

    // Alternar Tema Dark/Light
    document.getElementById("btn-theme-toggle")?.addEventListener("click", () => {
      const html = document.documentElement;
      const atual = html.getAttribute("data-theme");
      const proximo = atual === "dark" ? "light" : "dark";
      html.setAttribute("data-theme", proximo);
      localStorage.setItem("bemasoft_theme", proximo);
    });

    const temaSalvo = localStorage.getItem("bemasoft_theme");
    if (temaSalvo) document.documentElement.setAttribute("data-theme", temaSalvo);

    // Filtro Global de Cidade
    document.getElementById("filter-cidade")?.addEventListener("change", (e) => {
      AppState.cidadeFiltro = e.target.value;
      LeadsModule.renderTudo();
      ProspeccoesModule.renderTabela();
    });

    // Busca de Leads
    document.getElementById("search-leads")?.addEventListener("input", () => {
      LeadsModule.renderTabela();
    });

    // Submissão de Formulários
    document.getElementById("form-lead")?.addEventListener("submit", (e) => LeadsModule.salvarLead(e));
    document.getElementById("form-contador")?.addEventListener("submit", (e) => ContadoresModule.salvar(e));

    // Inicializa Módulos
    FichaPedidoModule.init();
    AuthModule.init();
  },

  navegarPara(viewId) {
    document.querySelectorAll(".nav-item[data-view]").forEach(b => b.classList.remove("active"));
    document.querySelector(`.nav-item[data-view="${viewId}"]`)?.classList.add("active");

    document.querySelectorAll(".view-section").forEach(sec => sec.classList.add("hidden"));
    document.getElementById(`view-${viewId}`)?.classList.remove("hidden");

    const titulos = {
      dashboard: "Dashboard Comercial",
      prospeccoes: "Prospecções de Campo",
      leads: "Carteira de Leads & Clientes",
      kanban: "Funil de Vendas Kanban",
      contadores: "Contadores Parceiros",
      agenda: "Agenda Comercial",
      comissoes: "Comissões & Fechamentos",
      "ficha-pedido": "Ficha de Pedido Oficial"
    };
    document.getElementById("page-title").textContent = titulos[viewId] || "BemaSoft CRM";
  },

  async carregarTodosDados() {
    await Promise.all([
      LeadsModule.carregar(),
      ProspeccoesModule.carregar(),
      ContadoresModule.carregar()
    ]);
  }
};

document.addEventListener("DOMContentLoaded", () => AppController.init());
