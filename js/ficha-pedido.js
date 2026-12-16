const FichaPedidoModule = {
  init() {
    // Define data de hoje por padrão
    const dataInput = document.getElementById("fp-data");
    if (dataInput && !dataInput.value) {
      dataInput.value = new Date().toISOString().split("T")[0];
    }

    // Força CAIXA ALTA automaticamente em todos os campos da Ficha de Pedido
    const container = document.getElementById("ficha-pedido-print-area");
    if (container) {
      container.addEventListener("input", (e) => {
        if (e.target.tagName === "INPUT" || e.target.tagName === "TEXTAREA") {
          if (e.target.type !== "date") {
            const start = e.target.selectionStart;
            const end = e.target.selectionEnd;
            e.target.value = e.target.value.toUpperCase();
            if (start !== null) e.target.setSelectionRange(start, end);
          }
        }
      });
    }
  },

  async consultarCNPJ() {
    const raw = document.getElementById("fp-busca-cnpj").value.replace(/\D/g, "");
    const statusEl = document.getElementById("fp-cnpj-status");

    if (raw.length !== 14) {
      statusEl.textContent = "Informe um CNPJ válido com 14 dígitos.";
      return;
    }

    statusEl.textContent = "Consultando Receita Federal (BrasilAPI)...";

    try {
      const resp = await fetch(`https://brasilapi.com.br/api/cnpj/v1/${raw}`);
      if (!resp.ok) throw new Error("CNPJ não encontrado na base.");
      const d = await resp.json();

      document.getElementById("fp-cnpj").value = raw.replace(
        /^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/,
        "$1.$2.$3/$4-$5"
      );
      document.getElementById("fp-razao").value = (d.razao_social || "").toUpperCase();
      document.getElementById("fp-fantasia").value = (d.nome_fantasia || d.razao_social || "").toUpperCase();
      document.getElementById("fp-endereco").value = `${d.descricao_tipo_de_logradouro || ""} ${d.logradouro || ""}, ${d.numero || "S/N"} ${d.complemento || ""}`.trim().toUpperCase();
      document.getElementById("fp-bairro").value = (d.bairro || "").toUpperCase();
      document.getElementById("fp-cidade").value = `${d.municipio || ""} / ${d.uf || ""}`.toUpperCase();
      document.getElementById("fp-cep").value = (d.cep || "").toUpperCase();
      document.getElementById("fp-telefone").value = (d.ddd_telefone_1 || "").toUpperCase();
      document.getElementById("fp-email").value = (d.email || "").toUpperCase();

      if (d.opcao_pelo_mei) {
        document.getElementById("fp-regime").value = "MEI";
      } else if (d.opcao_pelo_simples) {
        document.getElementById("fp-regime").value = "SIMPLES NACIONAL";
      }

      if (d.qsa && d.qsa.length > 0) {
        document.getElementById("fp-responsavel").value = (d.qsa[0].nome_socio || "").toUpperCase();
      }

      statusEl.textContent = "✔ Dados preenchidos automaticamente!";
    } catch (err) {
      statusEl.textContent = "Erro: " + err.message;
    }
  },

  preencherDeLead(leadId) {
    const lead = AppState.leads.find(l => String(l.id) === String(leadId));
    if (!lead) return;

    AppController.navegarPara("ficha-pedido");
    document.getElementById("fp-fantasia").value = (lead.empresa || "").toUpperCase();
    document.getElementById("fp-razao").value = (lead.empresa || "").toUpperCase();
    document.getElementById("fp-cnpj").value = (lead.cnpj || "").toUpperCase();
    document.getElementById("fp-busca-cnpj").value = lead.cnpj || "";
    document.getElementById("fp-cidade").value = `${lead.cidade || ""} / GO`.toUpperCase();
    document.getElementById("fp-telefone").value = (lead.telefone || "").toUpperCase();
    document.getElementById("fp-contador").value = (lead.contador || "").toUpperCase();
    document.getElementById("fp-valor-implantacao").value = lead.valor_implantacao || "";
    document.getElementById("fp-mensalidade").value = lead.valor_mensalidade || "";
    document.getElementById("fp-obs").value = (lead.observacoes || "").toUpperCase();
  },

  limparFormulario() {
    const container = document.getElementById("ficha-pedido-print-area");
    container.querySelectorAll("input, textarea").forEach(el => {
      if (el.id !== "fp-consultor" && el.id !== "fp-data") el.value = "";
    });
    document.getElementById("fp-cnpj-status").textContent = "";
  },

  imprimirFicha() {
    document.body.classList.add("printing-ficha");
    window.print();
    setTimeout(() => document.body.classList.remove("printing-ficha"), 500);
  }
};
