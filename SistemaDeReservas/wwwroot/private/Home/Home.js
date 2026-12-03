const statusEl = document.getElementById("status");
const painelSalas = document.getElementById("painelSalas");

const abaReserva = document.getElementById("abaReserva");
const salaSelecionadaTexto = document.getElementById("salaSelecionadaTexto");
const salaIdInput = document.getElementById("salaIdInput");
const reservaForm = document.getElementById("reservaForm");
const fecharAbaBtn = document.getElementById("fecharAbaBtn");

function toBrasiliaIso(localValue) {
  return `${localValue}:00-03:00`;
}

function abrirAbaReserva(sala) {
  const id = sala.id ?? sala.Id;
  const nome = sala.nome ?? sala.Nome ?? `Sala ${id}`;

  salaIdInput.value = id;
  salaSelecionadaTexto.textContent = `Sala escolhida: ${nome} (ID ${id})`;
  abaReserva.style.display = "block";
}

function fecharAbaReserva() {
  abaReserva.style.display = "none";
  salaIdInput.value = "";
}

fecharAbaBtn.addEventListener("click", fecharAbaReserva);

async function carregarPainelSalas() {
  const resp = await fetch("/api/salas");
  if (!resp.ok) {
    painelSalas.textContent = `Erro ao carregar salas (${resp.status})`;
    return;
  }

  const salas = await resp.json();
  painelSalas.innerHTML = "";

  if (!salas.length) {
    painelSalas.textContent = "Nenhuma sala cadastrada.";
    return;
  }

  for (const sala of salas) {
    const id = sala.id ?? sala.Id;
    const nome = sala.nome ?? sala.Nome ?? `Sala ${id}`;
    const capacidade = sala.capacidade ?? sala.Capacidade;
    const localizacao = sala.localizacao ?? sala.Localizacao;
    const recursos = sala.recursos ?? sala.Recursos;

    const card = document.createElement("div");

    const titulo = document.createElement("h3");
    titulo.textContent = nome;
    card.appendChild(titulo);

    const detalhes = document.createElement("p");
    const partes = [`ID: ${id}`];
    if (capacidade !== undefined && capacidade !== null) {
      partes.push(`Capacidade: ${capacidade}`);
    }
    if (localizacao) {
      partes.push(`Localização: ${localizacao}`);
    }
    if (recursos) {
      partes.push(`Recursos: ${recursos}`);
    }
    detalhes.textContent = partes.join(" | ");
    card.appendChild(detalhes);

    const botao = document.createElement("button");
    botao.type = "button";
    botao.textContent = "Reservar";
    botao.addEventListener("click", () => abrirAbaReserva(sala));
    card.appendChild(botao);

    painelSalas.appendChild(card);
  }
}

reservaForm.addEventListener("submit", async (e) => {
  e.preventDefault();

  const payload = {
    salaId: Number(salaIdInput.value),
    responsavelNome: document.getElementById("responsavelNome").value.trim(),
    responsavelEmail: document.getElementById("responsavelEmail").value.trim(),
    inicio: toBrasiliaIso(document.getElementById("inicioInput").value),
    fim: toBrasiliaIso(document.getElementById("fimInput").value)
  };

  const resp = await fetch("/api/Reservas", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload)
  });

  const corpo = await resp.text();
  statusEl.textContent = `POST /api/Reservas -> ${resp.status}: ${corpo}`;

  if (resp.status === 201) {
    reservaForm.reset();
    fecharAbaReserva();
  }
});

carregarPainelSalas();