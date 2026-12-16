const AuthModule = {
  async init() {
    const form = document.getElementById("login-form");
    if (form) {
      form.addEventListener("submit", (e) => this.login(e));
    }

    const btnLogout = document.getElementById("btn-logout");
    if (btnLogout) {
      btnLogout.addEventListener("click", () => this.logout());
    }

    if (!supabaseClient) return;
    const { data } = await supabaseClient.auth.getSession();
    if (data && data.session) {
      AppState.user = data.session.user;
      this.mostrarApp();
    }
  },

  async login(e) {
    e.preventDefault();
    const email = document.getElementById("login-email").value.trim();
    const password = document.getElementById("login-password").value;
    const errEl = document.getElementById("login-error");
    errEl.textContent = "";

    try {
      const { data, error } = await supabaseClient.auth.signInWithPassword({ email, password });
      if (error) throw error;
      AppState.user = data.user;
      this.mostrarApp();
    } catch (err) {
      errEl.textContent = "Erro ao autenticar: " + (err.message || "Verifique suas credenciais.");
    }
  },

  async logout() {
    if (supabaseClient) await supabaseClient.auth.signOut();
    AppState.user = null;
    document.getElementById("app-shell").classList.add("hidden");
    document.getElementById("auth-screen").classList.remove("hidden");
  },

  mostrarApp() {
    document.getElementById("auth-screen").classList.add("hidden");
    document.getElementById("app-shell").classList.remove("hidden");
    AppController.carregarTodosDados();
  }
};
