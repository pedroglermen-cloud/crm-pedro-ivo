# CRM Pedro Ivo — BemaSoft Automação Comercial

Sistema de Gestão Comercial Inteligente (CRM Web + PWA de Prospecção em Campo), integrado com **Supabase** e hospedado na **Vercel**.

## Estrutura Modular do Projeto

```text
├── index.html                 # Estrutura HTML principal do CRM
├── app.html                   # Terminal Mobile PWA (Prospecção em Campo Offline)
├── manifest.json              # Manifesto PWA
├── sw.js                      # Service Worker (Cache Offline)
├── vercel.json                # Configuração de rotas limpas na Vercel
├── css/
│   └── styles.css             # Estilos, temas (Dark/Light) e layout de impressão A4
└── js/
    ├── 01-config-state.js     # Configurações globais, estado, temas, sidebar e feriados
    ├── 02-auth-supabase.js    # Autenticação, login, recuperação de senha e admin Supabase
    ├── 03-core-data.js        # Carregamento de dados, métricas globais e busca inteligente
    ├── 04-contadores.js       # Módulo de Contadores Parceiros, visitas e indicações
    ├── 05-prospeccoes.js      # Módulo de Visitas de Prospecção e conversão em Lead
    ├── 06-dashboard.js        # Central de Comando (Resultado, Previsão, Ação e Radar)
    ├── 07-leads.js            # Gestão de Leads, Ficha 360° e modal de 4 etapas
    ├── 08-kanban.js           # Funil Kanban com drag-and-drop
    ├── 09-agenda.js           # Agenda Comercial (Mensal, Semanal e Diária)
    ├── 10-comissoes.js        # Controle financeiro de comissões e parcelas
    ├── 11-metas.js            # Metas comerciais e projeção algorítmica
    ├── 12-relatorios.js       # Centro de Inteligência e relatórios comparativos
    ├── 13-charts-backup.js    # Gráficos (Chart.js), diagnóstico e backup CSV/JSON
    ├── 14-print-pedido.js     # Impressão A4/PDF e Ficha de Pedido oficial BemaSoft
    └── 15-mapa-roteiro.js     # Mapa comercial, pins por status e roteirização diária
```
