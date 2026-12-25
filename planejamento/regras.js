// Contas e regras, sem tela
export const MESES = ["Janeiro","Fevereiro","Março","Abril","Maio","Junho","Julho","Agosto","Setembro","Outubro","Novembro","Dezembro"];
export const DIAS = ["dom","seg","ter","qua","qui","sex","sáb"];
const z = (n) => String(n).padStart(2, "0");
export const iso = (d) => `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}`;
export const D = (s) => new Date(s + "T12:00:00");
export const hoje = () => iso(new Date());
export const mais = (s, n) => { const d = D(s); d.setDate(d.getDate() + n); return iso(d); };
export const dow = (s) => D(s).getDay();
export const segunda = (s) => mais(s, -((dow(s) + 6) % 7));
export const dif = (a, b) => Math.round((D(b) - D(a)) / 864e5);
export const novoId = () => Date.now().toString(16) + Math.floor(Math.random() * 16777216).toString(16).padStart(6, "0");

// ── Tarefas ──
const ultimoDia = (s) => new Date(+s.slice(0, 4), +s.slice(5, 7), 0).getDate();
export const ocorre = (t, ds) => {
  if (!t.repete || t.repete === "nao") return t.data === ds;
  if (!t.data || ds < t.data || (t.ate && ds > t.ate) || t.feitas?.[ds] === "p") return false;
  if (t.repete === "dia") return true;
  if (t.repete === "semana") return (t.dias || []).includes(dow(ds));
  return +ds.slice(8) === Math.min(+t.data.slice(8), ultimoDia(ds)); // todo mês; dia 31 cai no último dia
};
export const repete = (t) => !!t.repete && t.repete !== "nao";
export const feita = (t, ds) => (repete(t) ? t.feitas?.[ds] === true : !!t.feita);
export const proxima = (t, de = hoje()) => {
  if (!repete(t)) return t.feita ? null : t.data || "";
  for (let i = 0, d = de > t.data ? de : t.data; i < 62; i++, d = mais(d, 1)) if (ocorre(t, d) && !feita(t, d)) return d;
  return null;
};
// Atrasadas: as avulsas de dias passados e as rotinas mensais que ficaram para trás neste mês
export const atraso = (t, h = hoje()) => {
  if (!repete(t)) return t.data && t.data < h && !t.feita ? t.data : null;
  if (t.repete !== "mes") return null;
  for (let d = h.slice(0, 8) + "01"; d < h; d = mais(d, 1)) if (ocorre(t, d) && !feita(t, d)) return d;
  return null;
};
const ordem = (a, b) => (a.t.hora || "99") .localeCompare(b.t.hora || "99") || (b.t.imp ? 1 : 0) - (a.t.imp ? 1 : 0) || a.t.titulo.localeCompare(b.t.titulo);
export const doDia = (tarefas, ds) => Object.entries(tarefas).filter(([, t]) => ocorre(t, ds)).map(([id, t]) => ({ id, t, ds })).sort(ordem);

// ── Hábitos ──
const valeNoDia = (h, ds) => ds >= h.criado && (h.dias || []).includes(dow(ds));
export const habitoHoje = valeNoDia;
export const constancia = (h, hj = hoje()) => {
  let tem = 0, fez = 0, seguidos = 0, conta = true;
  for (let i = 0, d = hj; i < 400 && d >= h.criado; i++, d = mais(d, -1)) {
    if (!valeNoDia(h, d)) continue;
    const ok = !!h.marcas?.[d];
    if (d === hj && !ok) continue; // o dia de hoje ainda não acabou
    if (i < 30) { tem++; if (ok) fez++; }
    if (conta) { if (ok) seguidos++; else conta = false; }
    if (!conta && i >= 30) break;
  }
  return { pct: tem ? Math.round(fez / tem * 100) : null, seguidos };
};

// ── Sono ──
export const horasSono = (s) => {
  if (s.min) return s.min / 60; // veio do relógio: já sem os minutos acordada
  const m = (h) => +h.slice(0, 2) * 60 + +h.slice(3);
  return ((m(s.acordou) - m(s.dormiu) + 1440) % 1440) / 60;
};
// O atalho do iPhone manda "fase|início|fim;fase|início|fim". Devolve a noite que terminou no dia ds
export const lerNoite = (txt, ds) => {
  const t = (d, h) => Date.parse(`${d}T${h}:00Z`) / 6e4, hm = (x) => new Date(x * 6e4).toISOString().slice(11, 16);
  const l = [...String(txt).matchAll(/([^|;]*)\|\s*(\d{4}-\d\d-\d\d) (\d\d:\d\d)\s*\|\s*(\d{4}-\d\d-\d\d) (\d\d:\d\d)/g)]
    .filter((x) => x[1].trim() && !/acord|awake|cama|bed/.test(semAcento(x[1])))
    .map((x) => [t(x[2], x[3]), t(x[4], x[5])]).filter(([a, b]) => b > a).sort((a, b) => a[0] - b[0]);
  const blocos = [];
  for (const [a, b] of l) {
    const u = blocos[blocos.length - 1];
    if (u && a - u.b <= 120) { u.min += Math.max(0, b - Math.max(a, u.b)); u.b = Math.max(u.b, b); } // relógio e iPhone podem repetir o mesmo trecho
    else blocos.push({ a, b, min: b - a });
  }
  const n = blocos.filter((x) => x.min >= 120 && new Date(x.b * 6e4).toISOString().slice(0, 10) === ds).sort((x, y) => y.min - x.min)[0];
  return n ? { dormiu: hm(n.a), acordou: hm(n.b), min: n.min, auto: true } : null;
};

