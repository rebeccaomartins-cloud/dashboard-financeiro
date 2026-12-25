// Conversa com o Firebase. O orçamento e os lançamentos ficam em financeiro/dados (o mesmo do Meu Financeiro);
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
// Só os campos editados do orçamento: nada mais do dashboard é tocado
export const gravarOrc = (mud) => {
  const [p, ...r] = Object.entries(mud).map(([k, v]) => [new F.FieldPath("orcData", k), v]);
  return p ? F.updateDoc(DADOS, ...p, ...r.flat()) : Promise.resolve();
};
export const lancar = (lista, item) => F.updateDoc(DADOS, { [lista]: F.arrayUnion(item) });
export const tirar = (lista, item) => F.updateDoc(DADOS, { [lista]: F.arrayRemove(item) });
// Autorização da agenda: vale por cerca de 1 hora
export const autorizarAgenda = async () => {
  const p = new A.GoogleAuthProvider();
  p.addScope("https://www.googleapis.com/auth/calendar.events");
  p.setCustomParameters({ login_hint: auth.currentUser.email });
  return A.GoogleAuthProvider.credentialFromResult(await A.reauthenticateWithPopup(auth.currentUser, p)).accessToken;
};
