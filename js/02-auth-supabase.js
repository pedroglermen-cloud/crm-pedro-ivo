/* ==========================================================================
   LOGIN & CONEXÃO SUPABASE
   ========================================================================== */
function getSupabaseCreds() {
  return {
    url: localStorage.getItem('bema_sb_url') || DEFAULT_SUPABASE_URL,
    key: localStorage.getItem('bema_sb_key') || DEFAULT_SUPABASE_ANON_KEY
  };
}

function initSupabase() {
  const { url, key } = getSupabaseCreds();
  const urlInp = document.getElementById('sbUrlInput');
  const keyInp = document.getElementById('sbKeyInput');
  if (urlInp) urlInp.value = url;
  if (keyInp) keyInp.value = key;
  const badge = document.getElementById('loginConnBadge');
  if (url && key && window.supabase) {
    if (!localStorage.getItem('bema_sb_url') && DEFAULT_SUPABASE_URL) localStorage.setItem('bema_sb_url', DEFAULT_SUPABASE_URL.trim());
    if (!localStorage.getItem('bema_sb_key') && DEFAULT_SUPABASE_ANON_KEY) localStorage.setItem('bema_sb_key', DEFAULT_SUPABASE_ANON_KEY.trim());
    sbClient = window.supabase.createClient(url.trim(), key.trim(), {
      auth: {
        persistSession: true,
        storage: localStorage.getItem('bema_remember') === 'false' ? sessionStorage : localStorage
      }
    });
    if (badge) { badge.style.color = '#34D399'; badge.textContent = '● Nuvem Supabase Conectada'; }
    return true;
  }
  if (badge) { badge.style.color = '#FBBF24'; badge.textContent = '● Nuvem não configurada'; }
  return false;
}

function togglePasswordVisibility(inputId, btn) {
  const inp = document.getElementById(inputId);
  const isPwd = inp.type === 'password';
  inp.type = isPwd ? 'text' : 'password';
  btn.textContent = isPwd ? 'Ocultar' : 'Mostrar';
}

function showAuthMsg(msg, isError = true) {
  const errBox = document.getElementById('authErrorBox');
  const okBox = document.getElementById('authOkBox');
  errBox.style.display = 'none';
  okBox.style.display = 'none';
  if (!msg) return;
  if (isError) {
    errBox.textContent = msg;
    errBox.style.display = 'block';
  } else {
    okBox.textContent = msg;
    okBox.style.display = 'block';
  }
}

function translateAuthError(raw) {
  const m = (raw || '').toLowerCase();
  if (m.includes('invalid login credentials')) return 'E-mail ou senha incorretos. Verifique seus dados e tente novamente.';
  if (m.includes('email not confirmed')) return 'Seu e-mail ainda não foi confirmado no Supabase.';
  if (m.includes('failed to fetch') || m.includes('network')) return 'Sem conexão com o servidor Supabase. Verifique sua internet ou a URL configurada.';
  return raw;
}

async function verifyServerAdminRole() {
  if (!sbClient) return { allowed: false, reason: 'Cliente Supabase não inicializado.' };
  const { data: { user }, error } = await sbClient.auth.getUser();
  if (error || !user) return { allowed: false, reason: 'Sessão administrativa não autenticada no servidor.' };
  const appRole = user.app_metadata && user.app_metadata.role;
  if (appRole === 'admin') return { allowed: true, user };
  try {
    const { data: rpcAdmin, error: rpcErr } = await sbClient.rpc('is_admin');
    if (!rpcErr && rpcAdmin === true) return { allowed: true, user };
  } catch (_) {}
  return { allowed: false, reason: 'Acesso negado pelo servidor: conta sem permissão administrativa.' };
}

async function openAdminSupabaseModal() {
  document.getElementById('sbUrlInput').disabled = true;
  document.getElementById('sbKeyInput').disabled = true;
  document.getElementById('btnTestSb').disabled = true;
  document.getElementById('btnSaveSb').disabled = true;
  sbValidatedFlag = false;

  const notice = document.getElementById('sbAdminAuthNotice');
  const diag = document.getElementById('sbDiagResult');
  notice.innerHTML = '⏳ Verificando credenciais e permissão administrativa...';
  diag.innerHTML = 'Status: Validando autorização...';
  document.getElementById('sbAdminModal').classList.add('open');

  const authCheck = await verifyServerAdminRole();
  if (!authCheck.allowed) {
    notice.innerHTML = `<span style="color:#FCA5A5;font-weight:700;">🔒 ${authCheck.reason}</span>`;
    diag.innerHTML = 'Edição bloqueada pela política de segurança.';
    return;
  }

  notice.innerHTML = `<span style="color:#34D399;font-weight:700;">✅ Administrador autenticado (${authCheck.user.email}).</span>`;
  diag.innerHTML = 'Status: Pronto para testar e validar a conexão.';
  document.getElementById('sbUrlInput').disabled = false;
  document.getElementById('sbKeyInput').disabled = false;
  document.getElementById('btnTestSb').disabled = false;
}

function closeAdminSupabaseModal() { document.getElementById('sbAdminModal').classList.remove('open'); }

