function openTab(tabName) {
  var i;
  var x = document.getElementsByClassName("tabcontent");

  for (i = 0; i < x.length; i++) {
    x[i].style.display = "none";
  }

  document.getElementById(tabName).style.display = "block";
}

window.onload = function () {
  openTab('mapa');
};

function formatNum(v, digits = 1) {
  if (v === null || v === undefined || v === "") return "-";
  const n = Number(v);
  return Number.isFinite(n) ? n.toFixed(digits) : v;
}

function renderRanking(features, modo = "criticas") {

  const tbody = document.querySelector("#rankingTabela tbody");
  const resumo = document.getElementById("rankingResumo");

  tbody.innerHTML = "";

  let rows = features.map(f => f.properties);

  if (modo === "criticas") {
    rows.sort((a, b) => Number(a.isve_0_100) - Number(b.isve_0_100));
    resumo.innerHTML = "Ranking ordenado pelas escolas com menor índice de segurança.";
  }

  if (modo === "prioridade") {
    rows.sort((a, b) => Number(b.prioridade_0_100) - Number(a.prioridade_0_100));
    resumo.innerHTML = "Ranking ordenado pela prioridade de intervenção.";
  }

  if (modo === "seguras") {
    rows.sort((a, b) => Number(b.isve_0_100) - Number(a.isve_0_100));
    resumo.innerHTML = "Ranking ordenado pelas escolas menos expostas a fatores de risco viário.";
  }

  rows.slice(0, 50).forEach((r, i) => {

    const tr = document.createElement("tr");

    tr.innerHTML = `
      <td>${i + 1}</td>
      <td><a class="escola-link" data-lat="${r.LAT ?? ''}" data-lng="${r.LON ?? ''}" data-nome="${r.UNIDADE ?? ''}" href="#">${r.UNIDADE ?? "-"}</a></td>
      <td>${r.BAIRRO ?? "-"}</td>
      <td>${formatNum(r.isve_0_100)}</td>
      <td>${formatNum(r.prioridade_0_100)}</td>
      <td>${r.sinistros_150m ?? "-"}</td>
    `;

    tbody.appendChild(tr);
  });
}

async function initRanking() {

  const resp = await fetch("data/escolas_isve_final.geojson");
  const geojson = await resp.json();

  const features = geojson.features;

  const select = document.getElementById("rankingModo");

  renderRanking(features, select.value);

  select.addEventListener("change", () => {
    renderRanking(features, select.value);
  });

}

document.addEventListener("DOMContentLoaded", initRanking);

async function initGraficos() {
  const resp = await fetch("data/escolas_isve_final.geojson");
  const geojson = await resp.json();
  const props = geojson.features.map(f => f.properties);

  // --- 1. Distribuição do ISVE ---
  const faixasIsve = ["0–20", "20–40", "40–60", "60–80", "80–100"];
  const contagemIsve = [0, 0, 0, 0, 0];
  props.forEach(p => {
    const v = Number(p.isve_0_100);
    if (v < 20) contagemIsve[0]++;
    else if (v < 40) contagemIsve[1]++;
    else if (v < 60) contagemIsve[2]++;
    else if (v < 80) contagemIsve[3]++;
    else contagemIsve[4]++;
  });

  new Chart(document.getElementById("chartDistribuicao"), {
    type: "bar",
    data: {
      labels: faixasIsve,
      datasets: [{
        label: "Nº de escolas",
        data: contagemIsve,
        backgroundColor: ["#d32f2f","#f57c00","#fbc02d","#388e3c","#1976d2"],
        borderRadius: 6,
      }]
    },
    options: {
      plugins: { legend: { display: false } },
      scales: {
        y: { beginAtZero: true, ticks: { stepSize: 1 } }
      }
    }
  });

  // --- 2. Sinistros no entorno ---
  const faixasSin = ["0", "1–5", "6–10", "11–20", "21+"];
  const contagemSin = [0, 0, 0, 0, 0];
  props.forEach(p => {
    const v = Number(p.sinistros_150m);
    if (v === 0) contagemSin[0]++;
    else if (v <= 5) contagemSin[1]++;
    else if (v <= 10) contagemSin[2]++;
    else if (v <= 20) contagemSin[3]++;
    else contagemSin[4]++;
  });

  new Chart(document.getElementById("chartSinistros"), {
    type: "bar",
    data: {
      labels: faixasSin,
      datasets: [{
        label: "Nº de escolas",
        data: contagemSin,
        backgroundColor: "#64748b",
        borderRadius: 6,
      }]
    },
    options: {
      plugins: { legend: { display: false } },
      scales: {
        y: { beginAtZero: true, ticks: { stepSize: 1 } }
      }
    }
  });

  // --- 3. Tipologia × Risco ---
  const tipologias = {};
  props.forEach(p => {
    const t = p.TIPOLOGIA || "Outro";
    if (!tipologias[t]) tipologias[t] = { isve: [], prio: [] };
    tipologias[t].isve.push(Number(p.isve_0_100));
    tipologias[t].prio.push(Number(p.prioridade_0_100));
  });

  const tipoLabels = Object.keys(tipologias);
  const avg = arr => arr.reduce((a, b) => a + b, 0) / arr.length;

  const tipologiaMap = { CM: "Creche Municipal", EMEIF: "EMEIF", EMEF: "EMEF" };
  const labelsExtenso = tipoLabels.map(t => tipologiaMap[t] || t);

  new Chart(document.getElementById("chartTipologia"), {
    type: "bar",
    data: {
      labels: labelsExtenso,
      datasets: [
        {
          label: "ISVE médio",
          data: tipoLabels.map(t => avg(tipologias[t].isve).toFixed(1)),
          backgroundColor: "#1976d2",
          borderRadius: 6,
        },
        {
          label: "Prioridade média",
          data: tipoLabels.map(t => avg(tipologias[t].prio).toFixed(1)),
          backgroundColor: "#d32f2f",
          borderRadius: 6,
        }
      ]
    },
    options: {
      plugins: { legend: { position: "top" } },
      scales: {
        y: { beginAtZero: true, max: 100 }
      }
    }
  });
}

document.addEventListener("DOMContentLoaded", initGraficos);

function focusEscolaNoMapa(lat, lng, nome) {
  // Muda para a aba do mapa primeiro
  openTab('mapa');

  const iframe = document.querySelector('#mapa iframe');
  // Aguarda o iframe estar pronto e envia a mensagem
  function enviar() {
    iframe.contentWindow.postMessage(
      { tipo: 'focarEscola', lat: Number(lat), lng: Number(lng), nome: nome },
      '*'
    );
  }
  // Pequeno delay para garantir que a aba já está visível
  setTimeout(enviar, 150);
}

document.addEventListener('click', function(e) {
  const link = e.target.closest('.escola-link');
  if (!link) return;
  e.preventDefault();
  const { lat, lng, nome } = link.dataset;
  if (lat && lng) focusEscolaNoMapa(lat, lng, nome);
});