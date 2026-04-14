// The Maintenance Clock - app.js (dashboard fork)

const LINE_COLORS = { "Red": "#DA291C", "Orange": "#ED8B00", "Green": "#00843D", "Blue": "#003DA5" };
const RISK_COLORS = { "critical": "#ef4444", "high": "#f97316", "medium": "#eab308", "low": "#22c55e" };

let rawData = [];
let filtered = [];
let activeLine = 'All';
let activeRisk = 'All';
let sortMode = 'days_desc';
let chart = null;
let map = null;
let markersLayer = null;
let modalMap = null;

function daysSince(dateStr){
  const d = new Date(dateStr);
  return Math.max(0, Math.floor((Date.now() - d.getTime()) / (1000*60*60*24)));
}

function formatNumber(n){
  return Number(n).toLocaleString();
}

async function fetchData(){
  try{
    const res = await fetch('./data.json');
    rawData = await res.json();
    init();
  }catch(err){
    console.error('Failed to load data.json', err);
  }
}

function initMap(){
  try{
    map = L.map('map', { scrollWheelZoom: false }).setView([42.3601, -71.0589], 12);
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors'
    }).addTo(map);
    markersLayer = L.layerGroup().addTo(map);

    // Delegated click handler for popup "View details" links
    document.addEventListener('click', function(e){
      if(e.target && e.target.matches('.view-details')){
        e.preventDefault();
        const id = e.target.dataset.id;
        if(id) openModal(id);
      }
    });
  }catch(err){
    console.warn('Map init failed', err);
  }
}

function addMarkerForItem(item){
  if(!map || !markersLayer) return;
  if(!item.lat || !item.lon) return;
  const marker = L.circleMarker([item.lat, item.lon], {
    radius: 8,
    color: LINE_COLORS[item.line] || '#888',
    fillColor: RISK_COLORS[item.risk_level] || '#999',
    fillOpacity: 0.9,
    weight: 2
  });
  const popupHtml = `
    <div style="min-width:200px">
      <strong>${item.name}</strong>
      <div style="font-size:12px;color:#9aa1b8">${item.type} • ${item.station}</div>
      <div style="margin-top:6px">${daysSince(item.last_action_date)} days • ${formatNumber(item.daily_riders_affected)} riders</div>
      <div style="margin-top:8px"><a href="#" class="view-details" data-id="${item.id}">View Details →</a></div>
    </div>`;
  marker.bindPopup(popupHtml);
  marker.addTo(markersLayer);
  return marker;
}

function addMapMarkers(){
  if(!markersLayer) return;
  markersLayer.clearLayers();
  rawData.forEach(item=>{
    if(item.lat && item.lon) addMarkerForItem(item);
  });
  // fit bounds if we have markers
  const layers = markersLayer.getLayers();
  if(layers.length === 1){
    map.setView(layers[0].getLatLng(), 13);
  }else if(layers.length > 1){
    const group = L.featureGroup(layers);
    map.fitBounds(group.getBounds().pad(0.15));
  }
}

async function geocodeStation(query){
  try{
    const url = `https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(query)}&limit=1`;
    const res = await fetch(url, { headers: { 'Accept': 'application/json' } });
    const j = await res.json();
    if(Array.isArray(j) && j[0]) return { lat: parseFloat(j[0].lat), lon: parseFloat(j[0].lon) };
  }catch(e){ console.warn('geocode failed', e); }
  return null;
}

function geocodeMissingCoordinates(){
  const missing = rawData.filter(d=>!(d.lat && d.lon));
  const delay = 400; // stagger requests
  missing.forEach((item, idx) => {
    setTimeout(async ()=>{
      const q = `${item.station} MBTA station Boston MA`;
      const res = await geocodeStation(q);
      if(res){ item.lat = res.lat; item.lon = res.lon; addMarkerForItem(item); }
      // after last, refit
      if(idx === missing.length - 1){
        const layers = markersLayer.getLayers();
        if(layers.length > 0){
          const group = L.featureGroup(layers);
          map.fitBounds(group.getBounds().pad(0.15));
        }
      }
    }, idx * delay);
  });
}

