// ============================================================================
// 15-mapa-roteiro.js
// Mapa Comercial Inteligente & Roteiro do Dia (CRM Pedro Ivo)
// ============================================================================

let crmMap = null;
let crmMapTileLayer = null;
let crmMapMarkersGroup = null;
let crmRouteLine = null;
let mapaUserLocation = null; // { lat, lng }
let mapaRoteiroAtual = [];
let mapaInitDone = false;

// Coordenadas centrais padrão para praças atendidas (fallback caso não haja pinos)
const CIDADES_CENTRO = {
  'MINEIROS': [-17.5688, -52.5506],
  'JATAI': [-17.8814, -51.7144],
  'JATAÍ': [-17.8814, -51.7144],
  'RIO VERDE': [-17.7923, -50.9192],
  'SANTA RITA DO ARAGUAIA': [-17.3264, -53.2044],
  'PORTELANDIA': [-17.3536, -52.6778],
  'PORTELÂNDIA': [-17.3536, -52.6778],
  'CHAPADAO DO CEU': [-18.3931, -52.5506],
  'CHAPADÃO DO CÉU': [-18.3931, -52.5506],
  'SERRANOPOLIS': [-18.3086, -51.9619],
  'SERRANÓPOLIS': [-18.3086, -51.9619]
};

const MAPA_CATEGORIAS = {
  RETORNO: { label: 'Retorno Pendente', color: '#EF4444', emoji: '🔴' },
  NEGOCIACAO: { label: 'Em Negociação', color: '#F59E0B', emoji: '🟡' },
  CONVERTIDO: { label: 'Convertido', color: '#10B981', emoji: '🟢' },
  CONTADOR: { label: 'Contador Parceiro', color: '#3B82F6', emoji: '🔵' },
  PROSPECCAO: { label: 'Empresa Visitada', color: '#8B5CF6', emoji: '📍' }
};

function normMapaStr(s) {
  return String(s || '').trim().toUpperCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
}

function getHojeISO() {
  const d = new Date();
  return d.toISOString().slice(0, 10);
}

function diffDaysFromToday(dateStr) {
  if (!dateStr) return null;
  const hoje = new Date(getHojeISO() + 'T00:00:00');
  const alvo = new Date(String(dateStr).slice(0, 10) + 'T00:00:00');
  if (isNaN(alvo.getTime())) return null;
  return Math.round((hoje - alvo) / 86400000);
}