async function testSupabaseConnection() {
  const url = document.getElementById('sbUrlInput').value.trim();
  const key = document.getElementById('sbKeyInput').value.trim();
  const diag = document.getElementById('sbDiagResult');
  sbValidatedFlag = false;
  document.getElementById('btnSaveSb').disabled = true;

  if (!url.startsWith('https://') || !url.includes('.supabase.co')) {
    diag.innerHTML = '<span style="color:#FCA5A5;">❌ URL inválida. Deve seguir o padrão https://seuprojeto.supabase.co</span>';
    return;
  }
  if (key.length < 20) {
    diag.innerHTML = '<span style="color:#FCA5A5;">❌ Chave pública muito curta ou inválida.</span>';
    return;
  }

  diag.innerHTML = '⏳ Testando conexão e verificando tabelas...';
  try {
    const tempClient = window.supabase.createClient(url, key);
    const { error: eLeads } = await tempClient.from('leads').select('id', { count: 'exact', head: true });
    const { error: eProsp } = await tempClient.from('prospeccoes').select('id', { count: 'exact', head: true });
    const { error: eCnt } = await tempClient.from('contadores').select('id', { count: 'exact', head: true });
    const { error: eHist } = await tempClient.from('historico').select('id', { count: 'exact', head: true });
    const { error: eMetas } = await tempClient.from('metas_comerciais').select('id', { count: 'exact', head: true });

    if (eLeads && eLeads.message && eLeads.message.includes('Failed to fetch')) {
      diag.innerHTML = '<span style="color:#FCA5A5;">❌ Falha de rede ao alcançar o projeto Supabase.</span>';
      return;
    }

    const statusTabela = (err, nome) => {
      if (!err) return `✅ Tabela <strong>${nome}</strong>: OK`;
      if (err.code === '42P01') return `⚠️ Tabela <strong>${nome}</strong>: Não encontrada (rode o SQL de migração)`;
      return `✅ Tabela <strong>${nome}</strong>: Detectada (RLS ativo)`;
    };

    diag.innerHTML = `
      <div style="color:#34D399;font-weight:700;margin-bottom:4px;">✅ Conexão com Supabase estabelecida!</div>
      <div>${statusTabela(eLeads, 'leads')}</div>
      <div>${statusTabela(eProsp, 'prospeccoes')}</div>
      <div>${statusTabela(eCnt, 'contadores')}</div>
      <div>${statusTabela(eHist, 'historico')}</div>
      <div>${statusTabela(eMetas, 'metas_comerciais')}</div>
    `;
    sbValidatedFlag = true;
    document.getElementById('btnSaveSb').disabled = false;
  } catch (err) {
    diag.innerHTML = `<span style="color:#FCA5A5;">❌ Erro inesperado: ${err.message}</span>`;
  }
}

function saveSupabaseValidated() {
  if (!sbValidatedFlag) return notify('Teste a conexão antes de salvar.', 'warning');
  localStorage.setItem('bema_sb_url', document.getElementById('sbUrlInput').value.trim());
  localStorage.setItem('bema_sb_key', document.getElementById('sbKeyInput').value.trim());
  initSupabase();
  closeAdminSupabaseModal();
  notify('Conexão Supabase validada e salva com sucesso!', 'success');
}

async function handleForgotPassword() {
  if (!sbClient && !initSupabase()) {
    showAuthMsg('Configure a conexão com o Supabase primeiro.');
    return;
  }
  const email = document.getElementById('authEmail').value.trim().toLowerCase();
  if (!email) {
    showAuthMsg('Digite seu e-mail corporativo no campo acima antes de clicar em Recuperar Senha.');
    return;
  }
  const { error } = await sbClient.auth.resetPasswordForEmail(email, { redirectTo: window.location.origin });
  if (error) showAuthMsg('Não foi possível enviar o e-mail de recuperação: ' + error.message);
  else showAuthMsg(`Link de redefinição de senha enviado para ${email}. Verifique sua caixa de entrada.`, false);
}

async function checkSession() {
  initBrandLogos();
  applyTheme(localStorage.getItem('bema_crm_theme') || 'dark');
  applySidebarState(localStorage.getItem('bema_sidebar_collapsed') === 'true');
  const todayMonth = todayStr().slice(0, 7);
  document.getElementById('dashMonthFilter').value = todayMonth;
  document.getElementById('metaMonthSelect').value = todayMonth;

  if (!initSupabase()) {
    document.getElementById('authScreen').style.display = 'flex';
    showAuthMsg('Serviço de autenticação indisponível no momento. Contate o administrador.');
    return;
  }
  const { data: { session } } = await sbClient.auth.getSession();
  if (session && session.user) {
    currentUser = session.user;
    document.getElementById('authScreen').style.display = 'none';
    document.getElementById('userEmailLabel').textContent = currentUser.email;
    await loadData();
  } else {
    document.getElementById('authScreen').style.display = 'flex';
  }
}

async function handleLogin(e) {
  e.preventDefault();
  showAuthMsg('');
  const remember = document.getElementById('rememberMe').checked;
  localStorage.setItem('bema_remember', remember ? 'true' : 'false');

  if (!sbClient && !initSupabase()) {
    showAuthMsg('Serviço de nuvem indisponível.');
    return;
  }

  const btn = document.getElementById('btnLoginSubmit');
  btn.disabled = true;
  btn.textContent = 'Conectando...';

  const email = document.getElementById('authEmail').value.trim();
  const password = document.getElementById('authPassword').value;
  const { data, error } = await sbClient.auth.signInWithPassword({ email, password });

  btn.disabled = false;
  btn.textContent = '🚀 ENTRAR NO SISTEMA';

  if (error) {
    showAuthMsg(translateAuthError(error.message));
    return;
  }
  currentUser = data.user;
  document.getElementById('authScreen').style.display = 'none';
  document.getElementById('userEmailLabel').textContent = currentUser.email;
  notify('Sessão iniciada com sucesso!', 'success', 2500);
  await loadData();
}

async function handleLogout() {
  if (sbClient) await sbClient.auth.signOut();
  currentUser = null;
  document.getElementById('authScreen').style.display = 'flex';
}

