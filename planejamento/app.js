import * as R from "./regras.js";
import * as G from "./agenda.js";
import * as IA from "./ia.js";
const { D, hoje, mais, MESES, DIAS } = R;
const DEMO = ["localhost", "127.0.0.1"].includes(location.hostname) && new URLSearchParams(location.search).has("demo");
const $ = (s, e = document) => e.querySelector(s);
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const fmt = (v) => new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(v || 0);
const num = (v) => (v ? new Intl.NumberFormat("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(v) : "");
const dataBr = (s, o = { day: "numeric", month: "short" }) => D(s).toLocaleDateString("pt-BR", o).replace(/\./g, "");
const quando = (s) => { const n = R.dif(hoje(), s); return n === 0 ? "hoje" : n === 1 ? "amanhã" : n === -1 ? "ontem" : n > 1 && n < 7 ? D(s).toLocaleDateString("pt-BR", { weekday: "long" }) : dataBr(s); };
const cor = (c) => (/^#[0-9a-f]{3,8}$/i.test(c || "") ? c : "#B23E64");
const guarda = { ler: (k, p) => { try { return JSON.parse(localStorage.getItem("plano_" + k)) ?? p; } catch { return p; } }, por: (k, v) => { try { localStorage.setItem("plano_" + k, JSON.stringify(v)); } catch {} } };

const P = {
  hoje: "M3 11.5 12 4l9 7.5M5.5 10v10h13V10", agenda: "M4 5h16v15H4zM4 10h16M9 3v4M15 3v4", habitos: "M20 11a8.5 8.5 0 1 1-5-6.6M8 11.5l3.5 3.5L21 5", dinheiro: "M3 7h17v12H3zM3 7l12-3v3M15 11.5h5v3h-5z", areas: "M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z",
  metas: "M6 21V4M6 5h12l-3 4 3 4H6", trabalho: "M3 8h18v12H3zM9 8V4h6v4M3 13h18", casa: "M3 11.5 12 4l9 7.5M5.5 10v10h13V10M10 20v-6h4v6", compras: "M3 4h3l2 11h10l2-8H7M9 19.5h.01M17 19.5h.01", notas: "M5 3h10l4 4v14H5zM9 10h6M9 14h6", treinos: "M4 9v6M7 6v12M17 6v12M20 9v6M7 12h10", sono: "M20 14A8 8 0 1 1 10 4a7 7 0 0 0 10 10z", estudos: "M3 5h6l3 2 3-2h6v14h-6l-3 2-3-2H3zM12 7v14",
  medidas: "M4 4h16v16H4zM8 9a5.5 5.5 0 0 1 8 0l-2.5 2.5h-3zM12 11l1.5-2.5",
  ia: "M12 3l2.2 6.3L20.5 12l-6.3 2.7L12 21l-2.2-6.3L3.5 12l6.3-2.7z",
  esq: "M15 5l-7 7 7 7", dir: "M9 5l7 7-7 7", x: "M6 6l12 12M18 6L6 18", ok: "M5 12.5l4.5 4.5L19 7.5", mais: "M12 5v14M5 12h14", tarefa: "M4 4h16v16H4zM8 12l3 3 5-6",
};
const ic = (n, t = 22) => `<svg width="${t}" height="${t}" viewBox="0 0 24 24" aria-hidden="true"><path d="${P[n]}"/></svg>`;
const AREAS = { pessoal: "Pessoal", trabalho: "Trabalho", casa: "Casa", estudos: "Estudos" };
const CORES = ["#C4476E", "#3676B8", "#0A7C6A", "#C08A1C", "#6A5AAE", "#B85C38"];
const COMODOS = ["Cozinha", "Quarto", "Banheiro", "Sala", "Lavanderia", "Área externa", "Geral"];

// ── Estado ──
const S = { user: undefined, fin: null, plano: null, erroFin: "", erroPlano: "", pend: {}, tab: "hoje", tela: "", id: "", dia: hoje(), visao: "semana", casa: "casa", busca: "", ge: guarda.ler("agenda", null), token: null, sinc: false, finPronto: false, erroTelas: false };
let B, parar;
const app = $("#app"), folha = $("#folha");
const m = (k) => S.plano?.[k] || {};
const lista = (k) => Object.entries(m(k)).map(([id, v]) => ({ id, ...v }));

const avisar = (txt, acao, fn) => {
  const a = $("#aviso"); clearTimeout(avisar.t);
  a.innerHTML = `<div>${esc(txt)}${acao ? `<button>${esc(acao)}</button>` : "<span></span>"}</div>`;
  if (acao) $("button", a).onclick = () => { a.innerHTML = ""; fn(); };
  avisar.t = setTimeout(() => (a.innerHTML = ""), acao ? 7000 : 4000);
};
// As gravações aparecem na tela na hora; se o banco recusar, a tela volta sozinha e o app avisa
const gravar = (p) => p.catch((e) => { console.error(e); avisar(e.code === "permission-denied" ? "Não foi salvo: falta liberar no banco de dados." : "Não foi salvo. Tente de novo."); });
const plano = (mud) => gravar(B.gravarPlano(mud));
const item = (k, id, v) => plano({ [k]: { [id]: v } });

// Noites e treinos que chegaram do relógio. O que foi digitado à mão nunca é trocado
const receberRelogio = () => {
  if (!S.plano || !S.entrada?.length) return;
  const l = S.entrada.map((x) => ({ ...x, tipo: x.id.split("-")[0], ds: x.id.slice(-10) })).sort((a, b) => a.ds.localeCompare(b.ds)), em = new Date().toTimeString().slice(0, 5), mud = {};
  // Mapa vazio no Firestore substituiria tudo o que já existe: cada parte só vai quando tem algo
  const por = (k, id, v) => { (mud[k] ||= {})[id] = { ...mud[k][id], ...v }; };
  S.entrada = [];
  for (const { tipo, ds, noite } of l) {
    if (tipo === "sono") {
      const n = R.lerNoite(noite, ds), x = m("sono")[ds];
      if (n && (!x || x.auto)) por("sono", ds, n);
      mud.relogio = { dia: ds, em, leu: !!n };
    } else if (tipo === "treino") {
      const t = R.treinoDoDia(lista("treinos"), ds);
      if (t.id) por("treinos", t.id, { feitos: { ...mud.treinos?.[t.id]?.feitos, [ds]: true } });
      if (t.qual) (mud.treinoQual ||= {})[ds] = true;
      lista("habitos").filter((h) => h.relogio).forEach((h) => por("habitos", h.id, { marcas: { ...mud.habitos?.[h.id]?.marcas, [ds]: true } }));
      mud.relogioTreino = { dia: ds, em };
    }
  }
  // Só apaga da caixa de entrada depois que estiver salvo na nuvem
  gravar(B.gravarPlano(mud).then(() => Promise.all(l.map((x) => B.apagarEntrada(x.id)))));
};

// ── Peças ──
const estado = () => { const p = S.pend.fin || S.pend.plano; return !navigator.onLine ? '<span class="estado ruim">Sem internet</span>' : p ? '<span class="estado">Salvando</span>' : ""; };
const topo = (t, sub, volta) => `<header class="topo">${volta ? `<button class="ic" data-a="voltar" aria-label="Voltar">${ic("esq")}</button>` : ""}<h1>${esc(t)}${sub ? `<small class="muted">${esc(sub)}</small>` : ""}</h1>${estado()}</header>`;
const semRegra = () => S.erroPlano ? `<p class="faixa ruim" role="alert">${S.erroPlano === "permission-denied" ? "Falta liberar o planejamento no banco de dados. Veja o passo 1 do passo a passo." : "Não consegui carregar seu planejamento. Confira a internet e abra de novo."}</p>` : "";
const mk = (on, a, dados, nome, q) => `<button class="mk${q ? " q" : ""}" data-a="${a}" ${dados} aria-pressed="${!!on}" aria-label="${esc((on ? "Desmarcar " : "Concluir ") + nome)}"><i>${ic("ok", 15)}</i></button>`;
const linha = ({ id, t, ds }, { data, area = true, semMeta, semComodo } = {}) => {
  const ok = R.feita(t, ds), meta = !semMeta && t.metaId && m("metas")[t.metaId], info = [];
  if (data) info.push(!ds ? "sem data" : ds < hoje() && !ok ? `<span class="neg">${esc(quando(ds))}</span>` : esc(quando(ds)));
  if (t.fim) info.push(`até ${esc(t.fim)}`);
  if (area && t.area !== "pessoal" && AREAS[t.area]) info.push(`<em>${AREAS[t.area]}</em>`);
  if (t.area === "casa" && t.comodo && !semComodo) info.push(esc(t.comodo));
  if (meta) info.push(`Meta: ${esc(meta.titulo)}`);
  if (R.repete(t)) info.push({ dia: "todo dia", semana: (t.dias || []).map((d) => DIAS[d]).join(", "), mes: `todo dia ${+t.data.slice(8)}` }[t.repete]);
  return `<div class="linha${ok ? " feita" : ""}" style="--c:var(--${AREAS[t.area] ? t.area : "pessoal"})">${mk(ok, "marcar", `data-id="${id}" data-ds="${ds || ""}"`, t.titulo)}<button class="tx" data-a="tarefa" data-id="${id}" data-ds="${ds || ""}"><b>${t.imp ? '<span class="imp" title="Importante">! </span>' : ""}${esc(t.titulo)}</b>${info.length ? `<small>${info.map((x) => `<span>${x}</span>`).join("")}</small>` : ""}</button>${t.hora ? `<span class="hr num">${esc(t.hora)}</span>` : ""}</div>`;
};
const linhaG = (e) => `<div class="linha" style="--c:var(--google)"><span class="ponto"></span><div class="tx"><b>${esc(e.titulo)}</b><small>${e.fim ? `<span>até ${esc(e.fim)}</span>` : e.hora ? "" : "<span>dia todo</span>"}<em>Google Agenda</em></small></div>${e.hora ? `<span class="hr num">${esc(e.hora)}</span>` : ""}</div>`;
const doDiaTudo = (ds) => [
  ...R.doDia(m("tarefas"), ds).map((x) => ({ h: x.t.hora || "99", html: linha(x), ok: R.feita(x.t, ds) })),
  ...(S.ge?.eventos || []).filter((e) => e.ds === ds).map((e) => ({ h: e.hora || "00", html: linhaG(e) })),
].sort((x, y) => x.h.localeCompare(y.h));
const card = (t, corpo, dir = "") => `<section class="card">${t ? `<div class="cab"><h2>${t}</h2>${dir}</div>` : ""}${corpo}</section>`;
const link = (t, a, d = "") => `<button class="link" data-a="${a}" ${d}>${t}</button>`;
const novoBt = (t, a, d = "") => `<button class="btn fraco cheio" data-a="${a}" ${d}>${ic("mais", 18)}${t}</button>`;
const vazio = (t) => `<p class="vazio">${t}</p>`;
const barra = (p, c) => `<div class="barra"><i style="width:${Math.min(100, Math.max(0, p))}%;--c:var(--${c})"></i></div>`;
const ordData = (a, b) => (a.ds || "9").localeCompare(b.ds || "9") || (b.t.imp ? 1 : 0) - (a.t.imp ? 1 : 0);
const todas = (f = () => true) => Object.entries(m("tarefas")).filter(([, t]) => f(t)).map(([id, t]) => ({ id, t }));
const abertas = (f) => todas(f).map((x) => ({ ...x, ds: R.atraso(x.t) || R.proxima(x.t) })).filter((x) => x.ds !== null).sort(ordData);
const adicionar = (k, ph) => `<form class="addl" data-f="${k}"><input id="add-${k}" name="t" placeholder="${ph}" aria-label="${ph}" autocomplete="off" enterkeyhint="done"/><button class="btn" aria-label="Adicionar">${ic("mais", 18)}</button></form>`;
const horas = (x) => { const q = Math.round(x * 60); return `${Math.floor(q / 60)}h${String(q % 60).padStart(2, "0")}`; };

const limite = (r) => { const f = r.despesa.prev - r.despesa.real; return f < 0 ? `Passou ${fmt(-f)} do limite do orçamento` : `Falta ${fmt(f)} para o limite do orçamento`; };

// ── Telas ──
const T = {};
// Bioimpedância: [campo, nome, unidade, casas, mínimo e máximo aceitos]
const MED = [["peso", "Peso", "kg", 1, 20, 300], ["gordura", "Gordura corporal", "%", 1, 2, 75], ["magra", "Massa magra", "kg", 1, 10, 200], ["musculo", "Massa muscular", "kg", 1, 5, 150], ["agua", "Água corporal", "%", 1, 20, 85], ["visceral", "Gordura visceral", "nível", 0, 0.5, 60], ["osso", "Massa óssea", "kg", 1, 0.5, 10], ["imc", "IMC", "", 1, 10, 80], ["tmb", "Metabolismo basal", "kcal", 0, 500, 5000], ["idade", "Idade metabólica", "anos", 0, 5, 120]];
const medV = (k, v, un = 1) => { const [, , u, c] = MED.find((x) => x[0] === k); return v.toLocaleString("pt-BR", { minimumFractionDigits: c, maximumFractionDigits: Math.max(c, 2) }) + (un && u ? (u === "%" ? "%" : ` ${u}`) : ""); };
const medDif = (k, x, y) => { if (x == null || y == null) return "–"; const d = Math.round((y - x) * 100) / 100; return d ? (d > 0 ? "+" : "−") + medV(k, Math.abs(d)).replace("%", Math.abs(d) === 1 ? " ponto" : " pontos") : "igual"; };
const comAno = (ds) => dataBr(ds, { day: "numeric", month: "short", year: "numeric" });
const qualTreino = () => {
  const h = hoje(), ts = lista("treinos");
  return Object.keys(m("treinoQual")).filter((d) => d <= h && d >= mais(h, -6)).sort().map((d) => { const l = ts.filter((t) => !t.feitos?.[d]); return l.length ? card(`Você treinou ${esc(quando(d))}. Qual foi?`, `<div class="btns">${l.map((t) => `<button class="btn fraco" data-a="foiEste" data-id="${t.id}" data-ds="${d}">${esc(t.nome)}</button>`).join("")}</div>`, link("Nenhum destes", "foiEste", `data-ds="${d}"`)) : ""; }).join("");
};
T.hoje = () => {
  const h = hoje(), hs = lista("habitos").filter((x) => R.habitoHoje(x, h)), dia = doDiaTudo(h);
  const atr = todas().map((x) => ({ ...x, ds: R.atraso(x.t, h) })).filter((x) => x.ds).sort(ordData);
  const sem = todas((t) => !t.data && !R.repete(t) && !t.metaId && (!t.feita || t.feitaEm === h)).map((x) => ({ ...x, ds: "" }));
  const antigas = todas((t) => !R.repete(t) && t.feita && t.feitaEm === h && t.data && t.data < h).map((x) => linha({ ...x, ds: x.t.data }));
  const tot = dia.filter((x) => x.ok !== undefined).length + antigas.length, fz = dia.filter((x) => x.ok).length + antigas.length;
  const tr = lista("treinos").filter((t) => (t.dias || []).includes(R.dow(h)));
  let din = "";
  if (S.fin) {
    const c = R.ciclo(h), r = R.resumo(S.fin, c), l = R.livre(r, R.saldo(S.fin)), ate = dataBr(R.fimCiclo(c));
    const d = r.despesa, at = +h.slice(0, 4) * 12 + +h.slice(5, 7) - 1, ft = (S.fin.fatura || []).filter((e) => e.ano_fatura * 12 + e.mes_fatura === at).reduce((s, e) => s + Math.abs(e.valor), 0);
    din = card("Financeiro do mês", (d.prev ? `<p class="${l.livre < 0 ? "neg" : ""}"><b class="num" style="font-size:26px">${fmt(Math.abs(l.livre))}</b> ${l.livre < 0 ? `vai faltar até ${ate}` : "livre de verdade"}</p><small>${l.livre > 0 ? `Para gastos fora do plano, até ${ate}. ` : ""}${limite(r)}.</small><div style="margin-top:10px">${barra(d.real / d.prev * 100, d.real > d.prev ? "bad" : "desp")}</div>` : '<p class="muted">Este mês ainda não tem previsto preenchido.</p>')
      + `<div class="tres"><div><small>Gastou</small><b class="num">${fmt(d.real)}</b></div><div><small>Na conta</small><b class="num">${fmt(l.sal)}</b></div><div><small>Fatura de ${MESES[at % 12].slice(0, 3).toLowerCase()}</small><b class="num">${fmt(ft)}</b></div></div>`
      + `<div class="acoes">${link(d.prev ? "Ver detalhes" : "Planejar o mês", "fin", d.prev ? 'data-v="inicio"' : 'data-v="mensal" data-x="planejar"')}${r.semCat ? link(`${r.semCat} sem categoria`, "fin", 'data-v="extrato" data-x="semcat"') : ""}</div>`);
  }
  return topo(D(h).toLocaleDateString("pt-BR", { weekday: "long" }).replace(/^./, (x) => x.toUpperCase()), D(h).toLocaleDateString("pt-BR", { day: "numeric", month: "long" }) + (tot ? `, ${fz} de ${tot} feitas` : "")) + semRegra()
    + (R.dow(h) < 2 ? `<button class="faixa" data-a="semAnda" data-ds="${R.dow(h) ? mais(h, -7) : R.segunda(h)}"><b>${R.dow(h) ? "Como foi a semana passada" : "Como foi sua semana"}</b><span>Ver resumo</span></button>` : "")
    + (atr.length ? card(`Ficou para trás (${atr.length})`, atr.map((x) => linha(x, { data: 1 })).join(""), atr.some((x) => !R.repete(x.t)) ? link("Passar para hoje", "passar") : "") : "")
    + card("Hoje", dia.map((x) => x.html).join("") + antigas.join("") || vazio("Nada marcado para hoje."), link("Adicionar", "nova", `data-ds="${h}"`))
    + (hs.length ? card("Hábitos", `<div class="habs">${hs.map((x) => `<button class="hab" style="--c:${cor(x.cor)}" data-a="habito" data-id="${x.id}" data-ds="${h}" aria-pressed="${!!x.marcas?.[h]}"><i>${ic("ok", 14)}</i>${esc(x.nome)}</button>`).join("")}</div>`, link("Ver todos", "tab", 'data-v="habitos"')) : lista("habitos").length ? "" : card("Hábitos", vazio("Escolha o que você quer manter todo dia.") + link("Criar hábito", "novoHabito")))
    + qualTreino() + (tr.length ? card("Treino de hoje", tr.map((t) => `<div class="linha${t.feitos?.[h] ? " feita" : ""}" style="--c:var(--desp)">${mk(t.feitos?.[h], "treinei", `data-id="${t.id}" data-ds="${h}"`, t.nome)}<button class="tx" data-a="tela" data-v="treinos"><b>${esc(t.nome)}</b></button></div>`).join("")) : "")
    + din
    + (sem.length ? card("Sem data", sem.map((x) => linha(x)).join("")) : "")
    + (m("sono")[h] || S.erroPlano ? "" : `<button class="faixa" data-a="sono" data-ds="${h}"><span>Como você dormiu?</span><b style="color:var(--accent)">Registrar</b></button>`);
};
T.agenda = () => {
  const h = hoje(), sem = S.visao === "semana", mes1 = S.dia.slice(0, 8) + "01", ini = R.segunda(sem ? S.dia : mes1);
  const pts = (d) => { const c = new Set(R.doDia(m("tarefas"), d).filter((x) => x.t.repete !== "dia").map((x) => (AREAS[x.t.area] ? x.t.area : "pessoal"))); if ((S.ge?.eventos || []).some((e) => e.ds === d)) c.add("google"); return `<u>${[...c].slice(0, 4).map((x) => `<i style="--c:var(--${x})"></i>`).join("")}</u>`; };
  const n = sem ? 7 : Math.ceil((R.dif(ini, mes1) + new Date(+S.dia.slice(0, 4), +S.dia.slice(5, 7), 0).getDate()) / 7) * 7;
  const dias = Array.from({ length: n }, (_, i) => mais(ini, i));
  const bloco = (d) => card(`${d === h ? "Hoje, " : ""}${esc(D(d).toLocaleDateString("pt-BR", { weekday: "long", day: "numeric" }))}`, doDiaTudo(d).map((x) => x.html).join("") || '<p class="muted">Livre</p>', link("Adicionar", "nova", `data-ds="${d}"`));
  // No computador a semana vira sete colunas (.col); no celular segue em lista, a partir do dia escolhido
  const coluna = (d) => `<section class="card col${d === h ? " hj" : ""}${d < S.dia ? " antes" : ""}"><div class="cab"><h2>${d === h ? "Hoje, " : ""}${esc(D(d).toLocaleDateString("pt-BR", { weekday: "long", day: "numeric" }))}</h2>${link("Adicionar", "nova", `data-ds="${d}"`)}</div><div class="cd" aria-hidden="true"><span>${DIAS[R.dow(d)]}</span><b>${+d.slice(8)}</b></div>${doDiaTudo(d).map((x) => x.html).join("") || '<p class="muted livre">Livre</p>'}<button class="cmais" data-a="nova" data-ds="${d}" aria-label="Adicionar em ${esc(D(d).toLocaleDateString("pt-BR", { weekday: "long", day: "numeric" }))}">${ic("mais", 18)}</button></section>`;
  const p = G.pendentes(S.plano || {});
  return topo("Agenda") + semRegra() + '<div class="ag-l">'
    + `<div class="seg">${[["semana", "Semana"], ["mes", "Mês"]].map(([v, t]) => `<button data-a="visao" data-v="${v}" aria-pressed="${S.visao === v}">${t}</button>`).join("")}</div>`
    + `<section class="card" style="padding:10px"><div class="passo"><button class="ic" data-a="anda" data-n="-1" aria-label="Anterior">${ic("esq")}</button><b>${sem ? `<span class="so-larga">${dataBr(dias[0])} a ${dataBr(dias[6], { day: "numeric", month: "short", year: "numeric" })}</span>` : ""}<span class="${sem ? "so-estreita" : ""}">${MESES[+S.dia.slice(5, 7) - 1]} ${S.dia.slice(0, 4)}</span></b><button class="ic" data-a="anda" data-n="1" aria-label="Próximo">${ic("dir")}</button></div>
    <div class="sem">${[1, 2, 3, 4, 5, 6, 0].map((d) => `<span>${DIAS[d]}</span>`).join("")}${dias.map((d) => `<button data-a="dia" data-ds="${d}" class="${d === h ? "hoje" : ""}${!sem && d.slice(0, 7) !== S.dia.slice(0, 7) ? " fora" : ""}" aria-pressed="${d === S.dia}" aria-label="${esc(D(d).toLocaleDateString("pt-BR", { weekday: "long", day: "numeric", month: "long" }))}">${+d.slice(8)}${pts(d)}</button>`).join("")}</div>${S.dia !== h ? `<div style="text-align:center">${link("Voltar para hoje", "dia", `data-ds="${h}"`)}</div>` : ""}</section>`
    + '<div class="ag-g">' + card("Google Agenda", `<p class="muted">${S.ge ? `Atualizada ${esc(new Date(S.ge.em).toLocaleString("pt-BR", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }))}.` : "Conecte para ver seus compromissos do Google aqui e receber os avisos no iPhone."}${p ? ` ${p} ${p > 1 ? "alterações esperam" : "alteração espera"} para ir ao Google.` : ""}</p><div class="btns" style="margin-top:12px"><button class="btn fraco" data-a="google" ${S.sinc ? "disabled" : ""}>${S.sinc ? "Atualizando…" : S.ge ? "Atualizar agora" : "Conectar Google Agenda"}</button></div>`) + '</div></div><div class="ag-d">' + (sem ? dias.map(coluna) : [bloco(S.dia)]).join("") + "</div>";
};
T.habitos = () => {
  const h = hoje(), hs = lista("habitos").sort((a, b) => a.id.localeCompare(b.id));
  return topo("Hábitos", "Últimos 30 dias") + semRegra() + (hs.map((x) => {
    const c = R.constancia(x, h), v = R.habitoHoje(x, h);
    return `<section class="card hcard" style="--c:${cor(x.cor)}"><div class="cab"><b>${esc(x.nome)}</b>${c.pct === null ? "" : `<span class="pct num">${c.pct}%</span>`}</div><div class="bol" role="img" aria-label="${c.pct ?? 0}% nos últimos 30 dias">${Array.from({ length: 30 }, (_, i) => mais(h, i - 29)).map((d) => `<i class="${x.marcas?.[d] ? "on" : R.habitoHoje(x, d) ? "" : "off"}${d === h ? " hj" : ""}"></i>`).join("")}</div>
    <div class="cab" style="margin:0"><small>${c.seguidos ? `${c.seguidos} ${c.seguidos > 1 ? "dias seguidos" : "dia seguido"}` : v ? "Comece hoje" : "Hoje é folga"}</small>${link("Ajustar", "verHabito", `data-id="${x.id}"`)}</div>${v ? `<button class="hab" style="width:100%;margin-top:6px" data-a="habito" data-id="${x.id}" data-ds="${h}" aria-pressed="${!!x.marcas?.[h]}"><i>${ic("ok", 14)}</i>${x.marcas?.[h] ? "Feito hoje" : "Marcar hoje"}</button>` : ""}</section>`;
  }).join("") || card("", vazio("Treino, água, leitura: crie um hábito e marque cada dia."))) + novoBt("Novo hábito", "novoHabito");
};
// As telas do dinheiro (financeiro.jsx) ficam em uma área isolada da página e continuam abertas ao trocar de aba
const FIN = $("#fin");
const script = (o) => new Promise((ok, no) => { const s = Object.assign(document.createElement("script"), o); if (o.src) { s.onload = ok; s.onerror = () => { s.remove(); no(new Error("Falhou: " + o.src)); }; } document.head.append(s); if (!o.src) ok(); });
const buscar = async (u) => { const r = await fetch(u); if (!r.ok) throw new Error(`${u}: ${r.status}`); return r.text(); };
const CDN = "https://cdnjs.cloudflare.com/ajax/libs/";
// Traduzir o JSX é pesado: o resultado fica guardado no aparelho até o arquivo mudar
const traduzir = async (jsx) => {
  let h = 5381; for (let i = 0; i < jsx.length; i++) h = (Math.imul(h, 33) ^ jsx.charCodeAt(i)) >>> 0;
  const k = `financeiro-${h}-${jsx.length}.js`, c = window.caches && await caches.open("financeiro-pronto").catch(() => null), tem = c && await c.match(k);
  if (tem) return tem.text();
  if (!window.Babel) await script({ src: CDN + "babel-standalone/7.23.2/babel.min.js" });
  const js = window.Babel.transform(jsx, { presets: ["react"] }).code;
  if (c) try { for (const x of await c.keys()) await c.delete(x); await c.put(k, new Response(js)); } catch {}
  return js;
};
const abrirFin = () => (abrirFin.p ||= (async () => {
  const [css, jsx] = await Promise.all([buscar("financeiro.css"), buscar("financeiro.jsx")]);
  if (!window.React) await script({ src: CDN + "react/18.2.0/umd/react.production.min.js" });
  if (!window.ReactDOM) await script({ src: CDN + "react-dom/18.2.0/umd/react-dom.production.min.js" });
  const js = await traduzir(jsx), sr = FIN.shadowRoot || FIN.attachShadow({ mode: "open" });
  sr.innerHTML = `<style>${css}</style><div></div>`;
  Object.assign(window, { _finRaiz: sr.lastChild, _finUser: S.user, _fbLoad: B.fin.ler, _fbSync: B.fin.juntar, _fbWatch: B.fin.ouvir, _fbSair: () => Q.sair(), _fbReady: true });
  await script({ textContent: `(()=>{${js}\n})()` });
  S.finPronto = true; desenhar();
})().catch((e) => { console.error(e); abrirFin.p = null; S.erroTelas = true; desenhar(); }));
T.dinheiro = () => S.finPronto ? "" : topo("Financeiro") + (S.erroTelas ? '<p class="faixa ruim" role="alert">Não consegui abrir as telas do financeiro. Confira a internet.</p><button class="btn" data-a="tab" data-v="dinheiro">Tentar de novo</button>' : '<p class="muted">Abrindo suas contas…</p>');
T.semana = () => {
  const h = hoje(), at = R.segunda(h), ini = S.sem && S.sem <= at ? S.sem : at, n = ini === at ? R.dif(ini, h) + 1 : 7;
  const x = R.semana(S.plano || {}, S.fin, ini, n), y = R.semana(S.plano || {}, S.fin, mais(ini, -7), n), tot = x.feitas + x.abertas.length;
  const bl = (nome, v, sub, ant) => `<div><small>${nome}</small><b class="num">${v}</b>${sub ? `<small>${sub}</small>` : ""}<small>Antes: ${ant}</small></div>`;
  const prox = mais(ini, 7), verProx = prox >= at, evento = (d) => (S.ge?.eventos || []).filter((e) => e.ds === d).map((e) => ({ h: e.hora || "00", html: linhaG(e) }));
  const doProx = verProx ? Array.from({ length: 7 }, (_, i) => mais(prox, i)).map((d) => ({ d, l: [...R.doDia(m("tarefas"), d).filter((z) => z.t.repete !== "dia").map((z) => ({ h: z.t.hora || "99", html: linha(z) })), ...evento(d)].sort((p, q) => p.h.localeCompare(q.h)) })).filter((z) => z.l.length) : [];
  const g = x.gastos, mx = g ? Math.max(1, ...g.lista.map((z) => z.v)) : 1;
  return topo("Resumo da semana", "", 1) + semRegra()
    + `<div class="passo"><button class="ic" data-a="semAnda" data-ds="${mais(ini, -7)}" aria-label="Semana anterior">${ic("esq")}</button><span style="text-align:center"><b>${dataBr(ini)} a ${dataBr(mais(ini, 6))}</b><br><small>${ini === at ? "Esta semana" : ini === mais(at, -7) ? "Semana passada" : ini.slice(0, 4)}</small></span><button class="ic" data-a="semAnda" data-ds="${prox}" aria-label="Próxima semana" ${prox > at ? 'disabled style="opacity:.3"' : ""}>${ic("dir")}</button></div>`
    + card("Em números", `<div class="nums">${bl("Tarefas feitas", x.feitas, tot ? `de ${tot}` : "", y.feitas)}${bl("Hábitos", x.pct === null ? "–" : x.pct + "%", x.pct === null ? "sem marcação" : "cumpridos", y.pct === null ? "–" : y.pct + "%")}${bl("Treinos", x.treinos.length, "", y.treinos.length)}${bl("Sono por noite", x.sono === null ? "–" : horas(x.sono), x.sono === null ? "sem registro" : `${x.noites} ${x.noites > 1 ? "noites" : "noite"}${x.nota ? `, nota ${x.nota.toFixed(1).replace(".", ",")}` : ""}`, y.sono === null ? "–" : horas(y.sono))}${g ? bl("Gastos", fmt(g.total), "", fmt(y.gastos.total)) : ""}</div><small>${n < 7 ? `"Antes" é a semana anterior até o mesmo dia (${DIAS[R.dow(h)]}).` : '"Antes" é a semana anterior.'}</small>`)
    + (x.abertas.length ? card(`${ini === at ? "Ainda em aberto" : "Não ficou pronto"} (${x.abertas.length})`, x.abertas.map((z) => linha(z, { data: 1 })).join(""), todas().some((z) => !R.repete(z.t) && R.atraso(z.t)) ? link("Passar para hoje", "passar") : "") : tot ? card("Tarefas", vazio("Tudo feito nesta semana.")) : "")
    + (x.habitos.length ? card("Hábitos", x.habitos.map((z) => `<div class="cat"><b>${esc(z.nome)}</b><span class="num">${z.fez} de ${z.tem}</span><div class="barra"><i style="width:${z.fez / z.tem * 100}%;--c:${cor(z.cor)}"></i></div></div>`).join(""), link("Ver hábitos", "tab", 'data-v="habitos"')) : "")
    + (x.treinos.length ? card("Treinos", x.treinos.map((z) => `<p>${esc(z.nome)} <span class="muted">${esc(D(z.d).toLocaleDateString("pt-BR", { weekday: "long" }))}</span></p>`).join("")) : "")
    + (g ? card("Gastos", (g.lista.length ? g.lista.map((z) => `<div class="cat"><b>${esc(z.nome)}</b><span class="num">${fmt(z.v)}</span>${z.v > 0 ? barra(z.v / mx * 100, "desp") : ""}</div>`).join("") : vazio("Nenhum gasto lançado nesta semana.")) + "<small>Conta e compras no cartão, pela data da compra. Parcelada entra só com a primeira parcela. Pagamento de fatura, transferência e investimento ficam de fora.</small>", link("Ver extrato", "fin", 'data-v="extrato"')) : "")
    + (verProx ? card(prox > at ? "Semana que vem" : "Esta semana", doProx.map((z) => `<h3 class="dsem">${esc(D(z.d).toLocaleDateString("pt-BR", { weekday: "long", day: "numeric" }))}</h3>${z.l.map((q) => q.html).join("")}`).join("") || vazio("Nada marcado ainda."), link("Adicionar", "nova", `data-ds="${prox > h ? prox : h}"`)) : "");
};
T.areas = () => {
  if (S.tela) return T[S.tela]();
  const n = (x, s, p) => (x ? `${x} ${x > 1 ? p : s}` : ""), h = hoje(), s7 = R.segunda(h);
  const l = [
    ["metas", "Metas de 2027", n(lista("metas").filter((x) => !x.feita).length, "em andamento", "em andamento") || "Seus planos do ano", "accent"],
    ["trabalho", "Trabalho", n(abertas((t) => t.area === "trabalho").length, "tarefa aberta", "tarefas abertas") || "Tarefas e rotinas do mês", "trabalho"],
    ["casa", "Casa e compras", n(lista("compras").filter((x) => !x.ok).length, "item para comprar", "itens para comprar") || "Cuidados e listas", "casa"],
    ["notas", "Notas", n(lista("notas").length, "nota", "notas") || "Tire da cabeça", "inv"],
    ["treinos", "Treinos", n(lista("treinos").reduce((a, t) => a + Object.entries(t.feitos || {}).filter(([d, v]) => v && d >= s7).length, 0), "nesta semana", "nesta semana") || "Treinos da semana", "desp"],
    ["sono", "Sono", m("sono")[h] ? `${horas(R.horasSono(m("sono")[h]))} hoje` : "Registre a noite", "estudos"],
    ["medidas", "Medidas", ((d) => (d ? `${medV("peso", m("medidas")[d].peso)} em ${dataBr(d)}` : "Peso e bioimpedância"))(Object.keys(m("medidas")).filter((d) => m("medidas")[d].peso != null).sort().pop()), "accent"],
    ["estudos", "Estudos", n(lista("estudos").filter((x) => x.feito < x.total).length, "em andamento", "em andamento") || "Cursos e leituras", "estudos"],
  ];
  return topo("Áreas") + semRegra() + `<button class="faixa" data-a="semAnda" data-ds="${s7}"><b>Resumo da semana</b><span>Ver como foi</span></button>` + `<div class="areas">${l.map(([v, t, s, c]) => `<button data-a="tela" data-v="${v}" style="--c:var(--${c})">${ic(v, 26)}<b>${t}</b><small>${esc(s)}</small></button>`).join("")}</div><section class="card"><p class="muted">Você entrou como ${esc(S.user?.email)}</p><div class="acoes">${link("Baixar cópia do planejamento", "copia")}${link("Sair", "sair")}</div></section>`;
};
T.metas = () => {
  if (S.id && m("metas")[S.id]) return T.meta();
  const ms = lista("metas").sort((a, b) => !!a.feita - !!b.feita || (a.prazo || "9").localeCompare(b.prazo || "9"));
  return topo("Metas de 2027", "", 1) + (ms.map((x) => {
    const p = todas((t) => t.metaId === x.id && !R.repete(t)), f = p.filter((y) => y.t.feita).length;
    return `<section class="card" style="padding:4px 16px"><button class="cat" data-a="abrirMeta" data-id="${x.id}"><b>${esc(x.titulo)}</b><span class="num muted">${x.feita ? "concluída" : p.length ? `${f} de ${p.length}` : ""}</span><small>${x.prazo ? `até ${dataBr(x.prazo, { day: "numeric", month: "short", year: "numeric" })}` : "sem prazo"}${p.length ? "" : ", sem passos ainda"}</small>${p.length ? barra(f / p.length * 100, "accent") : ""}</button></section>`;
  }).join("") || card("", vazio("Escreva o que você quer para 2027 e divida em passos pequenos. Cada passo com data aparece na sua agenda."))) + novoBt("Nova meta", "novaMeta");
};
T.meta = () => {
  const x = m("metas")[S.id], p = todas((t) => t.metaId === S.id).map((y) => ({ ...y, ds: R.repete(y.t) ? R.proxima(y.t) || hoje() : y.t.data || "" })).sort((a, b) => R.feita(a.t, a.ds) - R.feita(b.t, b.ds) || ordData(a, b));
  return topo(x.titulo, x.prazo ? `até ${dataBr(x.prazo, { day: "numeric", month: "long", year: "numeric" })}` : "", 1) + (x.porque ? `<p class="faixa">${esc(x.porque)}</p>` : "")
    + card("Passos", (p.map((y) => linha(y, { data: 1, semMeta: 1 })).join("") || vazio("Qual é o primeiro passo?")) + adicionar("passo", "Novo passo") + (p.length ? '<p style="margin-top:8px"><small>Toque em um passo para dar uma data a ele.</small></p>' : ""))
    + `<div class="btns"><button class="btn fraco" data-a="editMeta">Editar</button><button class="btn ${x.feita ? "fraco" : ""}" data-a="metaFeita">${x.feita ? "Reabrir meta" : "Concluir meta"}</button></div>`;
};
T.trabalho = () => {
  const h = hoje(), fim = mais(R.segunda(h), 6), a = abertas((t) => t.area === "trabalho" && !R.repete(t));
  const linhas = (l) => l.map((x) => linha(x, { data: 1, area: false })).join(""), g = (t, f) => { const l = a.filter(f); return l.length ? card(t, linhas(l)) : ""; };
  const noMes = (t) => { for (let d = h.slice(0, 8) + "01"; d.slice(0, 7) === h.slice(0, 7); d = mais(d, 1)) if (R.ocorre(t, d)) return d; };
  const rot = todas((t) => t.area === "trabalho" && t.repete === "mes").map((x) => ({ ...x, ds: noMes(x.t) })).filter((x) => x.ds).sort(ordData);
  const out = todas((t) => t.area === "trabalho" && ["dia", "semana"].includes(t.repete)).map((x) => ({ ...x, ds: R.proxima(x.t) })).filter((x) => x.ds);
  return topo("Trabalho", "", 1) + g("Atrasadas", (x) => x.ds && x.ds < h) + g("Esta semana", (x) => x.ds >= h && x.ds <= fim) + g("Depois", (x) => x.ds > fim) + g("Sem data", (x) => !x.ds) + (a.length ? "" : card("Tarefas", vazio("Nenhuma tarefa de trabalho aberta.")))
    + card(`Rotinas de ${MESES[+h.slice(5, 7) - 1].toLowerCase()}`, rot.length ? `<small>${rot.filter((x) => R.feita(x.t, x.ds)).length} de ${rot.length} feitas</small>${linhas(rot)}` : vazio("Fechamentos, relatórios, o que se repete todo mês em data certa."), link("Nova rotina", "nova", 'data-area="trabalho" data-rep="mes"'))
    + (out.length ? card("Outras rotinas", linhas(out)) : "") + novoBt("Nova tarefa de trabalho", "nova", 'data-area="trabalho"');
};
T.casa = () => {
  const cab = topo("Casa e compras", "", 1) + `<div class="seg">${[["casa", "Minha casa"], ["compras", "Compras"]].map(([v, t]) => `<button data-a="casaVer" data-v="${v}" aria-pressed="${S.casa === v}">${t}</button>`).join("")}</div>`;
  if (S.casa === "compras") {
    const l = lista("compras").sort((a, b) => !!a.ok - !!b.ok || a.id.localeCompare(b.id));
    return cab + card("Falta comprar", adicionar("compra", "Adicionar item") + `<div style="margin-top:8px">${l.map((x) => `<div class="linha${x.ok ? " feita" : ""}" style="--c:var(--casa)">${mk(x.ok, "comprei", `data-id="${x.id}"`, x.t, 1)}<div class="tx"><b>${esc(x.t)}</b></div><button class="ic" data-a="apagarCompra" data-id="${x.id}" aria-label="Excluir ${esc(x.t)}">${ic("x", 18)}</button></div>`).join("") || vazio("A lista está vazia.")}</div>`, l.some((x) => x.ok) ? link("Limpar comprados", "limparCompras") : "");
  }
  const a = abertas((t) => t.area === "casa"), c = [...new Set(a.map((x) => x.t.comodo || "Geral"))].sort((x, y) => COMODOS.indexOf(x) - COMODOS.indexOf(y));
  return cab + (c.map((n) => card(esc(n), a.filter((x) => (x.t.comodo || "Geral") === n).map((x) => linha(x, { data: 1, area: false, semComodo: 1 })).join(""))).join("") || card("", vazio("Nenhum cuidado da casa pendente."))) + novoBt("Novo cuidado da casa", "nova", 'data-area="casa"');
};
T.notas = () => {
  const q = R.semAcento(S.busca), ls = lista("notas"), l = ls.filter((x) => R.semAcento(x.t).includes(q)).sort((a, b) => b.id.localeCompare(a.id));
  return topo("Notas", "", 1) + novoBt("Anotar", "nota") + (ls.length > 3 || S.busca ? `<input id="busca" type="search" placeholder="Buscar nas notas" aria-label="Buscar nas notas" value="${esc(S.busca)}"/>` : "")
    + (l.map((x) => `<section class="card"><p class="nota">${esc(x.t)}</p><small>${quando(x.em || hoje())}</small><div class="acoes">${link("Virar tarefa", "notaTarefa", `data-id="${x.id}"`)}${link("Virar compra", "notaCompra", `data-id="${x.id}"`)}${link("Editar", "nota", `data-id="${x.id}"`)}</div></section>`).join("") || vazio(S.busca ? "Nada encontrado." : "Escreva sem organizar. Depois você transforma em tarefa ou compra."));
};
T.treinos = () => {
  const h = hoje(), s = R.segunda(h), ts = lista("treinos"), dd = Array.from({ length: 7 }, (_, i) => mais(s, i));
  const sem = Array.from({ length: 8 }, (_, i) => { const a = mais(s, (i - 7) * 7), b = mais(a, 6); return { a, n: ts.reduce((q, t) => q + Object.entries(t.feitos || {}).filter(([d, v]) => v && d >= a && d <= b).length, 0) }; }), mx = Math.max(1, ...sem.map((x) => x.n));
  return topo("Treinos", "", 1) + qualTreino() + (ts.length ? card("Esta semana", ts.map((t) => `<div style="margin-top:10px"><b>${esc(t.nome)}</b><div class="sem">${dd.map((d) => `<button data-a="treinei" data-id="${t.id}" data-ds="${d}" ${d > h ? "disabled" : ""} aria-pressed="${!!t.feitos?.[d]}" class="${(t.dias || []).includes(R.dow(d)) ? "" : "fora"}" aria-label="${esc(t.nome)}, ${DIAS[R.dow(d)]}"><small style="color:inherit">${DIAS[R.dow(d)]}</small>${t.feitos?.[d] ? ic("ok", 16) : +d.slice(8)}</button>`).join("")}</div></div>`).join("") + "<small>Toque no dia em que você treinou.</small>") : card("", vazio("Monte seu treino e escolha os dias da semana.")))
    + (sem.some((x) => x.n) ? card("Treinos por semana", `<div class="cols" style="--c:var(--desp)">${sem.map((x) => `<div><b>${x.n || ""}</b><i class="${x.n ? "" : "z"}" style="height:${x.n / mx * 100}%"></i><span>${+x.a.slice(8)}/${+x.a.slice(5, 7)}</span></div>`).join("")}</div>`) : "")
    + ts.map((t) => card(esc(t.nome), `<small>${(t.dias || []).map((d) => DIAS[d]).join(", ") || "sem dia fixo"}</small>${t.ex ? `<ul class="ex">${t.ex.split("\n").filter((e) => e.trim()).map((e) => `<li>${esc(e)}</li>`).join("")}</ul>` : ""}`, link("Editar", "treino", `data-id="${t.id}"`))).join("") + novoBt("Novo treino", "treino")
    + card("Apple Watch", `<p class="muted">${S.plano?.relogioTreino ? `Último treino recebido: ${esc(quando(S.plano.relogioTreino.dia))}, às ${esc(S.plano.relogioTreino.em)}.` : "Quando o atalho estiver pronto, o treino do dia é marcado sozinho ao encerrar no relógio."}</p>`);
};
T.sono = () => {
  const h = hoje(), s = m("sono"), d = Array.from({ length: 14 }, (_, i) => mais(h, i - 13)), v = d.filter((x) => s[x]), vq = v.filter((x) => s[x].q), md = (f) => v.reduce((a, x) => a + f(s[x]), 0) / (v.length || 1), mx = Math.max(9, ...v.map((x) => R.horasSono(s[x])));
  return topo("Sono", "", 1) + (v.length ? card("Últimas 14 noites", `<p class="grande num">${horas(md(R.horasSono))}</p><small>em média por noite${vq.length ? `, qualidade ${(vq.reduce((a, x) => a + s[x].q, 0) / vq.length).toFixed(1).replace(".", ",")} de 5` : ""}</small><div class="cols" style="--c:var(--estudos)">${d.map((x) => { const y = s[x] ? R.horasSono(s[x]) : 0; return `<div><b>${y ? Math.round(y) : ""}</b><i class="${y ? "" : "z"}" style="height:${y / mx * 100}%"></i><span>${+x.slice(8)}</span></div>`; }).join("")}</div>`) : card("", vazio("Registre a noite de hoje para começar a ver seu padrão.")))
    + `<button class="btn ${s[h] ? "fraco" : ""} cheio" data-a="sono" data-ds="${h}">${s[h] ? "Editar esta noite" : "Registrar esta noite"}</button>`
    + (v.length ? card("Noites", Object.keys(s).sort().reverse().slice(0, 14).map((x) => `<button class="cat" data-a="sono" data-ds="${x}"><b>${esc(quando(x))}</b><span class="num">${horas(R.horasSono(s[x]))}</span><small>${esc(s[x].dormiu)} às ${esc(s[x].acordou)}, ${s[x].q ? `qualidade ${esc(s[x].q)} de 5` : "sem nota"}${s[x].auto ? ", do relógio" : ""}${s[x].nota ? `. ${esc(s[x].nota)}` : ""}</small></button>`).join("")) : "")
    + card("Apple Watch", `<p class="muted">${S.plano?.relogio ? `Último envio: ${esc(quando(S.plano.relogio.dia))}, recebido às ${esc(S.plano.relogio.em)}. ${S.plano.relogio.leu ? "Noite lida." : "Chegou sem uma noite que desse para ler."}` : "Receba o sono do app Saúde sem digitar."}</p>`, link(S.plano?.chaveSono ? "Ver ligação" : "Ligar", "relogio"));
};
T.medidas = () => {
  const md = m("medidas"), ds = Object.keys(md).sort(), novo = novoBt("Nova medição", "medida");
  if (!ds.length) return topo("Medidas", "", 1) + card("", vazio("Lance os números da sua bioimpedância. A partir da segunda medição, você vê aqui o que mudou.")) + novo;
  const tem = MED.filter(([k]) => ds.some((d) => md[d][k] != null)), k = (tem.find((x) => x[0] === S.medK) || tem[0])[0];
  const pts = ds.filter((d) => md[d][k] != null).map((d) => ({ d, v: md[d][k] })), u = pts[pts.length - 1];
  let graf = '<p class="muted" style="margin-top:8px">O gráfico aparece a partir da segunda medição.</p>';
  if (pts.length > 1) {
    const vs = pts.map((p) => p.v), a = Math.min(...vs), b = Math.max(...vs), f = (b - a || Math.abs(b) * 0.04 || 1) * 0.15, y0 = a - f, y1 = b + f, t = R.dif(pts[0].d, u.d);
    const X = (p) => R.dif(pts[0].d, p.d) / t * 100, Y = (v) => (y1 - v) / (y1 - y0) * 100;
    graf = `<div class="graf" role="group" aria-label="Evolução, ${pts.length} medições"><div class="gy">${(a === b ? [a] : [b, (a + b) / 2, a]).map((v) => `<span style="top:${Y(v)}%">${medV(k, Math.round(v * 10) / 10, 0)}</span>`).join("")}</div><div class="ga">${(a === b ? [a] : [b, (a + b) / 2, a]).map((v) => `<i style="top:${Y(v)}%"></i>`).join("")}<svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><polyline points="${pts.map((p) => `${X(p)},${Y(p.v)}`).join(" ")}" vector-effect="non-scaling-stroke"/></svg>${pts.map((p) => `<button data-a="medPonto" data-ds="${p.d}" style="left:${X(p)}%;top:${Y(p.v)}%" aria-label="${medV(k, p.v)} em ${comAno(p.d)}"></button>`).join("")}</div><div class="gx"><span>${comAno(pts[0].d)}</span><span>${comAno(u.d)}</span></div></div>`;
  }
  const ate = md[S.medAte] ? S.medAte : ds[ds.length - 1], de = md[S.medDe] ? S.medDe : ds[Math.max(0, ds.indexOf(ate) - 1)];
  const esc1 = (n, v, r) => `<label class="campo">${r}<select data-med="${n}">${ds.slice().reverse().map((d) => `<option value="${d}" ${d === v ? "selected" : ""}>${comAno(d).replaceAll(" de ", " ")}</option>`).join("")}</select></label>`;
  return topo("Medidas", "", 1) + novo
    + card("Evolução", `<div class="mets">${tem.map(([q, n]) => `<button data-a="medK" data-v="${q}" aria-pressed="${q === k}">${n}</button>`).join("")}</div><p id="medLe" aria-live="polite"><b class="num">${medV(k, u.v)}</b> <span class="muted">em ${comAno(u.d)}</span></p>${graf}${pts.length > 1 ? `<small>Desde a primeira medição: ${medDif(k, pts[0].v, u.v)}</small>` : ""}`)
    + (ds.length > 1 ? card("Comparar", `<div class="par2">${esc1("medDe", de, "De")}${esc1("medAte", ate, "Até")}</div><table class="cmp"><thead><tr><th scope="col">Medida</th><th scope="col">De</th><th scope="col">Até</th><th scope="col">Mudou</th></tr></thead><tbody>${MED.filter(([q]) => md[de][q] != null || md[ate][q] != null).map(([q, n, un]) => `<tr><th scope="row">${n}${un ? ` <small>${un}</small>` : ""}</th><td>${md[de][q] == null ? "–" : medV(q, md[de][q], 0)}</td><td>${md[ate][q] == null ? "–" : medV(q, md[ate][q], 0)}</td><td><b>${medDif(q, md[de][q], md[ate][q]).replace(/ .*/, "")}</b></td></tr>`).join("")}</tbody></table>`) : "")
    + card("Medições", ds.slice().reverse().map((d) => `<button class="cat" data-a="medida" data-id="${d}"><b>${comAno(d)}</b><span class="num">${md[d].peso != null ? medV("peso", md[d].peso) : ""}</span><small>${[MED.filter(([q]) => q !== "peso" && md[d][q] != null).slice(0, 2).map(([q, n]) => `${n} ${medV(q, md[d][q])}`).join(", "), esc(md[d].nota)].filter(Boolean).join(". ")}</small></button>`).join(""));
};
T.estudos = () => {
  const l = lista("estudos").sort((a, b) => (a.feito >= a.total) - (b.feito >= b.total)), t = abertas((x) => x.area === "estudos");
  return topo("Estudos", "", 1) + l.map((x) => card(esc(x.nome), `<small>${esc(x.feito)} de ${esc(x.total)} ${esc(x.un)}</small><div style="margin:6px 0 12px">${barra(x.feito / (x.total || 1) * 100, "estudos")}</div>${x.feito < x.total ? `<div class="btns"><button class="btn fraco" data-a="avancar" data-id="${x.id}">Avançar</button><button class="btn fraco" data-a="nova" data-area="estudos" data-t="${esc("Estudar " + x.nome)}">Agendar</button></div>` : '<p class="pos"><b>Concluído</b></p>'}`, link("Editar", "estudo", `data-id="${x.id}"`))).join("")
    + (t.length ? card("Na agenda", t.map((x) => linha(x, { data: 1, area: false })).join("")) : "") + (l.length ? "" : card("", vazio("Cadastre um curso, livro ou idioma e acompanhe quanto já andou."))) + novoBt("Novo estudo", "estudo");
};

const TABS = [["hoje", "Hoje"], ["agenda", "Agenda"], ["habitos", "Hábitos"], ["dinheiro", "Financeiro"], ["areas", "Áreas"]];
const desenhar = () => {
  if (S.user === undefined) return;
  const din = S.tab === "dinheiro";
  FIN.hidden = !(S.user && din && S.finPronto);
  if (S.user && din && !S.finPronto && !S.erroTelas) abrirFin();
  if (!S.user) { app.innerHTML = `<div class="centro"><img src="icone-180.png" alt=""/><h1>Meu Plano</h1><p class="muted">Agenda, hábitos, metas e orçamento no mesmo lugar.</p><button class="btn" data-a="entrar">Entrar com Google</button><p class="erro" role="alert">${esc(S.erroLogin)}</p></div>`; return; }
  const f = document.activeElement, fid = app.contains(f) && f.id, pos = fid && f.selectionStart, val = fid && f.value;
  const larga = ["hoje", "habitos"].includes(S.tab) || (S.tab === "areas" && !S.tela);
  app.innerHTML = `<main class="${larga ? "larga" : S.tab === "agenda" ? `agenda ${S.visao}` : ""}" ${FIN.hidden ? "" : "hidden"}>${!S.plano && !S.erroPlano && !din ? '<p class="muted">Carregando seu planejamento…</p>' : T[S.tab]()}</main><button class="mais" data-a="menu" aria-label="Adicionar">${ic("mais", 26)}</button><nav aria-label="Telas"><div class="marca"><img src="icone-180.png" alt=""/>Meu Plano</div>${TABS.map(([v, t]) => `<button data-a="tab" data-v="${v}" ${S.tab === v ? 'aria-current="page"' : ""}>${ic(v)}${t}</button>`).join("")}</nav>`;
  const n = fid && document.getElementById(fid);
  if (n) { n.value = val; n.focus({ preventScroll: true }); try { n.setSelectionRange(pos, pos); } catch {} }
};
const ir = (o) => { Object.assign(S, o); try { history.replaceState(null, "", location.pathname + location.search + (S.tab === "hoje" ? "" : "#" + S.tab)); } catch {} desenhar(); scrollTo(0, 0); };

// ── Formulários ──
const campo = (t, n, v = "", tipo = "text", at = "", cls = "") => `<label class="campo ${cls}">${t}<input type="${tipo}" name="${n}" value="${esc(v)}" autocomplete="off" ${at}/></label>`;
const texto = (t, n, v = "", at = "") => `<label class="campo">${t}<textarea name="${n}" ${at}>${esc(v)}</textarea></label>`;
const sel = (t, n, ops, v, cls = "") => `<label class="campo ${cls}">${t}<select name="${n}">${ops.map(([a, b]) => `<option value="${esc(a)}" ${String(a) === String(v ?? "") ? "selected" : ""}>${esc(b)}</option>`).join("")}</select></label>`;
const chips = (t, n, ops, vs, multi, cls = "") => `<fieldset class="${cls}"><legend>${t}</legend><div class="chips">${ops.map(([a, b]) => `<label><input type="${multi ? "checkbox" : "radio"}" name="${n}" value="${esc(a)}" ${[].concat(vs).map(String).includes(String(a)) ? "checked" : ""}/><span>${esc(b)}</span></label>`).join("")}</div></fieldset>`;
const DIASOP = [1, 2, 3, 4, 5, 6, 0].map((d) => [d, DIAS[d]]);
const NUM = 'inputmode="numeric"';
const fechar = () => folha.close();
// ok(dados, fd) devolve um texto quando falta algo; extra = botão à esquerda do Salvar
const abrir = (titulo, corpo, ok, { extra = "", foco, botao = "Salvar" } = {}) => {
  folha.innerHTML = `<form novalidate><div class="fcab"><h2 tabindex="-1" ${foco ? "" : "autofocus"}>${esc(titulo)}</h2><button type="button" class="ic" data-a="fechar" aria-label="Fechar">${ic("x")}</button></div>${corpo}<p class="erro" role="alert"></p>${ok ? `<div class="btns">${extra}<button class="btn">${botao}</button></div>` : ""}</form>`;
  $("form", folha).onsubmit = (e) => {
    e.preventDefault();
    if (!ok) return;
    const fd = new FormData(e.target), r = ok(Object.fromEntries(fd), fd);
    if (r === false) return; // o formulário continua aberto e cuida do resto
    if (typeof r === "string") { const p = $(".erro", folha); p.textContent = r; p.scrollIntoView({ block: "nearest" }); } else fechar();
  };
  if (!folha.open) folha.showModal();
  folha.scrollTop = 0;
  if (foco) $(`[name=${foco}]`, folha)?.focus();
};
folha.addEventListener("click", (e) => { if (e.target === folha) fechar(); });
const exc = (k, id) => (id ? `<button type="button" class="btn ruim" data-a="apagar" data-k="${k}" data-id="${id}">Excluir</button>` : "");

const formTarefa = (id, t = {}, ds = "", notaId = "") => {
  const metas = lista("metas").filter((x) => !x.feita || x.id === t.metaId);
  abrir(id ? "Editar tarefa" : "Nova tarefa", campo("O que é", "titulo", t.titulo, "text", 'enterkeyhint="done"') + chips("Área", "area", Object.entries(AREAS), t.area || "pessoal") + sel("Cômodo", "comodo", COMODOS.map((c) => [c, c]), t.comodo || "Geral", "se casa")
    + campo("Data", "data", t.data, "date", "", "meio") + campo("Horário", "hora", t.hora, "time", "", "meio") + campo("Termina às", "fim", t.fim, "time", "", "meio") + sel("Repete", "repete", [["nao", "Não repete"], ["dia", "Todo dia"], ["semana", "Dias da semana"], ["mes", "Todo mês"]], t.repete || "nao", "meio")
    + chips("Em quais dias", "dias", DIASOP, t.dias?.length ? t.dias : t.data ? [R.dow(t.data)] : [], 1, "se semana") + campo("Repetir até (opcional)", "ate", t.ate, "date", "", "se repete")
    + sel("Avisar pelo Google Agenda", "aviso", [["", "Não avisar"], ["0", "Na hora"], ["10", "10 minutos antes"], ["30", "30 minutos antes"], ["60", "1 hora antes"], ["1440", "1 dia antes"]], t.aviso) + (metas.length ? sel("Faz parte da meta", "metaId", [["", "Nenhuma"], ...metas.map((x) => [x.id, x.titulo])], t.metaId) : "")
    + `<div class="chips"><label><input type="checkbox" name="imp" ${t.imp ? "checked" : ""}/><span>Importante</span></label></div>` + texto("Observação", "nota", t.nota),
    (d, fd) => {
      const dias = fd.getAll("dias").map(Number), rep = d.repete !== "nao";
      if (!d.titulo.trim()) return "Escreva o que é.";
      if (d.repete === "semana" && !dias.length) return "Escolha pelo menos um dia da semana.";
      if (d.aviso && !d.hora) return "Para receber aviso, escolha um horário.";
      if (d.fim && !d.hora) return "Escolha também o horário de início.";
      if (d.fim && d.fim <= d.hora) return "O fim precisa ser depois do início.";
      const data = d.data || (rep || d.hora ? hoje() : "");
      if (rep && d.ate && d.ate < data) return "A data final vem antes do início.";
      plano({
        tarefas: { [id || R.novoId()]: { titulo: d.titulo.trim(), area: d.area || "pessoal", comodo: d.area === "casa" ? d.comodo : "", data, hora: d.hora, fim: d.fim, repete: d.repete, dias: d.repete === "semana" ? dias : [], ate: rep ? d.ate : "", aviso: d.aviso, metaId: d.metaId ?? t.metaId ?? "", imp: !!d.imp, nota: d.nota.trim(), ...(id ? {} : { feita: false }) } },
        ...(notaId ? { notas: { [notaId]: null } } : {}),
      });
      if (d.aviso || t.gs) enviarG();
    }, { foco: id ? "" : "titulo", extra: id ? `<button type="button" class="btn ruim" data-a="apagarTarefa" data-id="${id}" data-ds="${ds}">Excluir</button>` : "" });
};
const formGasto = () => {
  const f = S.fin; if (!f) return avisar("Os dados do financeiro ainda não carregaram.");
  const bancos = f.bancos || [], cartoes = f.cartoes || [];
  if (!bancos.length && !cartoes.length) return avisar("Cadastre uma conta ou cartão na área Financeiro primeiro.");
  const cats = (tp) => [["", "Escolher"], ...(f.categorias || []).filter((c) => c.tipo === tp).flatMap((c) => [[c.id + "|", c.nome], ...(c.subcategorias || []).map((s) => [c.id + "|" + s.id, `${c.nome}: ${s.nome}`])])];
  const h = hoje(), a = +h.slice(0, 4) * 12 + +h.slice(5, 7) - 1, ult = guarda.ler("origem", "");
  const orig = [...bancos.map((b) => ["b:" + b.id, b.nome]), ...cartoes.map((c) => ["c:" + c.id, `${c.nome} (cartão)`])];
  abrir("Lançar", chips("Tipo", "lado", [["saida", "Gasto"], ["entrada", "Entrada"]], "saida") + campo("Valor", "valor", "", "text", 'inputmode="decimal" placeholder="0,00" class="valor"') + campo("Descrição", "desc", "", "text", 'placeholder="Mercado, farmácia…"')
    + sel("Categoria", "catS", cats("despesa"), "", "se saida") + sel("Categoria", "catE", cats("receita"), "", "se entrada")
    + sel("Conta ou cartão", "origem", orig, orig.some((o) => o[0] === ult) ? ult : orig[0][0], "meio") + campo("Data", "data", h, "date", "", "meio")
    + sel("Fatura de", "fat", [-1, 0, 1, 2].map((n) => [a + n, `${MESES[(a + n) % 12]} ${Math.floor((a + n) / 12)}`]), a + guarda.ler("fat", 0), "se cartao") + '<p class="se cartao"><small>Compra no cartão entra na fatura. No orçamento ela conta quando a fatura for paga.</small></p>',
    (d) => {
      const v = R.lerValor(d.valor), sai = d.lado === "saida", cart = d.origem[0] === "c", [cid, sid] = (sai ? d.catS : d.catE).split("|");
      if (!v) return "Digite o valor.";
      if (!d.data) return "Escolha a data.";
      if (!sai && cart) return "Para uma entrada, escolha uma conta.";
      const desc = d.desc.trim() || (f.categorias || []).find((c) => c.id === cid)?.nome || (sai ? "Gasto" : "Entrada"), org = d.origem.slice(2), fat = +d.fat;
      const base = { id: Date.now() + Math.random(), data: d.data, descricao: desc, valor: sai ? -v : v, categoriaId: cid || "", subcategoriaId: sid || "", origem: "app" };
      const l = cart ? "fatura" : "extrato", it = cart ? { ...base, cartaoId: org, mes_fatura: fat % 12, ano_fatura: Math.floor(fat / 12) } : { ...base, bancoId: org, transferenciaParaId: "" };
      guarda.por("origem", d.origem); if (cart) guarda.por("fat", fat - a);
      gravar(B.lancar(l, it));
      avisar(`${fmt(v)} em ${desc}`, "Desfazer", () => gravar(B.tirar(l, it)));
    }, { foco: "valor", botao: "Lançar" });
};
const formHabito = (id) => {
  const h = m("habitos")[id] || {}, hj = hoje();
  abrir(id ? "Ajustar hábito" : "Novo hábito", campo("Hábito", "nome", h.nome, "text", 'placeholder="Beber 2 litros de água"') + chips("Dias", "dias", DIASOP, h.dias || [0, 1, 2, 3, 4, 5, 6], 1)
    + `<fieldset><legend>Cor</legend><div class="chips">${CORES.map((c, i) => `<label class="cor" style="--c:${c}"><input type="radio" name="cor" value="${c}" aria-label="Cor ${i + 1}" ${c === (h.cor || CORES[lista("habitos").length % 6]) ? "checked" : ""}/><span></span></label>`).join("")}</div></fieldset>`
    + `<fieldset><legend>Apple Watch</legend><div class="chips"><label><input type="checkbox" name="relogio" ${h.relogio ? "checked" : ""}/><span>Marcar quando eu treinar</span></label></div></fieldset>`
    + (id ? `<fieldset><legend>Marcar outros dias</legend><div class="sem">${[1, 2, 3, 4, 5, 6, 0].map((d) => `<span>${DIAS[d]}</span>`).join("")}${Array.from({ length: 28 }, (_, i) => mais(R.segunda(hj), i - 21)).map((d) => `<button type="button" data-a="habitoDia" data-id="${id}" data-ds="${d}" aria-pressed="${!!h.marcas?.[d]}" ${d > hj ? 'disabled class="fora"' : ""}>${+d.slice(8)}</button>`).join("")}</div></fieldset>` : ""),
    (d, fd) => { const dias = fd.getAll("dias").map(Number); if (!d.nome.trim()) return "Dê um nome ao hábito."; if (!dias.length) return "Escolha pelo menos um dia."; item("habitos", id || R.novoId(), { nome: d.nome.trim(), dias, cor: d.cor, relogio: !!d.relogio, ...(id ? {} : { criado: hj }) }); },
    { foco: id ? "" : "nome", extra: exc("habitos", id) });
};
const formMeta = (id) => {
  const x = m("metas")[id] || {};
  abrir(id ? "Editar meta" : "Nova meta", campo("O que você quer", "titulo", x.titulo) + campo("Até quando", "prazo", x.prazo ?? "2027-12-31", "date") + texto("Por que isso importa (opcional)", "porque", x.porque), (d) => {
    if (!d.titulo.trim()) return "Escreva a meta.";
    const n = id || R.novoId(); item("metas", n, { titulo: d.titulo.trim(), prazo: d.prazo, porque: d.porque.trim(), ...(id ? {} : { feita: false }) });
    if (!id) ir({ tab: "areas", tela: "metas", id: n });
  }, { foco: id ? "" : "titulo", extra: exc("metas", id) });
};
// ── IA: organiza um texto e mostra antes de gravar ──
const formChave = () => abrir("Ligar a IA", '<p class="muted">Cole a chave que você criou no site da Anthropic. Ela fica só neste aparelho.</p>' + campo("Chave da Anthropic", "k", "", "password", 'placeholder="sk-ant-…" autocapitalize="off" spellcheck="false"') + '<p><small>Para funcionar, o texto que você escrever, os nomes das suas categorias e contas e a descrição de lançamentos recentes, sem valores, vão para a Anthropic.</small></p>',
  (d) => { const k = d.k.trim(); if (!/^sk-ant-\S{20,}$/.test(k)) return "Essa chave parece incompleta. Ela começa com sk-ant-."; guarda.por("ia", k); formIA(); return false; },
  { foco: "k", extra: guarda.ler("ia", "") ? '<button type="button" class="btn ruim" data-a="semChave">Remover</button>' : "" });
const formIA = () => {
  const k = guarda.ler("ia", ""); if (!k && !DEMO) return formChave();
  abrir("Organizar com IA", texto("Escreva ou dite tudo de uma vez", "t", S.iaTexto, 'rows="7" placeholder="Dentista terça às 15h, comprar café e detergente, gastei 40 no mercado"') + '<p><small>Nada é gravado antes de você confirmar.</small></p>', (d) => {
    const t = d.t.trim(); if (!t) return "Escreva ou dite alguma coisa."; if (t.length > 6000) return "Texto muito longo. Divida em partes menores."; if (!navigator.onLine) return "Sem internet.";
    S.iaTexto = t;
    const f = $("form", folha), b = $(".btns .btn:last-child", f), er = $(".erro", f), corte = new AbortController();
    if (b.disabled) return false;
    b.disabled = true; b.textContent = "Organizando…"; er.textContent = "";
    folha.addEventListener("close", () => corte.abort(), { once: true, signal: corte.signal });
    const c = IA.preparar(S.fin, COMODOS, hoje());
    (DEMO && window.testeIA ? window.testeIA(t, c, IA) : IA.organizar(k, t, c, { signal: corte.signal })).then((l) => {
      if (!l || !f.isConnected || !folha.open) return;
      if (!l.length) throw new Error("Não achei nada para organizar nesse texto.");
      formConferir(l, c);
    }).catch((e) => { console.error(e.name, e.status || ""); if (!f.isConnected) return; b.disabled = false; b.textContent = "Organizar"; er.textContent = e.message; if (e.chave) er.insertAdjacentHTML("beforeend", " " + link("Trocar chave", "chaveIA")); });
    return false;
  }, { foco: "t", botao: "Organizar", extra: '<button type="button" class="btn fraco" data-a="chaveIA">Chave</button>' });
};
const formConferir = (l, c) => {
  const NOME = { tarefa: "Tarefa", compra: "Compra", nota: "Nota", gasto: "Gasto", entrada: "Entrada" }, ult = guarda.ler("origem", ""), a = +hoje().slice(0, 4) * 12 + +hoje().slice(5, 7) - 1;
  const din = (x) => x.tipo === "gasto" || x.tipo === "entrada";
  const bloco = (x, i) => {
    const os = c.origens.filter((o) => x.tipo !== "entrada" || o.v[0] === "b"), o = x.origem || (os.some((y) => y.v === ult) ? ult : os[0]?.v);
    const rep = { dia: "Repete todo dia", semana: `Repete: ${(x.dias || []).map((d) => DIAS[d]).join(", ")}`, mes: "Repete todo mês" }[x.repete], info = [AREAS[x.area], x.comodo, x.fim && `até ${x.fim}`, rep, x.aviso && (x.aviso === "0" ? "aviso na hora" : x.aviso === "1440" ? "aviso 1 dia antes" : `aviso ${x.aviso} min antes`), x.imp && "importante"].filter(Boolean).join(", ");
    return `<fieldset class="ia"><label class="iaq"><input type="checkbox" name="q${i}" checked/><b>${NOME[x.tipo]}</b></label><input name="t${i}" value="${esc(x.texto)}" aria-label="${NOME[x.tipo]}" autocomplete="off"/>${x.tipo === "tarefa" ? `<div class="par">${campo("Data", "d" + i, x.data, "date")}${campo("Horário", "h" + i, x.hora, "time")}</div><small>${esc(info)}</small>` : ""}${din(x) ? `<div class="par">${campo("Valor", "v" + i, num(x.valor), "text", 'inputmode="decimal" placeholder="0,00"')}${campo("Data", "d" + i, x.data, "date")}</div>${sel("Categoria", "c" + i, [["", "Escolher"], ...c.cats.filter((y) => y.tipo === (x.tipo === "gasto" ? "despesa" : "receita")).map((y) => [y.v, y.nome])], x.categoria)}${sel("Conta ou cartão", "o" + i, os.map((y) => [y.v, y.nome]), o)}` : ""}</fieldset>`;
  };
  const cart = c.origens.some((o) => o.v[0] === "c") && l.some((x) => x.tipo === "gasto");
  abrir("Confira antes de gravar", l.map(bloco).join("") + (cart ? sel("Se for cartão, fatura de", "fat", [-1, 0, 1, 2].map((n) => [a + n, `${MESES[(a + n) % 12]} ${Math.floor((a + n) / 12)}`]), a + guarda.ler("fat", 0)) : ""), (d) => {
    const mud = {}, volta = {}, lanc = [], por = (k, v) => { const id = R.novoId() + Object.keys(mud[k] || {}).length; (mud[k] ||= {})[id] = v; (volta[k] ||= {})[id] = null; };
    let aviso = false;
    for (const [i, x] of l.entries()) {
      if (!d["q" + i]) continue;
      const t = d["t" + i].trim(); if (!t) return `Escreva o nome de cada item marcado (${NOME[x.tipo]}).`;
      if (x.tipo === "compra") por("compras", { t, ok: false });
      else if (x.tipo === "nota") por("notas", { t, em: hoje() });
      else if (x.tipo === "tarefa") {
        const hora = d["h" + i], data = d["d" + i] || (hora || x.repete !== "nao" ? hoje() : ""), av = hora ? x.aviso : "";
        por("tarefas", { titulo: t, area: x.area, comodo: x.comodo, data, hora, fim: hora && x.fim > hora ? x.fim : "", repete: x.repete, dias: x.dias, ate: "", aviso: av, metaId: "", imp: x.imp, nota: "", feita: false });
        aviso ||= !!av;
      } else {
        const v = R.lerValor(d["v" + i]), o = d["o" + i], [cid, sid] = d["c" + i].split("|"), fat = +d.fat;
        if (!v) return `Digite o valor de "${t}".`; if (!d["d" + i]) return `Escolha a data de "${t}".`; if (!o) return "Cadastre uma conta ou cartão na área Financeiro primeiro.";
        const base = { id: Date.now() + Math.random(), data: d["d" + i], descricao: t, valor: x.tipo === "gasto" ? -v : v, categoriaId: cid || "", subcategoriaId: sid || "", origem: "app" };
        lanc.push(o[0] === "c" ? ["fatura", { ...base, cartaoId: o.slice(2), mes_fatura: fat % 12, ano_fatura: Math.floor(fat / 12) }] : ["extrato", { ...base, bancoId: o.slice(2), transferenciaParaId: "" }]);
      }
    }
    const n = Object.values(mud).reduce((q, x) => q + Object.keys(x).length, 0) + lanc.length;
    if (!n) return "Marque pelo menos um item.";
    if (Object.keys(mud).length) plano(mud);
    lanc.forEach(([k, x]) => gravar(B.lancar(k, x)));
    S.iaTexto = "";
    if (aviso) enviarG();
    else avisar(n === 1 ? "1 item gravado." : `${n} itens gravados.`, "Desfazer", () => { if (Object.keys(volta).length) plano(volta); lanc.forEach(([k, x]) => gravar(B.tirar(k, x))); });
  }, { botao: "Gravar", extra: '<button type="button" class="btn fraco" data-a="ia">Voltar</button>' });
};
const formNota = (id) => abrir(id ? "Editar nota" : "Anotar", texto("Sua nota", "t", m("notas")[id]?.t, 'rows="6"'), (d) => { if (!d.t.trim()) return "Escreva algo."; item("notas", id || R.novoId(), { t: d.t.trim(), ...(id ? {} : { em: hoje() }) }); }, { foco: "t", extra: exc("notas", id) });
const formTreino = (id) => { const x = m("treinos")[id] || {}; abrir(id ? "Editar treino" : "Novo treino", campo("Nome", "nome", x.nome, "text", 'placeholder="Treino A, caminhada…"') + chips("Dias da semana", "dias", DIASOP, x.dias || [], 1) + texto("Exercícios, um por linha", "ex", x.ex, 'rows="6" placeholder="Agachamento 3x12, 20 kg"'), (d, fd) => { if (!d.nome.trim()) return "Dê um nome ao treino."; item("treinos", id || R.novoId(), { nome: d.nome.trim(), dias: fd.getAll("dias").map(Number), ex: d.ex.trim() }); }, { foco: id ? "" : "nome", extra: exc("treinos", id) }); };
const formSono = (ds) => {
  const s = m("sono"), x = s[ds] || {}, p = s[Object.keys(s).sort().pop()] || {};
  abrir(ds === hoje() ? "Esta noite" : `Noite até ${quando(ds)}`, campo("Dormi às", "dormiu", x.dormiu || p.dormiu || "23:00", "time", "", "meio") + campo("Acordei às", "acordou", x.acordou || p.acordou || "07:00", "time", "", "meio") + chips("Qualidade, de 1 (ruim) a 5 (ótima)", "q", [1, 2, 3, 4, 5].map((n) => [n, n]), x.q || 3) + texto("Como você acordou (opcional)", "nota", x.nota), (d) => { if (!d.dormiu || !d.acordou || d.dormiu === d.acordou) return "Confira os dois horários."; const igual = x.auto && d.dormiu === x.dormiu && d.acordou === x.acordou; item("sono", ds, { dormiu: d.dormiu, acordou: d.acordou, q: +d.q, nota: d.nota.trim(), ...(igual ? {} : { min: null, auto: null }) }); }, { extra: s[ds] ? exc("sono", ds) : "" });
};
const formMedida = (id) => {
  const md = m("medidas"), x = md[id] || {}, mostra = (v) => (v == null ? "" : v.toLocaleString("pt-BR", { maximumFractionDigits: 2, useGrouping: false }));
  abrir(id ? "Editar medição" : "Nova medição", campo("Data", "data", id || hoje(), "date", `max="${hoje()}"`) + '<p><small>Preencha só o que o seu exame ou balança mostrar.</small></p>'
    + MED.map(([k, n, u]) => campo(n + (u ? ` (${u})` : ""), k, mostra(x[k]), "text", 'inputmode="decimal"', "meio")).join("") + texto("Observação (opcional)", "nota", x.nota, 'placeholder="Em jejum, de manhã, na academia…"'), (d) => {
    if (!d.data) return "Escolha a data.";
    if (d.data > hoje()) return "A data ainda não chegou.";
    if (d.data !== id && md[d.data]) return `Já existe uma medição em ${comAno(d.data)}. Abra essa medição para editar.`;
    const v = { nota: d.nota.trim() }; let tem = 0;
    for (const [k, n, , , mi, mx] of MED) {
      if (!d[k].trim()) { if (x[k] != null && d.data === id) v[k] = null; continue; }
      const q = R.lerValor(d[k]); if (q < mi || q > mx) return `Confira o valor de ${n.toLowerCase().replace("imc", "IMC")}.`;
      v[k] = q; tem++;
    }
    if (!tem) return "Preencha pelo menos uma medida.";
    plano({ medidas: { [d.data]: v, ...(id && id !== d.data ? { [id]: null } : {}) } });
    S.medDe = S.medAte = "";
  }, { foco: id ? "" : "peso", extra: exc("medidas", id) });
};
const formRelogio = () => {
  if (!S.plano) return;
  let k = S.plano.chaveSono;
  if (!k) { k = [...crypto.getRandomValues(new Uint8Array(24))].map((b) => b.toString(16).padStart(2, "0")).join(""); plano({ chaveSono: k }); }
  const cp = (n, t, exp, v) => `<div class="copia"><b>${n}. ${t}</b><small>${exp}</small><button type="button" class="btn fraco cheio" data-a="copiar" data-v="${esc(v)}">Copiar</button></div>`;
  abrir("Ligar ao Apple Watch", (S.erroRelogio ? `<p class="faixa ruim">${S.erroRelogio === "permission-denied" ? "Falta liberar a entrada do relógio no banco de dados." : "Não consegui verificar a ligação. Confira a internet."}</p>` : "") + '<p class="muted">Você vai colar estes três textos no app Atalhos, seguindo o passo a passo.</p>'
    + cp(1, "Linha do sono", "Troque FASE, INICIO e FIM pelos dados do Saúde.", "FASE|INICIO|FIM") + cp(2, "Envio", "Troque NOITE pelo texto combinado. Tem a sua chave: não mostre a ninguém.", `{"fields":{"chave":{"stringValue":"${k}"},"noite":{"stringValue":"NOITE"}}}`) + cp(3, "Endereço", "Coloque a data de hoje no fim, sem espaço.", B.ENDERECO));
};
const formEstudo = (id) => { const x = m("estudos")[id] || {}; abrir(id ? "Editar estudo" : "Novo estudo", campo("Curso, livro ou idioma", "nome", x.nome) + campo("Total", "total", x.total, "text", NUM, "meio") + sel("Medido em", "un", ["aulas", "páginas", "capítulos", "horas", "lições"].map((u) => [u, u]), x.un, "meio") + campo("Já fiz", "feito", x.feito || 0, "text", NUM), (d) => { const t = parseInt(d.total), f = parseInt(d.feito) || 0; if (!d.nome.trim()) return "Dê um nome."; if (!(t > 0)) return "Informe o total."; item("estudos", id || R.novoId(), { nome: d.nome.trim(), total: t, un: d.un, feito: Math.min(Math.max(f, 0), t) }); }, { foco: id ? "" : "nome", extra: exc("estudos", id) }); };

// ── Google Agenda ──
const sincG = async () => {
  if (S.sinc) { S.deNovo = true; return; }
  S.sinc = true; desenhar();
  try {
    if (!(S.token?.ate > Date.now())) S.token = { v: await B.autorizarAgenda(), ate: Date.now() + 50 * 6e4 };
    do { S.deNovo = false; S.ge = { em: Date.now(), eventos: await G.sincronizar(S.token.v, S.plano || {}, B.gravarPlano) }; } while (S.deNovo);
    guarda.por("agenda", S.ge); avisar("Google Agenda atualizada.");
  } catch (e) {
    console.error(e); if (e.status === 401 || e.status === 403) S.token = null;
    if (!/popup-closed|cancelled-popup/.test(e.code)) avisar(e.code === "auth/user-mismatch" ? "Escolha a mesma conta Google que você usa no app." : e.status === 403 ? "O Google recusou: falta ativar a agenda no projeto ou autorizar o acesso." : e.code === "auth/popup-blocked" ? "A janela do Google foi bloqueada. Toque de novo." : "Não consegui atualizar o Google Agenda.");
  }
  S.sinc = false; desenhar();
};
const enviarG = () => { if (S.token?.ate > Date.now()) sincG(); else avisar("Falta enviar ao Google para o aviso valer.", "Enviar", sincG); };

// ── Ações ──
const Q = {
  tab: (d) => ir({ tab: d.v, tela: "", id: "", ...(d.v === "agenda" ? { dia: hoje() } : {}), erroTelas: false }),
  fin: (d) => { if (S.finPronto) window._finIr(d.v, d.x); else window._finTela = { v: d.v, x: d.x }; Q.tab({ v: "dinheiro" }); },
  tela: (d) => ir({ tab: "areas", tela: d.v, id: "" }),
  semAnda: (d) => ir({ tab: "areas", tela: "semana", id: "", sem: d.ds }),
  voltar: () => ir(S.id ? { id: "" } : { tela: "" }),
  fechar,
  visao: (d) => { S.visao = d.v; desenhar(); }, dia: (d) => { S.dia = d.ds; desenhar(); },
  anda: (d) => { if (S.visao === "semana") S.dia = R.segunda(mais(S.dia, 7 * d.n)); else { const x = D(S.dia.slice(0, 8) + "01"); x.setMonth(x.getMonth() + +d.n); S.dia = R.iso(x); } desenhar(); },
  casaVer: (d) => { S.casa = d.v; desenhar(); },
  ia: formIA, chaveIA: formChave, semChave: () => { localStorage.removeItem("plano_ia"); fechar(); avisar("Chave removida deste aparelho."); },
  menu: () => { const a = S.tab === "areas" && AREAS[S.tela] ? S.tela : ""; abrir("Adicionar", `<div class="opc">${[["tarefa", "Tarefa", "nova", `data-area="${a}" data-ds="${S.tab === "agenda" ? S.dia : hoje()}"`], ["dinheiro", "Gasto", "gasto", ""], ["notas", "Nota", "nota", ""], ["compras", "Compra", "irCompras", ""], ["ia", "Organizar com IA", "ia", "class=\"largo\""]].map(([i, t, f, d]) => `<button type="button" data-a="${f}" ${d}>${ic(i, 26)}${t}</button>`).join("")}</div>`); },
  irCompras: () => { fechar(); ir({ tab: "areas", tela: "casa", casa: "compras", id: "" }); $("#add-compra")?.focus(); },
  nova: (d) => formTarefa("", { data: d.ds || (d.rep ? hoje() : ""), area: d.area, repete: d.rep, titulo: d.t }),
  tarefa: (d) => formTarefa(d.id, m("tarefas")[d.id], d.ds),
  marcar: (d) => { const t = m("tarefas")[d.id]; item("tarefas", d.id, R.repete(t) ? { feitas: { [d.ds]: !R.feita(t, d.ds) } } : { feita: !t.feita, feitaEm: t.feita ? "" : hoje() }); },
  passar: () => { const l = todas((t) => !R.repete(t) && R.atraso(t)); plano({ tarefas: Object.fromEntries(l.map((x) => [x.id, { data: hoje() }])) }); if (l.some((x) => x.t.aviso)) enviarG(); },
  apagarTarefa: (d) => {
    const t = m("tarefas")[d.id];
    if (R.repete(t) && d.ds && !d.modo) { const b = (modo, txt, c) => `<button type="button" class="btn ${c}" data-a="apagarTarefa" data-modo="${modo}" data-id="${d.id}" data-ds="${d.ds}">${txt}</button>`; return abrir("Excluir tarefa que se repete", b("so", `Só ${esc(quando(d.ds))}`, "fraco") + b("frente", "Deste dia em diante", "fraco") + b("tudo", "Tudo, inclusive o histórico", "ruim")); }
    fechar();
    if (d.modo === "so") plano({ tarefas: { [d.id]: { feitas: { [d.ds]: "p" } } }, ...(t.gs ? { apagarG: { [G.idDoDia(d.id, t, d.ds)]: true } } : {}) });
    else if (d.modo === "frente" && d.ds > t.data) item("tarefas", d.id, { ate: mais(d.ds, -1) });
    else return plano({ tarefas: { [d.id]: null }, ...(t.gs ? { apagarG: { [d.id]: true } } : {}) }), avisar("Tarefa excluída.", "Desfazer", () => plano({ tarefas: { [d.id]: { ...t, ...(t.gs ? { gs: "" } : {}) } }, ...(t.gs ? { apagarG: { [d.id]: null } } : {}) }));
    if (t.gs) enviarG();
  },
  apagar: (d) => {
    const v = m(d.k)[d.id]; if (folha.open) fechar(); if (d.k === "metas") S.id = "";
    const soltas = d.k === "metas" ? todas((t) => t.metaId === d.id).map((x) => x.id) : [];
    const tar = (x) => (soltas.length ? { tarefas: Object.fromEntries(soltas.map((i) => [i, { metaId: x }])) } : {});
    plano({ [d.k]: { [d.id]: null }, ...tar("") }); avisar("Excluído.", "Desfazer", () => plano({ [d.k]: { [d.id]: v }, ...tar(d.id) }));
  },
  novoHabito: () => formHabito(""), verHabito: (d) => formHabito(d.id),
  habito: (d) => item("habitos", d.id, { marcas: { [d.ds]: !m("habitos")[d.id].marcas?.[d.ds] } }),
  habitoDia: (d, el) => { const h = m("habitos")[d.id], on = !h.marcas?.[d.ds]; el.setAttribute("aria-pressed", on); item("habitos", d.id, { marcas: { [d.ds]: on }, ...(on && d.ds < h.criado ? { criado: d.ds } : {}) }); },
  gasto: formGasto,
  novaMeta: () => formMeta(""), editMeta: () => formMeta(S.id), abrirMeta: (d) => ir({ id: d.id }), metaFeita: () => item("metas", S.id, { feita: !m("metas")[S.id].feita }),
  comprei: (d) => item("compras", d.id, { ok: !m("compras")[d.id].ok }), apagarCompra: (d) => Q.apagar({ k: "compras", id: d.id }),
  limparCompras: () => { const v = Object.fromEntries(Object.entries(m("compras")).filter(([, x]) => x.ok)); plano({ compras: Object.fromEntries(Object.keys(v).map((k) => [k, null])) }); avisar("Comprados removidos.", "Desfazer", () => plano({ compras: v })); },
  nota: (d) => formNota(d.id || ""),
  notaTarefa: (d) => { const [a, ...r] = m("notas")[d.id].t.split("\n"); formTarefa("", { titulo: a, nota: r.join("\n").trim() }, "", d.id); },
  notaCompra: (d) => { const n = m("notas")[d.id], ids = n.t.split("\n").filter((x) => x.trim()).map((x, i) => [R.novoId() + i, { t: x.replace(/^\s*[-•*]\s*/, "").trim(), ok: false }]); plano({ compras: Object.fromEntries(ids), notas: { [d.id]: null } }); avisar("Foi para as compras.", "Desfazer", () => plano({ compras: Object.fromEntries(ids.map(([k]) => [k, null])), notas: { [d.id]: n } })); },
  treino: (d) => formTreino(d.id || ""), treinei: (d) => item("treinos", d.id, { feitos: { [d.ds]: !m("treinos")[d.id].feitos?.[d.ds] } }),
  foiEste: (d) => plano({ treinoQual: { [d.ds]: null }, ...(d.id ? { treinos: { [d.id]: { feitos: { [d.ds]: true } } } } : {}) }),
  relogio: formRelogio,
  copiar: (d, el) => navigator.clipboard.writeText(d.v).then(() => { el.textContent = "Copiado"; }, () => { el.textContent = "Não copiou. Tente de novo."; }),
  medida: (d) => formMedida(d.id || ""), medK: (d) => { S.medK = d.v; desenhar(); },
  medPonto: (d, el) => { $("#medLe").innerHTML = `<b class="num">${esc(el.ariaLabel.split(" em ")[0])}</b> <span class="muted">em ${comAno(d.ds)}</span>`; app.querySelectorAll(".graf button").forEach((b) => b.classList.toggle("on", b === el)); },
  sono: (d) => formSono(d.ds), estudo: (d) => formEstudo(d.id || ""),
  avancar: (d) => { const x = m("estudos")[d.id]; abrir(x.nome, campo(`Quanto você fez agora, em ${esc(x.un)}`, "n", 1, "text", NUM), (f) => { const n = parseInt(f.n); if (!(n > 0)) return "Digite um número."; item("estudos", d.id, { feito: Math.min(x.total, x.feito + n) }); }, { foco: "n" }); },
  google: sincG,
  entrar: () => { S.erroLogin = ""; B.entrar().catch((e) => { if (/popup-closed|cancelled-popup/.test(e.code)) return; S.erroLogin = { "auth/popup-blocked": "A janela de login foi bloqueada. Toque de novo.", "auth/network-request-failed": "Sem conexão. Confira a internet.", "auth/unauthorized-domain": "Este endereço não está autorizado no Firebase." }[e.code] || `Não foi possível entrar (${e.code || "erro"}).`; desenhar(); }); },
  sair: async () => {
    if (window._finSalvar && !(await window._finSalvar())) return;
    if ((S.pend.fin || S.pend.plano) && !confirm("Há alterações que ainda não foram para a nuvem e serão perdidas. Sair mesmo assim?")) return;
    parar?.(); parar = null; Object.keys(localStorage).filter((k) => k.startsWith("plano_")).forEach((k) => localStorage.removeItem(k));
    await B.sair(); location.reload();
  },
  copia: () => { const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([JSON.stringify({ ...S.plano, chaveSono: undefined }, null, 1)], { type: "application/json" })); a.download = `meu-plano-${hoje()}.json`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); },
};
document.addEventListener("click", (e) => { const b = e.target.closest("[data-a]"); if (b && !b.disabled) Q[b.dataset.a](b.dataset, b); });
app.addEventListener("input", (e) => { if (e.target.id === "busca") { S.busca = e.target.value; desenhar(); } });
app.addEventListener("change", (e) => { const k = e.target.dataset.med; if (k) { const o = $("[data-med=medDe]").value, u = $("[data-med=medAte]").value; S.medDe = o; S.medAte = u; desenhar(); } });
for (const ev of ["pointerover", "focusin"]) app.addEventListener(ev, (e) => { const b = e.target.closest?.(".graf button"); if (b) Q.medPonto(b.dataset, b); });
app.addEventListener("submit", (e) => {
  e.preventDefault(); const i = e.target.elements.t, t = i.value.trim(); if (!t) return; i.value = "";
  if (e.target.dataset.f === "compra") item("compras", R.novoId(), { t, ok: false });
  else item("tarefas", R.novoId(), { titulo: t, area: "pessoal", data: "", repete: "nao", metaId: S.id, feita: false });
});