function haversineKm(lat1, lng1, lat2, lng2) {
  const R = 6371;
  const dLat = (lat2 - lat1) * Math.PI / 180;
  const dLng = (lng2 - lng1) * Math.PI / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) *
    Math.sin(dLng / 2) * Math.sin(dLng / 2);
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function getAllMapaEntities() {
  const items = [];
  const leadsList = (typeof leads !== 'undefined' && Array.isArray(leads)) ? leads : [];
  const prospList = (typeof prospeccoes !== 'undefined' && Array.isArray(prospeccoes)) ? prospeccoes : [];
  const contList = (typeof contadores !== 'undefined' && Array.isArray(contadores)) ? contadores : [];
  const hoje = getHojeISO();

  // 1. Leads
  leadsList.forEach(l => {
    if (l.arquivado) return;
    const st = String(l.status || '').trim();
    const prox = l.proximo_contato ? String(l.proximo_contato).slice(0, 10) : '';
    let cat = 'NEGOCIACAO';
    let prioridade = 2;
    let motivo = `Lead • ${st || 'Novo'}`;

    if (st === 'Fechado' || st === 'Pós-Venda') {
      cat = 'CONVERTIDO';
      prioridade = 5;
      motivo = `Convertido (${st})`;
    } else if (prox && prox <= hoje && st !== 'Cancelado') {
      cat = 'RETORNO';
      prioridade = 1;
      const atraso = diffDaysFromToday(prox);
      motivo = atraso > 0 ? `Retorno atrasado (${atraso}d)` : 'Retorno agendado para HOJE';
    } else if (st === 'Cancelado') {
      return;
    }

    items.push({
      uid: `lead-${l.id}`,
      id: l.id,
      tabela: 'leads',
      categoria: cat,
      prioridade,
      titulo: l.empresa || l.nome_lead || 'Lead sem nome',
      subtitulo: l.nome_lead || '',
      telefone: l.whatsapp || l.telefone || '',
      cidade: l.cidade || '',
      estado: l.estado || 'GO',
      endereco: l.endereco || '',
      valor: Number(l.valor_fechamento || l.valor_com_perm || l.valor_sem_perm || 0),
      proximo_contato: prox,
      motivo,
      lat: (l.lat !== null && l.lat !== undefined && !isNaN(Number(l.lat))) ? Number(l.lat) : null,
      lng: (l.lng !== null && l.lng !== undefined && !isNaN(Number(l.lng))) ? Number(l.lng) : null,
      raw: l
    });
  });

  // 2. Prospecções (ainda não convertidas em lead, ou todas visitadas)
  prospList.forEach(p => {
    const jaConvertida = Boolean(p.lead_id || p.convertido_lead_id);
    if (jaConvertida) return; // já aparece como Lead no mapa
    items.push({
      uid: `prosp-${p.id}`,
      id: p.id,
      tabela: 'prospeccoes',
      categoria: 'PROSPECCAO',
      prioridade: 3,
      titulo: p.nome_empresa || p.contato || 'Prospecção',
      subtitulo: p.contato || '',
      telefone: p.telefone || '',
      cidade: p.cidade || '',
      estado: 'GO',
      endereco: p.endereco || '',
      valor: 0,
      proximo_contato: p.data_retorno ? String(p.data_retorno).slice(0, 10) : '',
      motivo: p.data_visita ? `Visitada em ${String(p.data_visita).slice(0, 10).split('-').reverse().join('/')}` : 'Prospecção de campo',
      lat: (p.lat !== null && p.lat !== undefined && !isNaN(Number(p.lat))) ? Number(p.lat) : null,
      lng: (p.lng !== null && p.lng !== undefined && !isNaN(Number(p.lng))) ? Number(p.lng) : null,
      raw: p
    });
  });

  // 3. Contadores Parceiros
  contList.forEach(c => {
    items.push({
      uid: `cnt-${c.id}`,
      id: c.id,
      tabela: 'contadores',
      categoria: 'CONTADOR',
      prioridade: 4,
      titulo: c.escritorio || c.contador_nome || 'Contador',
      subtitulo: c.contador_nome || '',
      telefone: c.whatsapp || c.telefone || '',
      cidade: c.cidade || '',
      estado: c.estado || 'GO',
      endereco: c.endereco || '',
      valor: 0,
      proximo_contato: '',
      motivo: `Contador • ${c.nivel_parceria || 'Parceiro'}`,
      lat: (c.lat !== null && c.lat !== undefined && !isNaN(Number(c.lat))) ? Number(c.lat) : null,
      lng: (c.lng !== null && c.lng !== undefined && !isNaN(Number(c.lng))) ? Number(c.lng) : null,
      raw: c
    });
  });

  return items;
}

function getTileUrlByTheme() {
  // OpenStreetMap gratuito sem necessidade de API key
  return 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
}

function applyMapaThemeFilter() {
  const isLight = document.body.classList.contains('light-theme') ||
    document.documentElement.getAttribute('data-theme') === 'light';
  const tilePane = document.querySelector('#crmMapaCanvas .leaflet-tile-pane');
  if (tilePane) {
    tilePane.style.filter = isLight
      ? 'none'
      : 'invert(100%) hue-rotate(180deg) brightness(92%) contrast(88%)';
  }
}

function createPinIcon(catKey, routeOrder = null) {
  const cfg = MAPA_CATEGORIAS[catKey] || MAPA_CATEGORIAS.PROSPECCAO;
  const content = routeOrder !== null ? routeOrder : '';
  const size = routeOrder !== null ? 30 : 22;
  const html = `
    <div style="
      width:${size}px;height:${size}px;
      background:${cfg.color};
      border:2.5px solid #FFFFFF;
      border-radius:50% 50% 50% 0;
      transform:rotate(-45deg);
      box-shadow:0 4px 12px rgba(0,0,0,0.45);
      display:flex;align-items:center;justify-content:center;
    ">
      <span style="transform:rotate(45deg);color:#fff;font-weight:900;font-size:${routeOrder !== null ? '12px' : '10px'};">
        ${content}
      </span>
    </div>`;
  return L.divIcon({
    className: 'crm-custom-pin',
    html,
    iconSize: [size, size],
    iconAnchor: [size / 2, size],
    popupAnchor: [0, -size]
  });
}

