// Conversa com o Firebase. O orçamento e os lançamentos ficam em financeiro/dados;
// todo o resto do planejamento fica em financeiro/planejamento.
const V = "https://www.gstatic.com/firebasejs/10.12.0/";
const [{ initializeApp }, A, F] = await Promise.all([import(V + "firebase-app.js"), import(V + "firebase-auth.js"), import(V + "firebase-firestore.js")]);
const app = initializeApp({
  apiKey: "AIzaSyCGUExdIhHlDWcjoluqsuUXbTxhKIWt0zI",
  authDomain: "gestao-financeira-86bfd.firebaseapp.com",
  projectId: "gestao-financeira-86bfd",
  storageBucket: "gestao-financeira-86bfd.firebasestorage.app",
  messagingSenderId: "220305154513",
  appId: "1:220305154513:web:99f66ce834eb1c80bd80f0",
});
// Guarda uma cópia no aparelho: abre sem internet e envia o que foi marcado quando ela voltar
const db = F.initializeFirestore(app, { localCache: F.persistentLocalCache({ tabManager: F.persistentMultipleTabManager() }) });
const auth = A.getAuth(app);
const DADOS = F.doc(db, "financeiro", "dados"), PLANO = F.doc(db, "financeiro", "planejamento");

export const aoEntrar = (cb) => A.onAuthStateChanged(auth, cb);
export const entrar = () => {
  const p = new A.GoogleAuthProvider();
  p.setCustomParameters({ prompt: "select_account" });
  return A.signInWithPopup(auth, p);
};
export const sair = async () => {
  await A.signOut(auth);
  await F.terminate(db);
  await F.clearIndexedDbPersistence(db).catch(() => {});
};
export const ouvir = (cb) => {
  const um = (ref, nome) => F.onSnapshot(ref, { includeMetadataChanges: true },
    (s) => cb(nome, { existe: s.exists(), dados: s.data() || {}, local: s.metadata.fromCache, pendente: s.metadata.hasPendingWrites }),
    (e) => cb(nome, { erro: e.code }));
  const p = [um(DADOS, "fin"), um(PLANO, "plano")];
  return () => p.forEach((f) => f());
};
// Caixa de entrada do Apple Watch: o atalho do iPhone grava aqui, o app lê e apaga
export const ouvirRelogio = (cb, erro) => F.onSnapshot(F.collection(db, "entrada"), (s) => cb(s.docs.map((d) => ({ id: d.id, noite: d.data().noite }))), (e) => erro(e.code));
export const apagarEntrada = (id) => F.deleteDoc(F.doc(db, "entrada", id));
export const ENDERECO = `https://firestore.googleapis.com/v1/projects/${app.options.projectId}/databases/(default)/documents/entrada/sono-`;
// null apaga o campo
const preparar = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) =>
  [k, v === null ? F.deleteField() : v && typeof v === "object" && !Array.isArray(v) ? preparar(v) : v]));
export const gravarPlano = (mudanca) => F.setDoc(PLANO, preparar(mudanca), { merge: true });
export const lancar = (lista, item) => F.updateDoc(DADOS, { [lista]: F.arrayUnion(item) });
export const tirar = (lista, item) => F.updateDoc(DADOS, { [lista]: F.arrayRemove(item) });
// Autorização da agenda: vale por cerca de 1 hora
export const autorizarAgenda = async () => {
  const p = new A.GoogleAuthProvider();
  p.addScope("https://www.googleapis.com/auth/calendar.events");
  p.setCustomParameters({ login_hint: auth.currentUser.email });
  return A.GoogleAuthProvider.credentialFromResult(await A.reauthenticateWithPopup(auth.currentUser, p)).accessToken;
};
// Leitura e gravação das telas do dinheiro (financeiro.jsx)
export const fin = {
  // Sempre da nuvem, nunca da cópia do aparelho. Antes, espera subir um gasto recém-lançado pelo app
  ler: async () => {
    await Promise.race([F.waitForPendingWrites(db), new Promise((r) => setTimeout(r, 5000))]);
    const s = await F.getDocFromServer(DADOS);
    return s.exists() ? s.data() : null;
  },
  // Lê o que está na nuvem e grava na mesma operação: ninguém grava por cima sem ver o que mudou
  juntar: (f) => F.runTransaction(db, async (tx) => {
    const s = await tx.get(DADOS), r = f(s.exists() ? s.data() : null);
    if (r.gravar) tx.set(DADOS, r.dados);
    return r.dados;
  }),
  // includeMetadataChanges: avisa também quando um gasto lançado neste aparelho acaba de chegar à nuvem
  ouvir: (cb) => F.onSnapshot(DADOS, { includeMetadataChanges: true }, (s) => { if (s.exists() && !s.metadata.hasPendingWrites && !s.metadata.fromCache) cb(s.data()); }, () => {}),
};
