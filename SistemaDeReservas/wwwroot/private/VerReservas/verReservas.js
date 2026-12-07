/* =========================================================
   verReservas.js - Lista e gerenciamento das reservas

   Depende de /App.js (funções de sessão). Se alguma função
   não existir, usa o localStorage como alternativa.
   ========================================================= */

/* ---------- Configurações ---------- */
const PAGINA_LOGIN = "/index.html";
const API_RESERVAS = "/api/Reservas";
const FUSO_BRASILIA = "-03:00";

// ATENÇÃO: confirme com o back-end se estes são os endpoints reais.
//   Alterar data:  PUT    /api/Reservas/{id}   body: { salaId, inicio, fim }
//   Excluir:       DELETE /api/Reservas/{id}
const urlReserva = (id) => `${API_RESERVAS}/${id}`;

const AVISO_EXCLUSAO = "Clique em \"Confirmar exclusão\" para apagar esta reserva.";

/* ---------- Elementos da página ---------- */
const statusEl = document.getElementById("status");
const logoutLink = document.getElementById("logoutLink");
const listaReservasEl = document.getElementById("listaReservas");

// Janela de gerenciamento (mesmo modelo da Home)
const abaReserva = document.getElementById("abaReserva");
const reservaSelecionadaTexto = document.getElementById("reservaSelecionadaTexto");
const reservaForm = document.getElementById("reservaForm");
const reservaIdInput = document.getElementById("reservaIdInput");
const salaIdInput = document.getElementById("salaIdInput");
const inicioInput = document.getElementById("inicioInput");
const fimInput = document.getElementById("fimInput");
const reservaMensagem = document.getElementById("reservaMensagem");
const salvarBtn = document.getElementById("salvarBtn");
const excluirBtn = document.getElementById("excluirBtn");
const fecharAbaBtn = document.getElementById("fecharAbaBtn");

let processando = false;
let confirmandoExclusao = false;
let temporizadorExclusao = null;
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

// Monta o texto de erro a partir da resposta da API
async function textoDeErro(resp, prefixo) {
    const corpo = (await resp.text()).trim();
    return corpo ? `${prefixo} (${resp.status}): ${corpo}` : `${prefixo} (${resp.status}).`;
}

/* =========================================================
   DATAS
   ========================================================= */

function formatarDataHora(valor) {
    if (!valor) return "—";
    const data = new Date(valor);
    if (Number.isNaN(data.getTime())) return String(valor);
    return data.toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" });
}

// Date -> valor aceito por <input type="datetime-local">
function paraInputLocal(data) {
    const dois = (n) => String(n).padStart(2, "0");
    return (
        `${data.getFullYear()}-${dois(data.getMonth() + 1)}-${dois(data.getDate())}` +
        `T${dois(data.getHours())}:${dois(data.getMinutes())}`
    );
}

// Valor vindo da API -> valor do input (vazio se a data for inválida)
function paraInputValor(valor) {
    const data = new Date(valor);
    return Number.isNaN(data.getTime()) ? "" : paraInputLocal(data);
}

// "2026-12-07T16:30" -> "2026-12-07T16:30:00-03:00"
function toBrasiliaIso(valorLocal) {
    const comSegundos = valorLocal.length === 16 ? `${valorLocal}:00` : valorLocal;
    return `${comSegundos}${FUSO_BRASILIA}`;
}

/* =========================================================
   CARD DE RESERVA
   ========================================================= */

// Cria um elemento já com classe e texto
function criarElemento(tag, classe, texto = "") {
    const elemento = document.createElement(tag);
    if (classe) elemento.className = classe;
    if (texto) elemento.textContent = texto;
    return elemento;
}

// A API pode devolver as chaves em camelCase ou PascalCase
function normalizarReserva(r) {
    const salaId = r.salaId ?? r.SalaId ?? "";

    return {
        id: r.id ?? r.Id ?? "",
        salaId,
        salaNome:
            r.salaNome ?? r.SalaNome ??
            r.sala?.nome ?? r.Sala?.Nome ??
            (salaId ? `Sala ${salaId}` : "Sala não informada"),
        status: r.status ?? r.Status ?? "",
        inicio: r.inicio ?? r.Inicio,
        fim: r.fim ?? r.Fim
    };
}