function initMapaComercial() {
  const el = document.getElementById('crmMapaCanvas');
  if (!el || typeof L === 'undefined') return;

  if (!crmMap) {
    crmMap = L.map('crmMapaCanvas', { zoomControl: true }).setView([-17.5688, -52.5506], 12);
    crmMapTileLayer = L.tileLayer(getTileUrlByTheme(), {
      attribution: '&copy; OpenStreetMap contributors',
      maxZoom: 19
    }).addTo(crmMap);

    if (typeof L.markerClusterGroup === 'function') {
      crmMapMarkersGroup = L.markerClusterGroup({ maxClusterRadius: 42 });
    } else {
      crmMapMarkersGroup = L.layerGroup();
    }
    crmMap.addLayer(crmMapMarkersGroup);
    applyMapaThemeFilter();
    mapaInitDone = true;
  } else {
    // Atualiza o estilo de acordo com o tema atual (dark/light)
    if (crmMapTileLayer) crmMap.removeLayer(crmMapTileLayer);
    crmMapTileLayer = L.tileLayer(getTileUrlByTheme(), {
      attribution: '&copy; OpenStreetMap contributors',
      maxZoom: 19
    }).addTo(crmMap);
    applyMapaThemeFilter();
    setTimeout(() => crmMap.invalidateSize(), 150);
  }

  populateMapaCidadesSelect();
  renderMapaComercial();
}

function populateMapaCidadesSelect() {
  const sel = document.getElementById('mapaCidadeFilter');
  if (!sel) return;
  const atual = sel.value;
  const cidadesSet = new Set(['Mineiros', 'Jataí']);
  getAllMapaEntities().forEach(it => {
    const c = String(it.cidade || '').trim();
    if (c) cidadesSet.add(c);
  });
  const sorted = Array.from(cidadesSet).sort((a, b) => a.localeCompare(b, 'pt-BR'));
  sel.innerHTML = `<option value="">Todas as Cidades</option>` +
    sorted.map(c => `<option value="${c}">${c}</option>`).join('');
  if (atual) sel.value = atual;
}

function getActiveMapaCategories() {
  const active = new Set();
  Object.keys(MAPA_CATEGORIAS).forEach(k => {
    const cb = document.getElementById(`mapaCat_${k}`);
    if (!cb || cb.checked) active.add(k);
  });
  return active;
}

