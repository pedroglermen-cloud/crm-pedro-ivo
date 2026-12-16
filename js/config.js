// Configuração central do Supabase e constantes regionais
const SUPABASE_URL = "https://sjpydjgymwnodbvglihu.supabase.co";
const SUPABASE_ANON_KEY = "sb_publishable_nGREn5gqN9w8J8jbq1polA_zFgCACwl";

// Inicializa cliente Supabase (mantém compatibilidade se já configurado no navegador)
const supabaseClient = window.supabase
  ? window.supabase.createClient(
      localStorage.getItem("bemasoft_sb_url") || SUPABASE_URL,
      localStorage.getItem("bemasoft_sb_key") || SUPABASE_ANON_KEY
    )
  : null;

const AppState = {
  user: null,
  leads: [],
  prospeccoes: [],
  contadores: [],
  cidadeFiltro: "TODAS",
  etapasFunil: [
    "Prospecção",
    "Qualificação",
    "Proposta Enviada",
    "Negociação",
    "Fechado",
    "Perdido"
  ]
};

function formatCurrency(val) {
  const num = parseFloat(val) || 0;
  return num.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}