function init(){
  initMap();

  // Tab switching
  document.querySelectorAll('.tab-button').forEach(btn=>{
    btn.addEventListener('click', ()=>{
      document.querySelectorAll('.tab-button').forEach(b=>{ b.classList.remove('bg-[#22263a]'); b.classList.remove('text-white'); b.setAttribute('aria-pressed','false'); });
      btn.classList.add('bg-[#22263a]'); btn.classList.add('text-white'); btn.setAttribute('aria-pressed','true');
      const tab = btn.dataset.tab;
      // hide all tab contents then show the chosen one
      document.querySelectorAll('.tab-content').forEach(sec => sec.classList.add('hidden'));
      const target = document.getElementById('tab-' + tab);
      if(target) target.classList.remove('hidden');
      // Only equalize when the issues tab is visible (avoid measuring hidden elements)
      if(tab === 'issues'){
        // allow layout to settle then measure
        setTimeout(equalizeCards, 80);
      }else if(tab === 'activity'){
        // render recent activity when the activity tab is shown
        setTimeout(renderRecentActivity, 80);
      }else{
        // reset any inline heights when leaving the tab so cards can size naturally
        const cards = document.querySelectorAll('#components-list .card');
        cards.forEach(c=>{ c.style.height = 'auto'; });
      }
    });
  });

  // default tab
  document.querySelectorAll('.tab-button')[0].click();

  // filters (All Issues controls)
  document.querySelectorAll('#line-filters button').forEach(btn=>{
    btn.addEventListener('click', ()=>{
      activeLine = btn.dataset.line;
      document.querySelectorAll('#line-filters button').forEach(b=>b.classList.remove('ring-2','ring-white'));
      btn.classList.add('ring-2','ring-white');
      renderList();
    });
  });
  document.querySelector('#filter-line-all').classList.add('ring-2','ring-white');

  document.getElementById('risk-filter').addEventListener('change', (e)=>{ activeRisk = e.target.value; renderList(); });
  document.getElementById('sort-select').addEventListener('change', (e)=>{ sortMode = e.target.value; renderList(); });

  document.getElementById('modal-close').addEventListener('click', closeModal);
  document.getElementById('overlay').addEventListener('click', closeModal);


    // Data tab export buttons
    const dataCsvBtn = document.getElementById('data-export-csv');
    if(dataCsvBtn) dataCsvBtn.addEventListener('click', exportCSV);
    const dataJsonBtn = document.getElementById('data-export-json');
    if(dataJsonBtn) dataJsonBtn.addEventListener('click', exportJSON);
  const table = document.getElementById('data-table');
  if(table){
    const tbody = table.querySelector('tbody');
    tbody.innerHTML = '';
    const fields = ['id','name','station','line','type','risk_level','daily_riders_affected','last_action_date','install_year'];
    rawData.forEach(item=>{
      const tr = document.createElement('tr');
      tr.style.borderBottom = '1px solid rgba(255,255,255,0.04)';
      fields.forEach(f=>{
        const td = document.createElement('td');
        td.style.padding = '8px 6px';
        let val = item[f];
        if(val === undefined || val === null) val = '';
        else if(f === 'daily_riders_affected') val = formatNumber(val);
        else if(f === 'risk_level') val = String(val).charAt(0).toUpperCase() + String(val).slice(1);
        else val = String(val);
        td.textContent = val;
        tr.appendChild(td);
      });
      tbody.appendChild(tr);
    });
  }

  // initial render passes
  renderKpis();
  renderList();
  renderChart();
  renderDashboard();

  // Leaflet needs a size recalculation after layout settles
  if(map) setTimeout(()=> map.invalidateSize(), 200);
}