function renderMapaComercial() {
  if (!crmMap || !crmMapMarkersGroup) return;
  crmMapMarkersGroup.clearLayers();
  if (crmRouteLine) {
    crmMap.removeLayer(crmRouteLine);
    crmRouteLine = null;
  }

  const all = getAllMapaEntities();
  const activeCats = getActiveMapaCategories();
  const cidadeFiltro = normMapaStr(document.getElementById('mapaCidadeFilter')?.value || '');
  const raioKm = Number(document.getElementById('mapaRaioFilter')?.value || 0);

  let semCoordCount = 0;
  const counts = { RETORNO: 0, NEGOCIACAO: 0, CONVERTIDO: 0, CONTADOR: 0, PROSPECCAO: 0 };
  const bounds = [];

  const filtered = all.filter(it => {
    if (cidadeFiltro && normMapaStr(it.cidade) !== cidadeFiltro) return false;
    if (!activeCats.has(it.categoria)) return false;
    if (it.lat === null || it.lng === null) {
      semCoordCount++;
      return false;
    }
    if (raioKm > 0 && mapaUserLocation) {
      const dist = haversineKm(mapaUserLocation.lat, mapaUserLocation.lng, it.lat, it.lng);
      it._distKm = dist;
      if (dist > raioKm) return false;
    } else if (mapaUserLocation) {
      it._distKm = haversineKm(mapaUserLocation.lat, mapaUserLocation.lng, it.lat, it.lng);
    }
    return true;
  });

  // Ordem no roteiro (se houver)
  const routeOrderMap = new Map();
  mapaRoteiroAtual.forEach((r, idx) => routeOrderMap.set(r.uid, idx + 1));

  filtered.forEach(it => {
    counts[it.categoria] = (counts[it.categoria] || 0) + 1;
    const orderNum = routeOrderMap.has(it.uid) ? routeOrderMap.get(it.uid) : null;
    const marker = L.marker([it.lat, it.lng], { icon: createPinIcon(it.categoria, orderNum) });
    marker.bindPopup(buildMapaPopupHtml(it, orderNum));
    crmMapMarkersGroup.addLayer(marker);
    bounds.push([it.lat, it.lng]);
  });

  // Desenha linha da rota se houver roteiro
  if (mapaRoteiroAtual.length >= 2) {
    const pts = mapaRoteiroAtual.filter(r => r.lat !== null && r.lng !== null).map(r => [r.lat, r.lng]);
    if (pts.length >= 2) {
      crmRouteLine = L.polyline(pts, {
        color: '#00B4F0',
        weight: 4,
        opacity: 0.85,
        dashArray: '8, 8'
      }).addTo(crmMap);
    }
  }

  // Marcador do usuário se GPS ativo
  if (mapaUserLocation) {
    const userMarker = L.circleMarker([mapaUserLocation.lat, mapaUserLocation.lng], {
      radius: 8, fillColor: '#00B4F0', color: '#FFFFFF', weight: 3, opacity: 1, fillOpacity: 0.95
    }).bindPopup('<strong>📍 Sua Localização Atual</strong>');
    crmMapMarkersGroup.addLayer(userMarker);
  }

  // Atualiza KPIs
  const totalPlotados = filtered.length;
  const kpiEl = document.getElementById('mapaKpisBox');
  if (kpiEl) {
    kpiEl.innerHTML = `
      <div class="kpi-card"><span>📍 No Mapa</span><strong>${totalPlotados}</strong></div>
      <div class="kpi-card" style="border-left:3px solid #EF4444;"><span>🔴 Retornos</span><strong>${counts.RETORNO}</strong></div>
      <div class="kpi-card" style="border-left:3px solid #F59E0B;"><span>🟡 Negociação</span><strong>${counts.NEGOCIACAO}</strong></div>
      <div class="kpi-card" style="border-left:3px solid #10B981;"><span>🟢 Convertidos</span><strong>${counts.CONVERTIDO}</strong></div>
      <div class="kpi-card" style="border-left:3px solid #3B82F6;"><span>🔵 Contadores</span><strong>${counts.CONTADOR}</strong></div>
      <div class="kpi-card" style="border-left:3px solid #94A3B8;"><span>⚠️ Sem GPS</span><strong>${semCoordCount}</strong></div>
    `;
  }

  // Centraliza o mapa
  if (bounds.length > 0) {
    crmMap.fitBounds(bounds, { padding: [40, 40], maxZoom: 15 });
  } else if (cidadeFiltro && CIDADES_CENTRO[cidadeFiltro]) {
    crmMap.setView(CIDADES_CENTRO[cidadeFiltro], 13);
  }

  renderRoteiroDoDiaPanel();
}

