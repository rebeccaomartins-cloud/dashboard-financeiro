// Google Agenda: envia os compromissos com aviso e traz os que já estão lá
import { D, hoje, mais, ocorre, repete } from "./regras.js";
const API = "https://www.googleapis.com/calendar/v3/calendars/primary/events";
const BY = ["SU","MO","TU","WE","TH","FR","SA"];
const fuso = () => Intl.DateTimeFormat().resolvedOptions().timeZone;
const utc = (ds, h) => new Date(`${ds}T${h}:00`).toISOString().replace(/[-:]|\.\d+/g, "");
const quer = (t) => !!(t.aviso && t.data && t.hora);
export const assinatura = (t) => JSON.stringify([t.titulo, t.data, t.hora, t.fim || "", t.repete || "nao", t.dias || [], t.ate || "", t.nota || "", t.aviso]);
export const pendentes = (plano) => Object.entries(plano.tarefas || {}).filter(([, t]) => (quer(t) ? t.gs !== assinatura(t) : !!t.gs)).length + Object.keys(plano.apagarG || {}).length;
export const inicio = (t) => { let d = t.data; if (repete(t)) for (let i = 0; i < 62 && !ocorre({ ...t, feitas: {} }, d); i++) d = mais(d, 1); return d; };
export const evento = (id, t) => {
  const ini = inicio(t), [h, m] = t.hora.split(":").map(Number);
  let fimD = ini, fimH = t.fim;
  if (!fimH || fimH <= t.hora) { fimH = `${String((h + 1) % 24).padStart(2, "0")}:${String(m).padStart(2, "0")}`; if (h === 23) fimD = mais(ini, 1); }
  const e = {
    id, status: "confirmed", summary: t.titulo, description: t.nota || "",
    start: { dateTime: `${ini}T${t.hora}:00`, timeZone: fuso() }, end: { dateTime: `${fimD}T${fimH}:00`, timeZone: fuso() },
    reminders: { useDefault: false, overrides: [{ method: "popup", minutes: +t.aviso }] },
    extendedProperties: { private: { meuPlano: "1" } }, recurrence: [],
  };
  if (repete(t)) {
    const n = +t.data.slice(8);
    let r = { dia: "FREQ=DAILY", semana: "FREQ=WEEKLY;BYDAY=" + (t.dias || []).map((d) => BY[d]).join(","),
      mes: "FREQ=MONTHLY;" + (n > 28 ? `BYMONTHDAY=${Array.from({ length: n - 27 }, (_, i) => 28 + i).join(",")};BYSETPOS=-1` : `BYMONTHDAY=${n}`) }[t.repete];
    if (t.ate) r += `;UNTIL=${utc(t.ate, "23:59")}`;
    e.recurrence = ["RRULE:" + r];
  }
  return e;
};
export const idDoDia = (id, t, ds) => `${id}_${utc(ds, t.hora)}`;

const pedir = async (tk, metodo, url, corpo) => {
  const r = await fetch(url, { method: metodo, headers: { Authorization: "Bearer " + tk, ...(corpo ? { "Content-Type": "application/json" } : {}) }, body: corpo && JSON.stringify(corpo) });
  if (r.ok) return r.status === 204 ? null : r.json();
  const j = await r.json().catch(() => ({}));
  throw Object.assign(new Error(j.error?.message || "erro " + r.status), { status: r.status });
};
const apagar = (tk, id) => pedir(tk, "DELETE", `${API}/${id}`).catch((e) => { if (e.status !== 404 && e.status !== 410) throw e; });

export const sincronizar = async (tk, plano, gravar) => {
  for (const [id, t] of Object.entries(plano.tarefas || {})) {
    if (quer(t)) {
      const s = assinatura(t);
      if (t.gs === s) continue;
      const ev = evento(id, t);
      await pedir(tk, "PUT", `${API}/${id}`, ev).catch((e) => { if (e.status === 404) return pedir(tk, "POST", API, ev); throw e; });
      await gravar({ tarefas: { [id]: { gs: s } } });
    } else if (t.gs) { await apagar(tk, id); await gravar({ tarefas: { [id]: { gs: "" } } }); }
  }
  for (const id of Object.keys(plano.apagarG || {})) { await apagar(tk, id); await gravar({ apagarG: { [id]: null } }); }
  const eventos = [];
  let pg = "";
  do {
    const q = new URLSearchParams({ singleEvents: "true", orderBy: "startTime", maxResults: "250", timeMin: D(mais(hoje(), -31)).toISOString(), timeMax: D(mais(hoje(), 92)).toISOString(), ...(pg && { pageToken: pg }) });
    const r = await pedir(tk, "GET", `${API}?${q}`);
    for (const e of r.items || []) {
      if (e.status === "cancelled" || e.extendedProperties?.private?.meuPlano) continue;
      if (e.start.date) for (let d = e.start.date, i = 0; d < e.end.date && i < 60; d = mais(d, 1), i++) eventos.push({ ds: d, titulo: e.summary || "Sem título", hora: "" });
      else { const a = new Date(e.start.dateTime), h = (x) => x.toTimeString().slice(0, 5); eventos.push({ ds: `${a.getFullYear()}-${String(a.getMonth() + 1).padStart(2, "0")}-${String(a.getDate()).padStart(2, "0")}`, titulo: e.summary || "Sem título", hora: h(a), fim: h(new Date(e.end.dateTime)) }); }
    }
    pg = r.nextPageToken;
  } while (pg);
  return eventos;
};