// Primeira letra maiúscula ("confirmada" -> "Confirmada")
function capitalizar(texto) {
    const t = String(texto);
    return t.charAt(0).toUpperCase() + t.slice(1);
}

// Mesmo padrão dos cards da Home: título (h3), detalhes (p) e botão.
// As classes "info-card", "info-detail", "button-row" e "btn-secondary"
// já existem no style.css.
function criarCardReserva(reserva) {
    const card = criarElemento("article", "info-card");

    card.appendChild(criarElemento("h3", "", reserva.salaNome));

    const linhas = [];
    if (reserva.id) linhas.push(`Reserva #${reserva.id}`);
    linhas.push(`Início: ${formatarDataHora(reserva.inicio)}`);
    linhas.push(`Fim: ${formatarDataHora(reserva.fim)}`);
    if (reserva.status) linhas.push(`Status: ${capitalizar(reserva.status)}`);

    for (const linha of linhas) {
        card.appendChild(criarElemento("p", "info-detail", linha));
    }

    // Sem id não há como alterar/excluir, então não mostra o botão
    if (reserva.id !== "") {
        const acoes = criarElemento("div", "button-row");
        const botao = criarElemento("button", "btn-secondary", "Gerenciar");
        botao.type = "button";
        botao.addEventListener("click", () => abrirAbaGerenciar(reserva));
        acoes.appendChild(botao);
        card.appendChild(acoes);
    }

    return card;
}

/* =========================================================
   CARREGAMENTO DA LISTA
   ========================================================= */

async function carregarReservas() {
    listaReservasEl.textContent = "Carregando suas reservas...";

    try {
        const resp = await fetch(API_RESERVAS, { headers: sessao.headers() });

        if (resp.status === 401) {
            encerrarSessao();
            return;
        }

        if (!resp.ok) {
            listaReservasEl.textContent = await textoDeErro(resp, "Erro ao carregar reservas");
            return;
        }

        const reservas = await resp.json();

        if (!Array.isArray(reservas) || !reservas.length) {
            listaReservasEl.textContent = "Você ainda não possui reservas confirmadas.";
            return;
        }

        listaReservasEl.replaceChildren(
            ...reservas.map((r) => criarCardReserva(normalizarReserva(r)))
        );
    } catch (erro) {
        // O erro real aparece no console (F12) para facilitar a depuração
        console.error("Falha ao carregar reservas:", erro);
        listaReservasEl.textContent = "Erro ao conectar à API.";
    }
}

/* =========================================================
   JANELA DE GERENCIAMENTO
   ========================================================= */

function abrirAbaGerenciar(reserva) {
    elementoAntesDoModal = document.activeElement;

    reservaIdInput.value = String(reserva.id);
    salaIdInput.value = String(reserva.salaId ?? "");
    reservaSelecionadaTexto.textContent = `${reserva.salaNome} (Reserva #${reserva.id})`;
    inicioInput.value = paraInputValor(reserva.inicio);
    fimInput.value = paraInputValor(reserva.fim);

    cancelarConfirmacaoExclusao();
    mostrarMensagemReserva("");

    abaReserva.style.display = "block";
    inicioInput.focus();
}

