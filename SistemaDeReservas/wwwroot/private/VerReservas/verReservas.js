const statusEl = document.getElementById("status");
const logoutLink = document.getElementById("logoutLink");
const listaReservasEl = document.getElementById("listaReservas");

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

function montarHeadersAuth(token) {
    if (typeof buildAuthHeaders === "function") {
        return buildAuthHeaders();
    }
    const headers = {};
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

function formatarDataHora(valor) {
    if (!valor) return "";
    const dt = new Date(valor);
    if (Number.isNaN(dt.getTime())) return String(valor);
    return dt.toLocaleString("pt-BR");
}

if (logoutLink) {
    logoutLink.addEventListener("click", (e) => {
        e.preventDefault();
        limparSessaoSegura();
        window.location.href = "/index.html";
    });
}

async function carregarReservas() {
    const token = obterTokenSeguro();
    if (!token) {
        listaReservasEl.textContent = "Faça login para visualizar as reservas.";
        atualizarEstadoLogin("Deslogado");
        return;
    }

    listaReservasEl.textContent = "Carregando reservas...";

    try {
        const resp = await fetch("/api/Reservas", {
            headers: montarHeadersAuth(token)
        });

        if (resp.status === 401) {
            limparSessaoSegura();
            atualizarEstadoLogin("Sessão expirada. Faça login novamente.");
            listaReservasEl.textContent = "Não autorizado.";
            return;
        }

        if (!resp.ok) {
            const erroTexto = await resp.text();
            listaReservasEl.textContent = `Erro ao carregar reservas (${resp.status}): ${erroTexto}`;
            return;
        }

        const reservas = await resp.json();
        listaReservasEl.innerHTML = "";

        if (!Array.isArray(reservas) || !reservas.length) {
            listaReservasEl.textContent = "Nenhuma reserva confirmada encontrada.";
            return;
        }

        for (const r of reservas) {
            const id = r.id ?? r.Id ?? "";
            const salaId = r.salaId ?? r.SalaId ?? "";
            const salaNome = r.salaNome ?? r.SalaNome ?? (salaId ? `Sala ${salaId}` : "");
            const responsavel = r.responsavelNome ?? r.ResponsavelNome ?? r.nomeUsuario ?? r.NomeUsuario ?? "";
            const statusReserva = r.status ?? r.Status ?? "";
            const inicio = formatarDataHora(r.inicio ?? r.Inicio);
            const fim = formatarDataHora(r.fim ?? r.Fim);

            const card = document.createElement("div");

            const titulo = document.createElement("h3");
            titulo.textContent = `Reserva ${id ? `#${id}` : ""} — ${salaNome}`;
            card.appendChild(titulo);

            const detalhes = document.createElement("p");
            const partes = [];
            if (responsavel) partes.push(`Responsável: ${responsavel}`);
            if (inicio) partes.push(`Início: ${inicio}`);
            if (fim) partes.push(`Fim: ${fim}`);
            if (statusReserva) partes.push(`Status: ${statusReserva}`);
            detalhes.textContent = partes.join(" | ");
            card.appendChild(detalhes);

            listaReservasEl.appendChild(card);
        }
    } catch {
        listaReservasEl.textContent = "Erro ao conectar à API.";
    }
}

atualizarEstadoLogin();
carregarReservas();