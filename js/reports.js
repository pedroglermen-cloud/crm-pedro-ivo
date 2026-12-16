const ReportsModule = {
  exportarLeadsExcel() {
    if (typeof XLSX === "undefined") {
      alert("Biblioteca Excel ainda carregando.");
      return;
    }

    const dados = LeadsModule.getLeadsFiltrados().map(l => ({
      Empresa: l.empresa,
      CNPJ: l.cnpj,
      Cidade: l.cidade,
      Telefone: l.telefone,
      Etapa: l.etapa,
      Contador: l.contador,
      Implantacao_RS: parseFloat(l.valor_implantacao) || 0,
      Mensalidade_RS: parseFloat(l.valor_mensalidade) || 0,
      Observacoes: l.observacoes
    }));

    const ws = XLSX.utils.json_to_sheet(dados);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Leads_BemaSoft");
    XLSX.writeFile(wb, `BemaSoft_CRM_${new Date().toISOString().split("T")[0]}.xlsx`);
  }
};
