/* =========================================================
   Home.js - Painel de salas e reserva

   Depende de /App.js (funções de sessão). Se alguma função
   não existir, usa o localStorage como alternativa.
   ========================================================= */

/* ---------- Configurações ---------- */
const PAGINA_LOGIN = "/index.html";
const API_SALAS = "/api/salas";
const API_RESERVAS = "/api/Reservas";
const FUSO_BRASILIA = "-03:00";

/* ---------- Elementos da página ---------- */
const statusEl = document.getElementById("status");
const logoutLink = document.getElementById("logoutLink");
const painelSalas = document.getElementById("painelSalas");

const abaReserva = document.getElementById("abaReserva");
const salaSelecionadaTexto = document.getElementById("salaSelecionadaTexto");
const salaIdInput = document.getElementById("salaIdInput");
const inicioInput = document.getElementById("inicioInput");
const fimInput = document.getElementById("fimInput");
const reservaMensagem = document.getElementById("reservaMensagem");
const reservaForm = document.getElementById("reservaForm");
const fecharAbaBtn = document.getElementById("fecharAbaBtn");
const confirmarReservaBtn = reservaForm.querySelector('button[type="submit"]');

let enviandoReserva = false;
let elementoAntesDoModal = null;

/* =========================================================
   SESSÃO
   ========================================================= */

// Lê o "exp" do JWT (só usado quando o App.js não oferece a validação)
function tokenExpirado(token) {
    try {
        const base64 = token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/");
        const { exp } = JSON.parse(atob(base64));
        return exp ? exp * 1000 <= Date.now() : false;
    } catch {
        return true; // token malformado conta como inválido
    }
}

const sessao = {
    token() {
        if (typeof getValidAuthToken === "function") {
            return getValidAuthToken();
        }
        const token = localStorage.getItem("jwt_token");
        return token && !tokenExpirado(token) ? token : null;
    },

    email() {
        if (typeof getAuthEmail === "function") {
            return getAuthEmail();
        }
        return localStorage.getItem("jwt_user_email") || "";
    },

    limpar() {
        if (typeof clearAuthSession === "function") {
            clearAuthSession();
        } else {
            localStorage.removeItem("jwt_token");
            localStorage.removeItem("jwt_user_email");
        }
    },

    headers(extras = {}) {
        if (typeof buildAuthHeaders === "function") {
            return buildAuthHeaders(extras);
        }
        const token = this.token();
        return token ? { ...extras, Authorization: `Bearer ${token}` } : { ...extras };
    }
};

// Limpa a sessão e envia o usuário para o Index.
// "replace" evita que o botão Voltar retorne para esta página.
function encerrarSessao() {
    sessao.limpar();
    window.location.replace(PAGINA_LOGIN);
}

// Bloqueia o acesso de quem não está logado.
// Enquanto não passa aqui, o <body> fica oculto (classe "auth-pending").
function exigirLogin() {
    if (sessao.token()) {
        document.body.classList.remove("auth-pending");
        return true;
    }
    encerrarSessao();
    return false;
}

/* =========================================================
   MENSAGENS
   ========================================================= */

function aplicarMensagem(elemento, texto, tipo = "") {
    elemento.textContent = texto;
    elemento.classList.toggle("is-error", tipo === "erro");
    elemento.classList.toggle("is-success", tipo === "sucesso");
}

const mostrarStatus = (texto, tipo) => aplicarMensagem(statusEl, texto, tipo);
const mostrarMensagemReserva = (texto, tipo) => aplicarMensagem(reservaMensagem, texto, tipo);

function mostrarUsuarioLogado() {
    const email = sessao.email();
    mostrarStatus(email ? `Logado como ${email}` : "Logado");
}

/* =========================================================
   DATAS
   ========================================================= */

// Date -> valor aceito por <input type="datetime-local">
function paraInputLocal(data) {
    const dois = (n) => String(n).padStart(2, "0");
    return (
        `${data.getFullYear()}-${dois(data.getMonth() + 1)}-${dois(data.getDate())}` +
        `T${dois(data.getHours())}:${dois(data.getMinutes())}`
    );
}

// Sugere a próxima hora cheia, com duração de 1 hora
function definirHorarioPadrao() {
    const inicio = new Date();
    inicio.setHours(inicio.getHours() + 1, 0, 0, 0);
    const fim = new Date(inicio.getTime() + 60 * 60 * 1000);

    inicioInput.value = paraInputLocal(inicio);
    fimInput.value = paraInputLocal(fim);
}

// "2026-12-04T16:30" -> "2026-12-04T16:30:00-03:00"
function toBrasiliaIso(valorLocal) {
    const comSegundos = valorLocal.length === 16 ? `${valorLocal}:00` : valorLocal;
    return `${comSegundos}${FUSO_BRASILIA}`;
}

/* =========================================================
   SALAS
   ========================================================= */

// A API pode devolver as chaves em camelCase ou PascalCase
function normalizarSala(sala) {
    const id = sala.id ?? sala.Id;
    return {
        id,
        nome: sala.nome ?? sala.Nome ?? `Sala ${id}`,
        capacidade: sala.capacidade ?? sala.Capacidade,
        localizacao: sala.localizacao ?? sala.Localizacao,
        recursos: sala.recursos ?? sala.Recursos
    };
}

