const DEFAULT_SUPABASE_URL = "https://sjpydjgymwnodbvglihu.supabase.co";
const DEFAULT_SUPABASE_ANON_KEY = "sb_publishable_nGREn5gqN9w8J8jbq1polA_zFgCACwl";
const NEW_LOGO_IMAGE_SRC = "./logo-crm-pedro-ivo.png";

let sbClient = null;
let currentUser = null;
let allLeads = [];
let allProspeccoes = [];
let allContadores = [];
let allMetas = {};
let charts = {};
let currentCalDate = new Date();
let agendaViewMode = 'month';
let currentLeadTab = 1;
let sbValidatedFlag = false;
let kanbanExpandedCols = {};
let printModeOverride = null;

const STATUS_LIST = ['Novo', 'Negociando', 'Proposta', 'Fechado', 'Cancelado', 'Pós-Venda'];
const STATUS_STYLE_MAP_DARK = {
  'Novo': { bg: 'rgba(0, 180, 240, 0.24)', fg: '#E0F2FE', border: '#38BDF8' },
  'Negociando': { bg: 'rgba(245, 158, 11, 0.24)', fg: '#FEF3C7', border: '#FBBF24' },
  'Proposta': { bg: 'rgba(139, 92, 246, 0.26)', fg: '#EDE9FE', border: '#A78BFA' },
  'Fechado': { bg: 'rgba(16, 185, 129, 0.26)', fg: '#D1FAE5', border: '#34D399' },
  'Cancelado': { bg: 'rgba(239, 68, 68, 0.26)', fg: '#FEE2E2', border: '#F87171' },
  'Pós-Venda': { bg: 'rgba(20, 184, 166, 0.26)', fg: '#CCFBF1', border: '#2DD4BF' }
};
const STATUS_STYLE_MAP_LIGHT = {
  'Novo': { bg: '#E0F2FE', fg: '#075985', border: '#0284C7' },
  'Negociando': { bg: '#FEF3C7', fg: '#92400E', border: '#D97706' },
  'Proposta': { bg: '#EDE9FE', fg: '#5B21B6', border: '#7C3AED' },
  'Fechado': { bg: '#D1FAE5', fg: '#065F46', border: '#059669' },
  'Cancelado': { bg: '#FEE2E2', fg: '#991B1B', border: '#DC2626' },
  'Pós-Venda': { bg: '#CCFBF1', fg: '#115E59', border: '#0D9488' }
};

function initBrandLogos() {
  const src = localStorage.getItem('bema_new_logo_src') || NEW_LOGO_IMAGE_SRC;
  if (!src) return;
  const probe = new Image();
  probe.onload = () => {
    document.querySelectorAll('.bema-logo-instance').forEach(box => {
      const img = box.querySelector('.bema-logo-img');
      if (img) {
        img.src = src;
        box.classList.add('has-image');
      }
    });
  };
  probe.onerror = () => {
    document.querySelectorAll('.bema-logo-instance').forEach(box => box.classList.remove('has-image'));
  };
  probe.src = src;
}

function applySidebarState(collapsed) {
  const sb = document.getElementById('mainSidebar');
  const btn = document.getElementById('sidebarToggleBtn');
  if (!sb || !btn) return;
  sb.classList.toggle('collapsed', collapsed);
  btn.textContent = collapsed ? '▶' : '◀';
  localStorage.setItem('bema_sidebar_collapsed', collapsed ? 'true' : 'false');
}

function toggleSidebar() {
  const sb = document.getElementById('mainSidebar');
  applySidebarState(!sb.classList.contains('collapsed'));
}

function notify(message, type = 'info', duration = 4000) {
  const container = document.getElementById('toastContainer');
  if (!container) return;
  const icons = { success: '✅', error: '❌', warning: '⚠️', info: 'ℹ️' };
  const toast = document.createElement('div');
  toast.className = `toast ${type}`;
  toast.innerHTML = `<span>${icons[type] || 'ℹ️'}</span><div>${message}</div>`;
  container.appendChild(toast);
  setTimeout(() => {
    toast.style.opacity = '0';
    toast.style.transform = 'translateY(10px)';
    toast.style.transition = 'all 0.2s';
    setTimeout(() => toast.remove(), 220);
  }, duration);
}