// ── Início ──
if (TABS.some(([v]) => "#" + v === location.hash)) S.tab = location.hash.slice(1);
let dia = hoje();
document.addEventListener("visibilitychange", () => { if (!document.hidden && dia !== hoje()) { dia = hoje(); S.dia = dia; desenhar(); } });
addEventListener("online", desenhar); addEventListener("offline", desenhar);
if ("serviceWorker" in navigator && !DEMO) navigator.serviceWorker.register("sw.js").catch(() => {});
try {
  B = await import(DEMO ? "../demo-plano.js" : "./dados.js");
  B.aoEntrar((u) => {
    parar?.(); parar = null; S.user = u; S.fin = S.plano = null; S.erroFin = S.erroPlano = ""; S.pend = {};
    if (u) parar = B.ouvir((nome, r) => {
      const E = nome === "fin" ? "erroFin" : "erroPlano";
      if (r.erro) { S[E] = r.erro; S[nome] = null; }
      else if (!r.existe && r.local && !r.pendente) return; // sem resposta da nuvem ainda
      else { S[E] = ""; S[nome] = r.dados; S.pend[nome] = r.pendente; }
      if (nome === "plano") receberRelogio();
      desenhar();
    });
    if (u) { const p = parar, q = B.ouvirRelogio((l) => { S.erroRelogio = ""; S.entrada = l; receberRelogio(); }, (e) => { S.erroRelogio = e; }); parar = () => { p(); q(); }; }
    desenhar();
  });
} catch (e) {
  console.error(e);
  app.innerHTML = '<div class="centro"><h1>Não abriu</h1><p>Confira a internet e tente de novo.</p><button class="btn" onclick="location.reload()">Tentar de novo</button></div>';
}