function fecharAbaGerenciar() {
    cancelarConfirmacaoExclusao();
    abaReserva.style.display = "none";
    reservaIdInput.value = "";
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

function definirProcessando(valor) {
    processando = valor;
    salvarBtn.disabled = valor;
    excluirBtn.disabled = valor;
}

/* ---------- Alterar data ---------- */

async function salvarNovaData(evento) {
    evento.preventDefault();
    if (processando) return;

    cancelarConfirmacaoExclusao();

    if (!sessao.token()) {
        encerrarSessao();
        return;
    }

    const id = reservaIdInput.value;
    const salaId = Number(salaIdInput.value);
    const inicioLocal = inicioInput.value;
    const fimLocal = fimInput.value;

    if (!id || !inicioLocal || !fimLocal) {
        mostrarMensagemReserva("Preencha o novo início e o novo fim.", "erro");
        return;
    }

    // Formato "AAAA-MM-DDTHH:mm": a comparação de texto funciona
    if (fimLocal <= inicioLocal) {
        mostrarMensagemReserva("O fim da reserva deve ser depois do início.", "erro");
        return;
    }

    const payload = {
        salaId: salaId || undefined, // omitido se a API não devolveu a sala
        inicio: toBrasiliaIso(inicioLocal),
        fim: toBrasiliaIso(fimLocal)
    };

    definirProcessando(true);
    salvarBtn.textContent = "Salvando...";
    mostrarMensagemReserva("");

    try {
        const resp = await fetch(urlReserva(id), {
            method: "PUT",
            headers: sessao.headers({ "Content-Type": "application/json" }),
            body: JSON.stringify(payload)
        });

        if (resp.status === 401) {
            encerrarSessao();
            return;
        }

        if (resp.ok) {
            fecharAbaGerenciar();
            mostrarStatus("Data da reserva alterada com sucesso!", "sucesso");
            carregarReservas();
            return;
        }

        mostrarMensagemReserva(await textoDeErro(resp, "Erro ao alterar a reserva"), "erro");
    } catch (erro) {
        console.error("Falha ao alterar reserva:", erro);
        mostrarMensagemReserva("Não foi possível conectar à API para alterar a reserva.", "erro");
    } finally {
        definirProcessando(false);
        salvarBtn.textContent = "Salvar nova data";
    }
}

/* ---------- Excluir (com confirmação em dois cliques) ---------- */

function cancelarConfirmacaoExclusao() {
    clearTimeout(temporizadorExclusao);
    temporizadorExclusao = null;
    confirmandoExclusao = false;
    excluirBtn.textContent = "Excluir reserva";

    if (reservaMensagem.textContent === AVISO_EXCLUSAO) {
        mostrarMensagemReserva("");
    }
}

async function excluirReserva() {
    if (processando) return;

    // 1º clique: pede confirmação (some sozinho depois de 6 segundos)
    if (!confirmandoExclusao) {
        confirmandoExclusao = true;
        excluirBtn.textContent = "Confirmar exclusão";
        mostrarMensagemReserva(AVISO_EXCLUSAO, "erro");
        temporizadorExclusao = setTimeout(cancelarConfirmacaoExclusao, 6000);
        return;
    }

    // 2º clique: exclui de verdade
    clearTimeout(temporizadorExclusao);

    if (!sessao.token()) {
        encerrarSessao();
        return;
    }

    const id = reservaIdInput.value;
    if (!id) return;

    definirProcessando(true);
    excluirBtn.textContent = "Excluindo...";
    mostrarMensagemReserva("");

    try {
        const resp = await fetch(urlReserva(id), {
            method: "DELETE",
            headers: sessao.headers()
        });

        if (resp.status === 401) {
            encerrarSessao();
            return;
        }

        if (resp.ok) {
            fecharAbaGerenciar();
            mostrarStatus("Reserva excluída com sucesso!", "sucesso");
            carregarReservas();
            return;
        }

        confirmandoExclusao = false;
        mostrarMensagemReserva(await textoDeErro(resp, "Erro ao excluir a reserva"), "erro");
    } catch (erro) {
        console.error("Falha ao excluir reserva:", erro);
        confirmandoExclusao = false;
        mostrarMensagemReserva("Não foi possível conectar à API para excluir a reserva.", "erro");
    } finally {
        definirProcessando(false);
        excluirBtn.textContent = "Excluir reserva";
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

    fecharAbaBtn.addEventListener("click", fecharAbaGerenciar);
    excluirBtn.addEventListener("click", excluirReserva);
    reservaForm.addEventListener("submit", salvarNovaData);

    // Clique fora do card fecha a janela
    abaReserva.addEventListener("click", (evento) => {
        if (evento.target === abaReserva) fecharAbaGerenciar();
    });

    // Tecla Esc fecha a janela
    document.addEventListener("keydown", (evento) => {
        if (evento.key === "Escape" && abaReservaAberta()) fecharAbaGerenciar();
    });

    carregarReservas();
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