function applyTheme(theme) {
  const isLight = theme === 'light';
  document.body.classList.toggle('light-theme', isLight);
  const btn = document.getElementById('themeToggleBtn');
  if (btn) {
    btn.innerHTML = isLight ? '🌙' : '☀️';
    btn.title = isLight ? 'Alternar para Tema Escuro' : 'Alternar para Tema Claro';
    btn.setAttribute('aria-label', btn.title);
  }
  localStorage.setItem('bema_crm_theme', isLight ? 'light' : 'dark');
  if (allLeads.length) {
    renderDashboard();
    renderKanban();
    renderAgenda();
    renderCommissions();
    renderMetas();
    renderReports();
  }
}

function toggleTheme() {
  const isLight = document.body.classList.contains('light-theme');
  applyTheme(isLight ? 'dark' : 'light');
}

function getEasterDate(year) {
  const a = year % 19, b = Math.floor(year / 100), c = year % 100;
  const d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4), k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return new Date(year, month - 1, day);
}

function addDaysISO(dateObj, days) {
  const d = new Date(dateObj.getTime());
  d.setDate(d.getDate() + days);
  return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
}

function getHolidaysForYear(year) {
  const map = {};
  const addHol = (iso, name, type = 'nat') => {
    if (!map[iso]) map[iso] = [];
    map[iso].push({ name, type });
  };
  addHol(`${year}-01-01`, 'Confraternização Universal', 'nat');
  addHol(`${year}-04-21`, 'Tiradentes', 'nat');
  addHol(`${year}-05-01`, 'Dia do Trabalho', 'nat');
  addHol(`${year}-09-07`, 'Independência do Brasil', 'nat');
  addHol(`${year}-10-12`, 'Nossa Sra. Aparecida', 'nat');
  addHol(`${year}-11-02`, 'Finados', 'nat');
  addHol(`${year}-11-15`, 'Proclamação da República', 'nat');
  addHol(`${year}-11-20`, 'Consciência Negra', 'nat');
  addHol(`${year}-12-25`, 'Natal', 'nat');

  const easter = getEasterDate(year);
  addHol(addDaysISO(easter, -48), 'Segunda de Carnaval', 'nat');
  addHol(addDaysISO(easter, -47), 'Carnaval', 'nat');
  addHol(addDaysISO(easter, -2), 'Sexta-Feira Santa', 'nat');
  addHol(addDaysISO(easter, 0), 'Páscoa', 'nat');
  addHol(addDaysISO(easter, 60), 'Corpus Christi', 'nat');

  addHol(`${year}-05-31`, 'Aniversário de Jataí/GO', 'mun');
  addHol(`${year}-10-31`, 'Aniversário de Mineiros/GO', 'mun');
  return map;
}



function toggleTopNewDropdown(event) {
  if (event) event.stopPropagation();
  const menu = document.getElementById('topNewDropdownMenu');
  if (!menu) return;
  const isOpen = menu.classList.toggle('open');
  const btn = document.getElementById('topNewDropdownBtn');
  if (btn) btn.setAttribute('aria-expanded', isOpen ? 'true' : 'false');
}

function closeTopNewDropdown() {
  const menu = document.getElementById('topNewDropdownMenu');
  if (menu) menu.classList.remove('open');
  const btn = document.getElementById('topNewDropdownBtn');
  if (btn) btn.setAttribute('aria-expanded', 'false');
}

document.addEventListener('click', (e) => {
  const wrap = document.querySelector('.top-new-dropdown');
  if (wrap && !wrap.contains(e.target)) {
    closeTopNewDropdown();
  }
});