function buildMapaPopupHtml(it, orderNum) {
  const cfg = MAPA_CATEGORIAS[it.categoria] || MAPA_CATEGORIAS.PROSPECCAO;
  const cleanPhone = String(it.telefone || '').replace(/\D/g, '');
  const whatsUrl = cleanPhone ? `https://wa.me/55${cleanPhone}` : '';
  const navUrl = `https://www.google.com/maps/dir/?api=1&destination=${it.lat},${it.lng}`;
  const distTxt = (typeof it._distKm === 'number') ? ` • ${it._distKm.toFixed(1)} km` : '';
  const badgeOrdem = orderNum ? `<span style="background:#00B4F0;color:#0F172A;padding:1px 6px;border-radius:4px;font-weight:900;margin-right:4px;">#${orderNum}</span>` : '';

  let fichaBtn = '';
  if (it.tabela === 'leads' && typeof openClientProfile === 'function') {
    fichaBtn = `<button type="button" onclick="openClientProfile('${it.id}')" style="padding:5px 8px;border:none;border-radius:6px;background:#0284C7;color:#fff;font-size:11px;font-weight:700;cursor:pointer;">👁️ Ficha 360°</button>`;
  } else if (it.tabela === 'contadores' && typeof openContadorProfile === 'function') {
    fichaBtn = `<button type="button" onclick="openContadorProfile('${it.id}')" style="padding:5px 8px;border:none;border-radius:6px;background:#2563EB;color:#fff;font-size:11px;font-weight:700;cursor:pointer;">👁️ Ficha</button>`;
  }

  return `
    <div style="min-width:220px;font-family:Inter,sans-serif;color:#0F172A;">
      <div style="font-size:11px;font-weight:800;color:${cfg.color};margin-bottom:3px;">
        ${badgeOrdem}${cfg.emoji} ${cfg.label}${distTxt}
      </div>
      <div style="font-size:13.5px;font-weight:900;margin-bottom:2px;">${it.titulo}</div>
      ${it.subtitulo ? `<div style="font-size:11.5px;color:#475569;">${it.subtitulo}</div>` : ''}
      <div style="font-size:11.5px;color:#334155;margin:4px 0;">${it.motivo}</div>
      ${it.endereco ? `<div style="font-size:11px;color:#64748B;margin-bottom:6px;">📍 ${it.endereco} — ${it.cidade}</div>` : `<div style="font-size:11px;color:#64748B;margin-bottom:6px;">📍 ${it.cidade}</div>`}
      <div style="display:flex;gap:5px;flex-wrap:wrap;margin-top:6px;">
        ${whatsUrl ? `<a href="${whatsUrl}" target="_blank" style="padding:5px 8px;border-radius:6px;background:#10B981;color:#fff;font-size:11px;font-weight:700;text-decoration:none;">💬 WhatsApp</a>` : ''}
        <a href="${navUrl}" target="_blank" style="padding:5px 8px;border-radius:6px;background:#0F172A;color:#fff;font-size:11px;font-weight:700;text-decoration:none;">🧭 Ir (Maps)</a>
        ${fichaBtn}
      </div>
    </div>`;
}

// ============================================================================
// ROTEIRO DO DIA (Algoritmo Vizinho Mais Próximo + Prioridade)
// ============================================================================
function gerarRoteiroDoDia() {
  const cidadeFiltro = normMapaStr(document.getElementById('mapaCidadeFilter')?.value || '');
  const criterio = document.getElementById('roteiroCriterio')?.value || 'proximo';
  const limite = Number(document.getElementById('roteiroLimite')?.value || 8);

  const candidatos = getAllMapaEntities().filter(it => {
    if (cidadeFiltro && normMapaStr(it.cidade) !== cidadeFiltro) return false;
    // Foco do roteiro: Retornos, Prospecções, Contadores e Negociações
    return ['RETORNO', 'PROSPECCAO', 'CONTADOR', 'NEGOCIACAO'].includes(it.categoria);
  });

  if (candidatos.length === 0) {
    mapaRoteiroAtual = [];
    renderRoteiroDoDiaPanel();
    if (typeof showToast === 'function') showToast('Nenhuma oportunidade encontrada para essa cidade.', 'warning');
    return;
  }

  let selecionados = [];
  if (criterio === 'prioridade') {
    candidatos.sort((a, b) => a.prioridade - b.prioridade || b.valor - a.valor);
    selecionados = candidatos.slice(0, limite);
  } else if (criterio === 'valor') {
    candidatos.sort((a, b) => b.valor - a.valor || a.prioridade - b.prioridade);
    selecionados = candidatos.slice(0, limite);
  } else {
    // Vizinho mais próximo entre os com coordenadas
    const comCoord = candidatos.filter(c => c.lat !== null && c.lng !== null);
    const semCoord = candidatos.filter(c => c.lat === null || c.lng === null);

    let atualLat = mapaUserLocation?.lat ?? (comCoord[0]?.lat ?? -17.5688);
    let atualLng = mapaUserLocation?.lng ?? (comCoord[0]?.lng ?? -52.5506);
    const pool = [...comCoord];

    while (pool.length > 0 && selecionados.length < limite) {
      let bestIdx = 0;
      let bestDist = Infinity;
      pool.forEach((p, i) => {
        const d = haversineKm(atualLat, atualLng, p.lat, p.lng);
        if (d < bestDist) { bestDist = d; bestIdx = i; }
      });
      const chosen = pool.splice(bestIdx, 1)[0];
      chosen._legKm = bestDist;
      selecionados.push(chosen);
      atualLat = chosen.lat;
      atualLng = chosen.lng;
    }

    // Completa com os sem coordenada se ainda houver espaço
    while (semCoord.length > 0 && selecionados.length < limite) {
      selecionados.push(semCoord.shift());
    }
  }

  mapaRoteiroAtual = selecionados;
  renderMapaComercial();
  if (typeof showToast === 'function') showToast(`Roteiro gerado com ${mapaRoteiroAtual.length} parada(s)!`, 'success');
}