function criarCardSala(sala) {
    const card = document.createElement("div");

    const titulo = document.createElement("h3");
    titulo.textContent = sala.nome;

    const partes = [`ID: ${sala.id}`];
    if (sala.capacidade !== undefined && sala.capacidade !== null) {
        partes.push(`Capacidade: ${sala.capacidade}`);
    }
    if (sala.localizacao) partes.push(`Localização: ${sala.localizacao}`);
    if (sala.recursos) partes.push(`Recursos: ${sala.recursos}`);

    const detalhes = document.createElement("p");
    detalhes.textContent = partes.join(" | ");

    const botao = document.createElement("button");
    botao.type = "button";
    botao.textContent = "Reservar";
    botao.addEventListener("click", () => abrirAbaReserva(sala));

    card.append(titulo, detalhes, botao);
    return card;
}

async function carregarPainelSalas() {
    painelSalas.textContent = "Carregando salas...";

    try {
        const resp = await fetch(API_SALAS, { headers: sessao.headers() });

        if (resp.status === 401) {
            encerrarSessao();
            return;
        }

        if (!resp.ok) {
            painelSalas.textContent = `Erro ao carregar salas (${resp.status})`;
            return;
        }

        const salas = await resp.json();

        if (!salas.length) {
            painelSalas.textContent = "Nenhuma sala cadastrada.";
            return;
        }

        painelSalas.replaceChildren(
            ...salas.map((sala) => criarCardSala(normalizarSala(sala)))
        );
    } catch {
        painelSalas.textContent = "Não foi possível conectar à API para carregar as salas.";
    }
}

/* =========================================================
   JANELA DE RESERVA
   ========================================================= */

function abrirAbaReserva(sala) {
    elementoAntesDoModal = document.activeElement;

    salaIdInput.value = String(sala.id);
    salaSelecionadaTexto.textContent = `Sala escolhida: ${sala.nome} (ID ${sala.id})`;
    mostrarMensagemReserva("");
    definirHorarioPadrao();

    abaReserva.style.display = "block";
    inicioInput.focus();
}

function fecharAbaReserva() {
    abaReserva.style.display = "none";
    salaIdInput.value = "";
    mostrarMensagemReserva("");

    if (elementoAntesDoModal) {
        elementoAntesDoModal.focus();
        elementoAntesDoModal = null;
    }
}

function abaReservaAberta() {
    return abaReserva.style.display === "block";
}

async function enviarReserva(evento) {
    evento.preventDefault();
    if (enviandoReserva) return;

    if (!sessao.token()) {
        encerrarSessao();
        return;
    }

    const salaId = Number(salaIdInput.value);
    const inicioLocal = inicioInput.value;
    const fimLocal = fimInput.value;

    if (!salaId || !inicioLocal || !fimLocal) {
        mostrarMensagemReserva("Preencha a sala, o início e o fim da reserva.", "erro");
        return;
    }

    // Formato "AAAA-MM-DDTHH:mm": a comparação de texto funciona
    if (fimLocal <= inicioLocal) {
        mostrarMensagemReserva("O fim da reserva deve ser depois do início.", "erro");
        return;
    }

    const payload = {
        salaId,
        inicio: toBrasiliaIso(inicioLocal),
        fim: toBrasiliaIso(fimLocal)
    };

    enviandoReserva = true;
    confirmarReservaBtn.disabled = true;
    confirmarReservaBtn.textContent = "Enviando...";
    mostrarMensagemReserva("");

    try {
        const resp = await fetch(API_RESERVAS, {
            method: "POST",
            headers: sessao.headers({ "Content-Type": "application/json" }),
            body: JSON.stringify(payload)
        });

        if (resp.status === 401) {
            encerrarSessao();
            return;
        }

        if (resp.status === 201) {
            reservaForm.reset();
            fecharAbaReserva();
            mostrarStatus("Reserva confirmada com sucesso!", "sucesso");
            return;
        }

        const corpo = await resp.text();
        mostrarMensagemReserva(`Erro ao reservar (${resp.status}): ${corpo}`, "erro");
    } catch {
        mostrarMensagemReserva("Não foi possível conectar à API para criar a reserva.", "erro");
    } finally {
        enviandoReserva = false;
        confirmarReservaBtn.disabled = false;
        confirmarReservaBtn.textContent = "Confirmar Reserva";
    }
}

/* =========================================================
   INICIALIZAÇÃO
   ========================================================= */

function iniciar() {
    mostrarUsuarioLogado();

    logoutLink.addEventListener("click", (evento) => {
        evento.preventDefault();
        encerrarSessao();
    });

    fecharAbaBtn.addEventListener("click", fecharAbaReserva);

    // Clique fora do card fecha a janela
    abaReserva.addEventListener("click", (evento) => {
        if (evento.target === abaReserva) fecharAbaReserva();
    });

    // Tecla Esc fecha a janela
    document.addEventListener("keydown", (evento) => {
        if (evento.key === "Escape" && abaReservaAberta()) fecharAbaReserva();
    });

    reservaForm.addEventListener("submit", enviarReserva);

    carregarPainelSalas();
}

// Só carrega a página se houver sessão válida
if (exigirLogin()) {
    iniciar();
}

// Voltar/avançar pode restaurar a página do cache do navegador:
// confere o login de novo para não mostrar conteúdo após o logout.
window.addEventListener("pageshow", (evento) => {
    if (evento.persisted) exigirLogin();
});

// Se o usuário sair em outra aba, esta também é bloqueada.
window.addEventListener("storage", exigirLogin);