// ── Treino avisado pelo relógio: qual dos cadastrados foi? { qual: true } quando só a dona sabe ──
export const treinoDoDia = (ts, ds) => {
  const dia = ts.filter((t) => (t.dias || []).includes(dow(ds)));
  if (!dia.length && ts.some((t) => t.feitos?.[ds])) return {};
  const l = (dia.length ? dia : ts).filter((t) => !t.feitos?.[ds]);
  return l.length === 1 ? { id: l[0].id } : l.length ? { qual: true } : {};
};

// ── Dinheiro: mesmas contas da tela Mensal do dashboard ──
const TRANSF = "__transferencia__";
export const semAcento = (s) => String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
export const ciclo = (ds) => { // do dia 15 ao dia 14 do mês seguinte
  const a = +ds.slice(0, 4), m = +ds.slice(5, 7) - 1;
  return +ds.slice(8) >= 15 ? { mi: m, ano: a } : m ? { mi: m - 1, ano: a } : { mi: 11, ano: a - 1 };
};
export const fimCiclo = ({ mi, ano }) => iso(new Date(ano, mi + 1, 14, 12));
export const iniCiclo = ({ mi, ano }) => iso(new Date(ano, mi, 15, 12));
export const outroCiclo = ({ mi, ano }, n) => { const r = ano * 12 + mi + n; return { mi: ((r % 12) + 12) % 12, ano: Math.floor(r / 12) }; };
export const chave = (c, cid, sid) => `${c.mi}_${c.ano}_${cid}${sid ? `__${sid}` : ""}`;
export const resumo = (fin, c) => {
  const cats = fin.categorias || [], orc = fin.orcData || {}, a = iniCiclo(c), b = fimCiclo(c);
  const inv = (cats.find((x) => x.id === fin.invest?.catId) || cats.find((x) => semAcento(x.nome).trim().startsWith("invest") && x.tipo === "despesa"))?.id;
  const l = (fin.extrato || []).filter((e) => e.categoriaId !== TRANSF && e.data >= a && e.data <= b);
  const real = (cid, f = () => true) => l.filter((e) => e.categoriaId === cid && f(e)).reduce((s, e) => s + (cid === inv ? -e.valor : Math.abs(e.valor)), 0);
  const lista = cats.map((x) => {
    const subs = (x.subcategorias || []).map((s) => ({ id: s.id, nome: s.nome, prev: orc[chave(c, x.id, s.id)] || 0, real: real(x.id, (e) => e.subcategoriaId === s.id) }));
    const solto = { id: "", nome: subs.length ? "Sem subcategoria" : x.nome, prev: orc[chave(c, x.id)] || 0, real: real(x.id, (e) => !subs.some((s) => s.id === e.subcategoriaId)) };
    return { id: x.id, nome: x.nome, cor: x.cor, tipo: x.id === inv ? "invest" : x.tipo, linhas: [...subs, solto], prev: [...subs, solto].reduce((s, y) => s + y.prev, 0), real: real(x.id) };
  });
  const soma = (t, k) => lista.filter((x) => x.tipo === t).reduce((s, x) => s + x[k], 0);
  const tot = {};
  for (const t of ["despesa", "receita", "invest"]) tot[t] = { prev: soma(t, "prev"), real: soma(t, "real") };
  return { lista, ...tot, semCat: l.filter((e) => !cats.some((x) => x.id === e.categoriaId)).length };
};
export const lerValor = (s) => {
  let t = String(s).replace(/[^\d.,-]/g, "").replace(/-/g, "");
  if (t.includes(",")) t = t.replace(/\./g, "").replace(",", ".");
  else { const p = t.split("."); if (p.length > 2 || (p.length === 2 && p[1].length === 3)) t = p.join(""); }
  return Math.round((parseFloat(t) || 0) * 100) / 100;
};
// Livre de verdade: saldo das contas (sem reservas) + previsto que falta entrar − previsto que falta sair
export const saldo = (fin) => {
  const v = {}, ini = {};
  for (const b of fin.bancos || []) { v[b.id] = b.saldoInicial || 0; ini[b.id] = b.dataInicial || ""; }
  for (const e of fin.extrato || []) {
    if (ini[e.bancoId] && e.data && e.data < ini[e.bancoId]) continue;
    if (e.bancoId in v) v[e.bancoId] += e.valor;
    const p = e.transferenciaParaId;
    if (e.categoriaId === TRANSF && p in v && (!ini[p] || !e.data || e.data >= ini[p])) v[p] += Math.abs(e.valor);
  }
  const reserva = (b) => (typeof b.foraDoTotal === "boolean" ? b.foraDoTotal : /^\s*reserva/i.test(b.nome || ""));
  return (fin.bancos || []).reduce((s, b) => (reserva(b) ? s : s + v[b.id]), 0);
};
export const livre = (r, sal) => {
  const falta = (f) => r.lista.filter(f).map((c) => ({ nome: c.nome, v: Math.round((c.prev - c.real) * 100) / 100 })).filter((c) => c.v > 0).sort((a, b) => b.v - a.v);
  const sair = falta((c) => c.tipo !== "receita"), entrar = falta((c) => c.tipo === "receita"), soma = (l) => l.reduce((s, c) => s + c.v, 0);
  return { sal, sair, entrar, livre: Math.round((sal + soma(entrar) - soma(sair)) * 100) / 100 };
};