function limparRoteiroDoDia() {
  mapaRoteiroAtual = [];
  renderMapaComercial();
}

function renderRoteiroDoDiaPanel() {
  const box = document.getElementById('roteiroListaContainer');
  const distEl = document.getElementById('roteiroDistanciaTotal');
  if (!box) return;

  if (mapaRoteiroAtual.length === 0) {
    box.innerHTML = `<div style="font-size:12.5px;color:var(--text-secondary);padding:12px;text-align:center;">
      Selecione uma cidade (ex: Mineiros ou Jataí) e clique em <strong>Gerar Roteiro</strong> para sugerir a melhor sequência de visitas.
    </div>`;
    if (distEl) distEl.textContent = '';
    return;
  }

  let totalKm = 0;
  for (let i = 1; i < mapaRoteiroAtual.length; i++) {
    const a = mapaRoteiroAtual[i - 1];
    const b = mapaRoteiroAtual[i];
    if (a.lat !== null && b.lat !== null) {
      totalKm += haversineKm(a.lat, a.lng, b.lat, b.lng);
    }
  }
  if (distEl) distEl.textContent = totalKm > 0 ? `Distância estimada: ~${totalKm.toFixed(1)} km` : '';

  box.innerHTML = mapaRoteiroAtual.map((it, idx) => {
    const cfg = MAPA_CATEGORIAS[it.categoria] || MAPA_CATEGORIAS.PROSPECCAO;
    const coordStatus = (it.lat !== null && it.lng !== null) ? '🟢 GPS' : '⚠️ Endereço';
    return `
      <div style="display:flex;gap:10px;align-items:flex-start;padding:9px;border-radius:10px;border:1px solid var(--border-subtle);background:var(--bg-input);margin-bottom:8px;">
        <div style="min-width:24px;height:24px;border-radius:50%;background:${cfg.color};color:#fff;font-size:12px;font-weight:900;display:flex;align-items:center;justify-content:center;">
          ${idx + 1}
        </div>
        <div style="flex:1;min-width:0;">
          <div style="font-size:12.5px;font-weight:800;color:var(--text-primary);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${it.titulo}</div>
          <div style="font-size:11px;color:var(--text-secondary);">${cfg.emoji} ${it.motivo}</div>
          <div style="font-size:10.5px;color:var(--text-secondary);margin-top:2px;">📍 ${it.endereco || 'Sem endereço'} • ${it.cidade} (${coordStatus})</div>
        </div>
      </div>`;
  }).join('');
}

