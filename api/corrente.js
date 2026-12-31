// api/corrente.js
// Jogo Corrente dos Musicais: dados do jogo (GET) e ranking do mês e recordes (POST).
//
// GET: devolve só os musicais e elencos que entram no jogo, já prontos. É bem mais
// leve que o índice da Home, e a Vercel guarda a resposta por 1 hora. Por isso, um
// elenco corrigido pode levar cerca de 1 hora para aparecer no jogo.
//
// Só o servidor grava em correnteRanking/{mes}/participantes/{uid}. Antes de gravar,
// confere se a corrente enviada existe mesmo nos elencos do MCDb.
// Uma função só, com "acao" no corpo, para poupar o limite de 12 funções da Vercel.
//
// Variável de ambiente usada (já existe na Vercel): FIREBASE_SERVICE_ACCOUNT

const { FieldValue } = require("firebase-admin/firestore");
const { db, auth } = require("./_firebaseAdmin");
const ALIASES = require("../src/aliases.json");

// Recordes de todos os tempos: ficam no mesmo formato dos meses, com o id "geral".
// Só contam as marcas feitas a partir deste mês (dezembro de 2026 foi teste).
const GERAL = "geral";
const INICIO_RECORDES = "2027-01";

const MINIMO = 6; // mesmo valor de src/jogo/rankingCorrente.js

function erro(res, status, mensagem) {
  return res.status(status).json({ erro: mensagem });
}

// Confere o token do Google enviado pelo navegador. Devolve { uid, ... } ou null.
async function lerUsuario(req) {
  const cabecalho = req.headers.authorization || "";
  const token = cabecalho.startsWith("Bearer ") ? cabecalho.slice(7) : "";
  if (!token) return null;
  try {
    return await auth().verifyIdToken(token);
  } catch {
    return null;
  }
}

// Mês no horário de Brasília, ex.: "2026-12"
function mesAtual() {
  const partes = new Intl.DateTimeFormat("en-US", { timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit" }).formatToParts(new Date());
  const valor = (tipo) => partes.find((p) => p.type === tipo).value;
  return `${valor("year")}-${valor("month")}`;
}

// Mesma leitura do src/indiceHome.js: o índice pode estar dividido em partes.
async function lerItensDoIndice() {
  const indices = db().collection("indices");
  const primeira = await indices.doc("home").get();
  if (!primeira.exists) throw new Error("indices/home não encontrado");
  const { itens = [], partes = 1 } = primeira.data();
  const outras = await Promise.all(
    Array.from({ length: Math.max(0, partes - 1) }, (_, i) => indices.doc(`home-${i + 2}`).get())
  );
  return itens.concat(...outras.map((s) => (s.exists ? s.data().itens || [] : [])));
}

async function enviarDados(res) {
  const { prepararDados } = await import("../src/jogo/motorCorrente.js");
  const dados = prepararDados(await lerItensDoIndice(), ALIASES);
  res.setHeader("Cache-Control", "public, max-age=300, s-maxage=3600, stale-while-revalidate=604800");
  return res.status(200).json(dados);
}

async function registrar(usuario, corpo, res) {
  const { conferirCorrente } = await import("../src/jogo/motorCorrente.js");
  const pontos = conferirCorrente(corpo.elos, await lerItensDoIndice(), ALIASES);
  if (pontos === null) return erro(res, 400, "Não conseguimos conferir essa corrente. Atualize a página e jogue de novo.");
  if (pontos < MINIMO) return erro(res, 400, `O ranking começa em ${MINIMO} acertos.`);

  const usuarioSnap = await db().collection("usuarios").doc(usuario.uid).get();
  const dados = usuarioSnap.exists ? usuarioSnap.data() : {};
  if (dados.banido === true) return erro(res, 403, "Esta conta não pode participar do ranking.");

  const mes = mesAtual();
  const refDe = (quadro) => db().collection("correnteRanking").doc(quadro).collection("participantes").doc(usuario.uid);
  const refMes = refDe(mes), refGeral = refDe(GERAL);
  const melhor = await db().runTransaction(async (t) => {
    const pontosDe = (s) => (s.exists ? s.get("pontos") || 0 : 0);
    const noMes = pontosDe(await t.get(refMes));
    const noGeral = pontosDe(await t.get(refGeral));
    const registro = {
      pontos,
      nome: dados.nomeCustom || dados.nome || usuario.name || "Anônimo",
      foto: dados.fotoCustom || dados.foto || usuario.picture || "",
      em: FieldValue.serverTimestamp(),
    };
    if (mes >= INICIO_RECORDES && pontos > noGeral) t.set(refGeral, registro);
    if (pontos <= noMes) return noMes;
    t.set(refMes, registro);
    return pontos;
  });
  return res.status(200).json({ ok: true, pontos: melhor });
}

// Sai de todos os meses e dos recordes. Usada também na exclusão de conta (LGPD).
async function apagarMinhas(usuario, res) {
  // listDocuments() traz os meses mesmo sem documento próprio (só com a subcoleção)
  const meses = await db().collection("correnteRanking").listDocuments();
  await Promise.all(meses.map((m) => m.collection("participantes").doc(usuario.uid).delete()));
  return res.status(200).json({ ok: true });
}

module.exports = async (req, res) => {
  if (req.method === "GET") {
    try {
      return await enviarDados(res);
    } catch (e) {
      console.error("api/corrente (dados):", e);
      return erro(res, 500, "Não foi possível montar o jogo agora.");
    }
  }
  if (req.method !== "POST") return erro(res, 405, "Use GET ou POST.");

  const usuario = await lerUsuario(req);
  if (!usuario) return erro(res, 401, "Entre com a sua conta para continuar.");

  let corpo;
  try {
    corpo = typeof req.body === "string" ? JSON.parse(req.body) : (req.body || {});
  } catch {
    return erro(res, 400, "Pedido inválido.");
  }

  try {
    switch (corpo.acao) {
      case "registrar":
        return await registrar(usuario, corpo, res);
      case "apagarMinhas":
        return await apagarMinhas(usuario, res);
      default:
        return erro(res, 400, "Ação desconhecida.");
    }
  } catch (e) {
    console.error("api/corrente:", e);
    return erro(res, 500, "Algo deu errado no servidor. Tente de novo.");
  }
};
