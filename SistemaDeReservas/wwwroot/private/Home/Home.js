const statusEl = document.getElementById("status");
const logoutLink = document.getElementById("logoutLink");
const painelSalas = document.getElementById("painelSalas");

const abaReserva = document.getElementById("abaReserva");
const salaSelecionadaTexto = document.getElementById("salaSelecionadaTexto");
const salaIdInput = document.getElementById("salaIdInput");
const reservaForm = document.getElementById("reservaForm");
const fecharAbaBtn = document.getElementById("fecharAbaBtn");
const confirmarReservaBtn = reservaForm
  ? reservaForm.querySelector('button[type="submit"]')
  : null;

let enviandoReserva = false;

function obterTokenSeguro() {
  if (typeof getValidAuthToken === "function") {
    return getValidAuthToken();
  }
  return localStorage.getItem("jwt_token");
}

function obterEmailSeguro() {
  if (typeof getAuthEmail === "function") {
    return getAuthEmail();
  }
  return localStorage.getItem("jwt_user_email") || "";
}

function limparSessaoSegura() {
  if (typeof clearAuthSession === "function") {
    clearAuthSession();
  } else {
    localStorage.removeItem("jwt_token");
    localStorage.removeItem("jwt_user_email");
  }
}

function montarHeadersJson(token) {
  if (typeof buildAuthHeaders === "function") {
    return buildAuthHeaders({ "Content-Type": "application/json" });
  }
  const headers = { "Content-Type": "application/json" };
  if (token) {
    headers["Authorization"] = `Bearer ${token}`;
  }
  return headers;
}

function atualizarEstadoLogin(mensagemCustomizada = "") {
  const token = obterTokenSeguro();
  const logado = Boolean(token);

  if (logoutLink) {
    logoutLink.style.display = logado ? "inline" : "none";
  }

  if (mensagemCustomizada) {
    statusEl.textContent = mensagemCustomizada;
    return;
  }

  if (logado) {
    const email = obterEmailSeguro();
    statusEl.textContent = email ? `Logado como ${email}` : "Logado";
  } else {
    statusEl.textContent = "Deslogado";
  }
}

function toBrasiliaIso(localValue) {
  return `${localValue}:00-03:00`;
}

if (logoutLink) {
  logoutLink.addEventListener("click", (e) => {
    e.preventDefault();
    limparSessaoSegura();
    window.location.href = "/index.html";
  });
}

function abrirAbaReserva(sala) {
  const id = sala.id ?? sala.Id;
  const nome = sala.nome ?? sala.Nome ?? `Sala ${id}`;

  salaIdInput.value = String(id);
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
  if (enviandoReserva) return;

  const token = obterTokenSeguro();
  if (!token) {
    atualizarEstadoLogin("Faça login antes de confirmar a reserva.");
    return;
  }

  const salaId = Number(salaIdInput.value);
  const inicioLocal = document.getElementById("inicioInput").value;
  const fimLocal = document.getElementById("fimInput").value;

  if (!salaId || !inicioLocal || !fimLocal) {
    atualizarEstadoLogin("Preencha a sala, o início e o fim da reserva.");
    return;
  }

  const payload = {
    salaId,
    inicio: toBrasiliaIso(inicioLocal),
    fim: toBrasiliaIso(fimLocal)
  };

  enviandoReserva = true;
  if (confirmarReservaBtn) confirmarReservaBtn.disabled = true;
  atualizarEstadoLogin("Enviando reserva...");

  try {
    const resp = await fetch("/api/Reservas", {
      method: "POST",
      headers: montarHeadersJson(token),
      body: JSON.stringify(payload)
    });

    const corpo = await resp.text();

    if (resp.status === 401) {
      limparSessaoSegura();
      atualizarEstadoLogin("Sessão expirada ou inválida. Faça login novamente.");
      return;
    }

    if (resp.status === 201) {
      reservaForm.reset();
      fecharAbaReserva();
      atualizarEstadoLogin("Reserva confirmada com sucesso!");
      return;
    }

    atualizarEstadoLogin(`Erro ao reservar (${resp.status}): ${corpo}`);
  } catch {
    atualizarEstadoLogin("Não foi possível conectar à API para criar a reserva.");
  } finally {
    enviandoReserva = false;
    if (confirmarReservaBtn) confirmarReservaBtn.disabled = false;
  }
});

atualizarEstadoLogin();
carregarPainelSalas();