function abrirRotaGoogleMaps() {
  if (mapaRoteiroAtual.length === 0) {
    if (typeof showToast === 'function') showToast('Gere o roteiro do dia primeiro!', 'warning');
    return;
  }
  const pts = mapaRoteiroAtual.map(it => {
    if (it.lat !== null && it.lng !== null) return `${it.lat},${it.lng}`;
    return encodeURIComponent(`${it.endereco} ${it.cidade} ${it.estado || 'GO'} Brasil`);
  });

  const dest = pts[pts.length - 1];
  const waypoints = pts.slice(0, -1).join('|');
  let url = `https://www.google.com/maps/dir/?api=1&travelmode=driving&destination=${dest}`;
  if (mapaUserLocation) {
    url += `&origin=${mapaUserLocation.lat},${mapaUserLocation.lng}`;
  }
  if (waypoints) {
    url += `&waypoints=${waypoints}`;
  }
  window.open(url, '_blank');
}

function usarMinhaLocalizacaoMapa() {
  if (!navigator.geolocation) {
    if (typeof showToast === 'function') showToast('Geolocalização não suportada neste navegador.', 'warning');
    return;
  }
  navigator.geolocation.getCurrentPosition(pos => {
    mapaUserLocation = { lat: pos.coords.latitude, lng: pos.coords.longitude };
    if (crmMap) crmMap.setView([mapaUserLocation.lat, mapaUserLocation.lng], 14);
    renderMapaComercial();
    if (typeof showToast === 'function') showToast('GPS ativado! Mostrando oportunidades próximas.', 'success');
  }, () => {
    if (typeof showToast === 'function') showToast('Não foi possível obter sua localização GPS.', 'warning');
  }, { enableHighAccuracy: true, timeout: 8000 });
}

// ============================================================================
// GEOCODIFICAÇÃO EM LOTE (Nominatim OpenStreetMap -> salva no Supabase)
// ============================================================================
async function geocodificarPendentes() {
  const pendentes = getAllMapaEntities().filter(it => it.lat === null || it.lng === null);
  if (pendentes.length === 0) {
    if (typeof showToast === 'function') showToast('Todos os registros visíveis já possuem coordenadas!', 'success');
    return;
  }

  const lote = pendentes.slice(0, 15); // respeita limite de 1 req/seg do Nominatim
  if (!confirm(`Encontramos ${pendentes.length} registro(s) sem coordenadas.\n\nDeseja geocodificar um lote de ${lote.length} agora usando OpenStreetMap (gratuito)?`)) return;

  const statusEl = document.getElementById('mapaGeoStatus');
  let ok = 0;

  for (let i = 0; i < lote.length; i++) {
    const it = lote[i];
    if (statusEl) statusEl.textContent = `Geocodificando ${i + 1}/${lote.length}: ${it.titulo}...`;
    const query = [it.endereco, it.cidade, it.estado || 'GO', 'Brasil'].filter(Boolean).join(', ');
    try {
      const resp = await fetch(`https://nominatim.openstreetmap.org/search?format=json&limit=1&q=${encodeURIComponent(query)}`, {
        headers: { 'Accept-Language': 'pt-BR' }
      });
      const data = await resp.json();
      if (Array.isArray(data) && data.length > 0) {
        const lat = parseFloat(data[0].lat);
        const lng = parseFloat(data[0].lon);
        it.raw.lat = lat;
        it.raw.lng = lng;
        if (typeof sb !== 'undefined' && sb) {
          await sb.from(it.tabela).update({ lat, lng, geo_updated_at: new Date().toISOString() }).eq('id', it.id);
        }
        ok++;
      }
    } catch (e) {
      console.warn('Erro geocodificando', query, e);
    }
    await new Promise(r => setTimeout(r, 1100)); // pausa de 1.1s
  }

  if (statusEl) statusEl.textContent = `Concluído: ${ok}/${lote.length} coordenada(s) atualizada(s).`;
  renderMapaComercial();
  if (typeof showToast === 'function') showToast(`${ok} endereço(s) geocodificado(s) e salvo(s)!`, 'success');
}

// Gancho automático quando o usuário clicar na aba Mapa & Roteiro
document.addEventListener('DOMContentLoaded', () => {
  const origSwitchView = window.switchView;
  if (typeof origSwitchView === 'function') {
    window.switchView = function (viewName, navEl) {
      origSwitchView.apply(this, arguments);
      if (viewName === 'mapa') {
        setTimeout(() => initMapaComercial(), 120);
      }
    };
  }
});