function exportJSON(){
  if(!rawData) return;
  const json = JSON.stringify(rawData, null, 2);
  const blob = new Blob([json], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = 'maintenance-clock-data.json';
  document.body.appendChild(a); a.click(); a.remove();
  URL.revokeObjectURL(url);
}


// Quick Actions implementations
function exportCSV(){
  if(!rawData || !rawData.length) return;
  const fields = ['id','name','station','line','type','risk_level','daily_riders_affected','last_action_date','install_year','status_note'];
  const rows = [fields.join(',')];
  rawData.forEach(item=>{
    const vals = fields.map(f=>{
      let v = item[f] === undefined || item[f] === null ? '' : String(item[f]);
      v = v.replace(/"/g,'""');
      return '"' + v + '"';
    });
    rows.push(vals.join(','));
  });
  const csv = rows.join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = 'maintenance-clock-data.csv';
  document.body.appendChild(a); a.click(); a.remove();
  URL.revokeObjectURL(url);
}

function fitMapToAllMarkers(){
  if(!map || !markersLayer) return;
  const layers = markersLayer.getLayers();
  if(!layers || layers.length === 0) return;
  const group = L.featureGroup(layers);
  map.fitBounds(group.getBounds().pad(0.15));
}

function focusCriticalHigh(){
  if(!map) return;
  const coords = rawData.filter(d=> (d.risk_level === 'critical' || d.risk_level === 'high') && d.lat && d.lon ).map(d=> L.latLng(d.lat, d.lon));
  if(coords.length === 0) return;
  if(coords.length === 1){ map.setView(coords[0], 13); return; }
  const group = L.featureGroup(coords.map(c=> L.circleMarker(c)));
  map.fitBounds(group.getBounds().pad(0.15));
}

function computeStats(data){
  const total = data.length;
  const critHigh = data.filter(d=>d.risk_level==='critical' || d.risk_level==='high').length;
  const ridersAtRisk = data.filter(d=>d.risk_level==='critical' || d.risk_level==='high').reduce((s,d)=>s + (d.daily_riders_affected||0),0);
  const longestOpen = data.reduce((max,d)=>{
    const days = daysSince(d.last_action_date);
    return Math.max(max, days);
  }, 0);
  return { total, critHigh, ridersAtRisk, longestOpen };
}

function renderKpis(){
  const stats = computeStats(rawData);
  document.getElementById('kpi-total').textContent = stats.total;
  document.getElementById('kpi-critical').textContent = stats.critHigh;
  document.getElementById('kpi-riders').textContent = formatNumber(stats.ridersAtRisk);
  document.getElementById('kpi-longest').textContent = `${stats.longestOpen.toLocaleString()} days`;
}

function renderTopIssues(){
  const weights = { critical:4, high:3, medium:2, low:1 };
  const scored = rawData.map(item=>{
    const w = weights[item.risk_level] || 1;
    const score = w * daysSince(item.last_action_date) + ((item.daily_riders_affected||0)/1000);
    return Object.assign({}, item, { score });
  }).sort((a,b)=> b.score - a.score);
  const top = scored.slice(0,6);
  const container = document.getElementById('top-issues');
  if(!container) return;
  container.innerHTML = '';
  top.forEach(it=>{
    const row = document.createElement('div');
    row.className = 'top-issue';
    row.innerHTML = `<div>
      <div class="font-medium">${it.name}</div>
      <div class="text-xs text-[#8891a8]">${it.station} • ${it.type}</div>
    </div>
    <div style="text-align:right">
      <div class="font-semibold">${daysSince(it.last_action_date)}d</div>
      <div class="text-xs text-[#8891a8]">${formatNumber(it.daily_riders_affected)} riders</div>
      <div style="margin-top:6px"><button class="px-2 py-1 text-sm bg-[#11131b] rounded view-btn" data-id="${it.id}">Details</button></div>
    </div>`;
    container.appendChild(row);
  });
  // attach handlers
  container.querySelectorAll('.view-btn').forEach(b=>b.addEventListener('click', (e)=>{
    const id = b.dataset.id; if(id) openModal(id);
  }));
}

function renderDashboard(){
  renderTopIssues();
  addMapMarkers();
  geocodeMissingCoordinates();
}

function renderRecentActivity(){
  const container = document.getElementById('recent-activity');
  if(!container) return;
  // Build a chronological event list from all work orders across components
  const events = [];
  rawData.forEach(comp=>{
    const orders = comp.work_orders || [];
    orders.forEach(o=>{
      // normalize date
      const d = o.date || comp.last_action_date || null;
      if(!d) return;
      events.push({
        date: d,
        componentId: comp.id,
        componentName: comp.name,
        station: comp.station,
        action: o.action || 'Work order',
        closed: !!o.closed,
      });
    });
  });
  // fallback: if no work orders, show last_action_date as an event
  if(events.length === 0){
    rawData.forEach(comp=>{
      if(comp.last_action_date) events.push({ date: comp.last_action_date, componentId: comp.id, componentName: comp.name, station: comp.station, action: 'Activity recorded', closed: false });
    });
  }
  // sort newest first
  events.sort((a,b)=> new Date(b.date) - new Date(a.date));
  const recent = events.slice(0, 100);
  container.innerHTML = '';
  if(recent.length === 0){ container.textContent = 'No recent MBTA activity recorded'; return; }
  recent.forEach(ev=>{
    const row = document.createElement('div');
    row.className = 'recent-activity-item';
    row.innerHTML = `
      <div>
        <div class="font-medium">${ev.componentName}</div>
        <div class="text-xs text-[#8891a8]">${ev.station} — ${ev.action}</div>
      </div>
      <div class="text-xs text-[#8891a8] text-right">
        <div>${new Date(ev.date).toLocaleDateString()}</div>
        <div style="margin-top:6px">${ev.closed ? '<span style="color:#22c55e">closed</span>' : '<span style="color:#f97316">open</span>'}</div>
        <div style="margin-top:6px"><button class="px-2 py-1 text-xs bg-transparent view-btn" data-id="${ev.componentId}">Details</button></div>
      </div>
    `;
    container.appendChild(row);
  });
  container.querySelectorAll('.view-btn').forEach(b=> b.addEventListener('click', (e)=>{ const id = b.dataset.id; if(id) openModal(id); }));
}

function applyFilters(data){
  return data.filter(item=>{
    if(activeLine !== 'All' && item.line !== activeLine) return false;
    if(activeRisk !== 'All' && item.risk_level !== activeRisk) return false;
    return true;
  });
}

function applySort(data){
  const copy = [...data];
  if(sortMode === 'days_desc'){
    copy.sort((a,b)=> daysSince(b.last_action_date) - daysSince(a.last_action_date));
  }else if(sortMode === 'riders_desc'){
    copy.sort((a,b)=> (b.daily_riders_affected||0) - (a.daily_riders_affected||0));
  }else if(sortMode === 'install_asc'){
    copy.sort((a,b)=> (a.install_year||9999) - (b.install_year||9999));
  }
  return copy;
}

function renderList(){
  filtered = applyFilters(rawData);
  filtered = applySort(filtered);
  const container = document.getElementById('components-list');
  container.innerHTML = '';
  document.getElementById('showing-count').textContent = `Showing ${filtered.length} of ${rawData.length} components`;

  if(filtered.length === 0){
    container.innerHTML = `<div class="card p-6">No components match the active filters.</div>`;
  }

  filtered.forEach(item=>{
    const el = createCard(item);
    container.appendChild(el);
  });
  renderChart();
  // equalize card heights so footers/buttons line up across the grid
  equalizeCards();
}

function equalizeCards(){
  const container = document.getElementById('components-list');
  if(!container) return;
  // if the container is not visible (tab hidden), skip measurement
  if(container.offsetParent === null || window.getComputedStyle(container).display === 'none' || container.getClientRects().length === 0) return;
  const cards = Array.from(container.querySelectorAll('.card'));
  if(cards.length === 0) return;
  // reset heights to let content determine natural sizes
  cards.forEach(c=>{ c.style.height = 'auto'; });
  // compute max height and apply
  const heights = cards.map(c=>c.offsetHeight || 0);
  const max = Math.max(...heights, 0);
  if(max === 0) return;
  cards.forEach(c=>{ c.style.height = max + 'px'; });
}

window.addEventListener('resize', ()=>{ setTimeout(equalizeCards, 120); });

function createCard(item){
  const card = document.createElement('article');
  card.className = 'card p-4 flex flex-col gap-3 card-line-left';
  card.style.borderLeftColor = LINE_COLORS[item.line] || '#666';

  const days = daysSince(item.last_action_date);
  const age = (new Date().getFullYear() - (item.install_year || new Date().getFullYear()));

  // Header: title, meta, badge
  const header = document.createElement('div');
  header.className = 'card-header flex items-start justify-between gap-3';
  header.innerHTML = `
    <div class="card-title-block">
      <div class="card-title font-semibold text-sm truncate">${item.name}</div>
      <div class="card-meta text-xs text-[#8891a8] mt-1">${item.type} • ${item.station}</div>
    </div>
    <div class="card-badge text-right">
      <div><span class="badge" style="background:${RISK_COLORS[item.risk_level]};color:white">${item.risk_level.toUpperCase()}</span></div>
      <div class="text-xs text-[#8891a8] mt-2">${item.line} Line</div>
    </div>
  `;

  // Stats area
  const stats = document.createElement('div');
  stats.className = 'card-stats flex items-center justify-between mt-2';
  stats.innerHTML = `
    <div class="left">
      <div class="days text-2xl font-bold">${days}d</div>
      <div class="text-xs text-[#8891a8]">since last action</div>
    </div>
    <div class="right text-right">
      <div class="riders font-semibold">${formatNumber(item.daily_riders_affected)} riders</div>
      <div class="text-xs text-[#8891a8]">Age: ~${age} yrs</div>
    </div>
  `;

  const content = document.createElement('div');
  content.className = 'card-content flex-1';
  content.appendChild(header);
  content.appendChild(stats);

  const footer = document.createElement('div');
  footer.className = 'card-footer flex justify-end';
  const btn = document.createElement('button');
  btn.className = 'px-3 py-2 bg-[#11131b] rounded text-sm';
  btn.textContent = 'View Details →';
  btn.addEventListener('click', ()=>openModal(item.id));
  footer.appendChild(btn);

  card.appendChild(content);
  card.appendChild(footer);
  return card;
}

function renderModalMap(item){
  const wrap = document.getElementById('modal-map-wrap');
  const none = document.getElementById('modal-map-none');
  const container = document.getElementById('modal-map');
  if(!wrap || !container) return;

  if(!item.lat || !item.lon){
    wrap.classList.add('hidden');
    if(none) none.classList.remove('hidden');
    if(modalMap){ modalMap.remove(); modalMap = null; }
    return;
  }
  wrap.classList.remove('hidden');
  if(none) none.classList.add('hidden');

  if(modalMap){ modalMap.remove(); modalMap = null; }
  modalMap = L.map(container, { zoomControl: false, attributionControl: false, dragging: false, scrollWheelZoom: false }).setView([item.lat, item.lon], 15);
  L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png').addTo(modalMap);
  L.circleMarker([item.lat, item.lon], {
    radius: 8,
    color: LINE_COLORS[item.line] || '#888',
    fillColor: RISK_COLORS[item.risk_level] || '#999',
    fillOpacity: 0.9,
    weight: 2
  }).addTo(modalMap);
  setTimeout(()=> modalMap.invalidateSize(), 100);
}

// Modal behavior
let prevFocus = null;
function openModal(id){
  const item = rawData.find(d=>d.id === id);
  if(!item) return;
  prevFocus = document.activeElement;
  const modalRoot = document.getElementById('modal');
  modalRoot.classList.remove('hidden');
  // fill header
  document.querySelector('#modal [data-name]').textContent = item.name;
  document.querySelector('#modal [data-meta]').textContent = `${item.type} • ${item.station} • ${item.line} Line`;
  document.getElementById('modal-status').textContent = item.status_note;
  const age = new Date().getFullYear() - (item.install_year||new Date().getFullYear());
  document.getElementById('modal-age').textContent = `Installed: ${item.install_year} • Age: ~${age} yrs`;

  renderModalMap(item);
  renderTimeline(item.work_orders || []);
  renderImpact(item);
  trapFocus();
}

function closeModal(){
  const modalRoot = document.getElementById('modal');
  modalRoot.classList.add('hidden');
  if(modalMap){ modalMap.remove(); modalMap = null; }
  releaseFocus();
  if(prevFocus && prevFocus.focus) prevFocus.focus();
}

function renderTimeline(workOrders){
  const container = document.getElementById('timeline');
  container.innerHTML = '';
  if(!workOrders || workOrders.length===0){
    container.innerHTML = '<div class="p-3 small-muted">No work orders recorded</div>';
    return;
  }
  // sort oldest first
  const sorted = [...workOrders].sort((a,b)=> new Date(a.date) - new Date(b.date));
  sorted.forEach(entry=>{
    const div = document.createElement('div');
    div.className = 'timeline-item';
    const dot = document.createElement('div');
    dot.className = 'timeline-dot';
    dot.style.background = entry.closed ? '#22c55e' : '#ef4444';
    const content = document.createElement('div');
    content.className = 'timeline-content';
    content.innerHTML = `<div class="text-sm font-semibold">${entry.date}</div>
      <div class="text-sm">${entry.action}</div>
      <div class="text-xs text-[#8891a8]">${entry.closed ? 'closed' : 'open'}</div>`;
    div.appendChild(dot);
    div.appendChild(content);
    container.appendChild(div);
  });
}

function renderImpact(item){
  const container = document.getElementById('impact');
  container.innerHTML = '';
  const root = document.createElement('div');
  root.className = 'impact-root';
  const rootNode = document.createElement('div');
  rootNode.className = 'impact-node';
  rootNode.innerHTML = `<div class="font-semibold">${item.name}</div><div class="text-xs text-[#8891a8]">${item.station} • ${item.line}</div><div class="text-sm mt-1">${formatNumber(item.daily_riders_affected)} riders</div>`;
  root.appendChild(rootNode);
  container.appendChild(root);

  const downstream = item.downstream_components || [];
  if(downstream.length === 0){
    const n = document.createElement('div');
    n.className = 'text-sm text-[#8891a8] mt-2';
    n.textContent = 'No downstream dependencies recorded';
    container.appendChild(n);
    const total = document.createElement('div');
    total.className = 'mt-3 font-semibold';
    total.textContent = `Total Daily Riders in Impact Chain: ${formatNumber(item.daily_riders_affected)}`;
    container.appendChild(total);
    return;
  }

  const list = document.createElement('div');
  list.className = 'impact-list';
  downstream.forEach(d=>{
    const itemDiv = document.createElement('div');
    itemDiv.className = 'impact-node flex items-center justify-between';
    itemDiv.innerHTML = `<div>
      <div class="font-semibold">${d.name}</div>
      <div class="text-xs text-[#8891a8]">${d.station}</div>
    </div>
    <div class="text-sm">${formatNumber(d.daily_riders)} riders</div>`;
    list.appendChild(itemDiv);
  });
  container.appendChild(list);

  const total = downstream.reduce((s,d)=>s + (d.daily_riders||0), item.daily_riders_affected);
  const totalEl = document.createElement('div');
  totalEl.className = 'mt-3 font-bold';
  totalEl.textContent = `Total Daily Riders in Impact Chain: ${formatNumber(total)}`;
  container.appendChild(totalEl);
}

// focus trap implementation
let onKeyDown = null;
function trapFocus(){
  const modal = document.querySelector('.drawer');
  const focusable = modal.querySelectorAll('a, button, input, select, textarea, [tabindex]:not([tabindex="-1"])');
  const first = focusable[0];
  const last = focusable[focusable.length-1];
  if(first) first.focus();
  onKeyDown = function(e){
    if(e.key === 'Escape'){
      closeModal();
    }
    if(e.key === 'Tab'){
      if(e.shiftKey){
        if(document.activeElement === first){ e.preventDefault(); last.focus(); }
      }else{
        if(document.activeElement === last){ e.preventDefault(); first.focus(); }
      }
    }
  };
  document.addEventListener('keydown', onKeyDown);
}
function releaseFocus(){
  if(onKeyDown) document.removeEventListener('keydown', onKeyDown);
  onKeyDown = null;
}

// Chart rendering - show distribution of currently filtered list
function renderChart(){
  // Always show absolute counts across the dataset (not the current filters)
  const counts = { critical:0, high:0, medium:0, low:0 };
  rawData.forEach(d=>{ counts[d.risk_level] = (counts[d.risk_level]||0) + 1; });

  const ctx = document.getElementById('riskChart').getContext('2d');
  const labels = ['Critical','High','Medium','Low'];
  const data = [counts.critical, counts.high, counts.medium, counts.low];
  const bg = [RISK_COLORS.critical, RISK_COLORS.high, RISK_COLORS.medium, RISK_COLORS.low];

  // small plugin to draw numeric labels at the end of each horizontal bar
  const valueLabelPlugin = {
    id: 'valueLabels',
    afterDatasetsDraw(chart){
      const ctx = chart.ctx;
      chart.data.datasets.forEach((dataset, dsIndex) => {
        const meta = chart.getDatasetMeta(dsIndex);
        meta.data.forEach((bar, index) => {
          const val = dataset.data[index];
          if(val === 0) return;
          const pos = bar.tooltipPosition();
          ctx.save();
          ctx.fillStyle = '#e8eaf0';
          ctx.font = '600 12px Inter, system-ui, Arial';
          ctx.textAlign = 'left';
          ctx.textBaseline = 'middle';
          ctx.fillText(String(val), pos.x + 8, pos.y);
          ctx.restore();
        });
      });
    }
  };

  if(chart) chart.destroy();
  chart = new Chart(ctx, {
    type: 'bar',
    data: { labels, datasets: [{ data, backgroundColor: bg }] },
    plugins: [valueLabelPlugin],
    options: {
      indexAxis: 'y',
      plugins: { legend: { display: false } },
      scales: {
        x: { beginAtZero: true, ticks: { color: '#e8eaf0', stepSize: 1 }, suggestedMax: Math.max(...data, 1) + 1 },
        y: { ticks: { color: '#e8eaf0' } }
      }
    }
  });
}

// kick off
fetchData();
