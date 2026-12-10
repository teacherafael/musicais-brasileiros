// api/visoes.js
// "Visão da plateia": fotos da visão do assento enviadas pelo público.
//
// Tudo passa por aqui (enviar, aprovar, recusar, apagar), para que o navegador
// nunca grave direto na coleção "visoes". Uma função só, com "acao" no corpo,
// para não gastar o limite de 12 funções por deploy do plano Hobby da Vercel.
//
// Variáveis de ambiente usadas (já existem na Vercel):
// FIREBASE_SERVICE_ACCOUNT, R2_ACCOUNT_ID, R2_ACCESS_KEY_ID,
// R2_SECRET_ACCESS_KEY, R2_BUCKET_NAME, R2_PUBLIC_URL

const { S3Client, PutObjectCommand, DeleteObjectCommand } = require("@aws-sdk/client-s3");
const sharp = require("sharp");
const { FieldValue } = require("firebase-admin/firestore");
const { db, auth } = require("./_firebaseAdmin");

// Mesmos UIDs de src/admins.js e das regras do Firestore.
const ADMINS = ["LFDNXIXywqQrLsDLobaGzOOmok03", "ddN3y50zE5X56aQPQzhL17hw8m83"];
const AVALIACOES = ["otima", "boa", "parcial", "ruim"];
const LIMITE_POR_DIA = 5;
const MAX_COMENTARIO = 180;
const MAX_BYTES_FOTO = 3.5 * 1024 * 1024; // a Vercel corta pedidos acima de 4,5 MB

const s3 = new S3Client({
  region: "auto",
  endpoint: `https://${process.env.R2_ACCOUNT_ID}.eu.r2.cloudflarestorage.com`,
  credentials: {
    accessKeyId: process.env.R2_ACCESS_KEY_ID,
    secretAccessKey: process.env.R2_SECRET_ACCESS_KEY,
  },
});

function erro(res, status, mensagem) {
  return res.status(status).json({ erro: mensagem });
}

// Limpa um texto vindo do navegador: tira espaços sobrando e corta no tamanho máximo.
function texto(valor, max) {
  return typeof valor === "string" ? valor.trim().replace(/\s+/g, " ").slice(0, max) : "";
}

// Nome de pasta sem acento (alguns ids de teatro têm "ã").
function paraPasta(s) {
  return (
    s
      .normalize("NFD").replace(/[̀-ͯ]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9-]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 60) || "teatro"
  );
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

async function subirParaR2(buffer, chave) {
  await s3.send(new PutObjectCommand({
    Bucket: process.env.R2_BUCKET_NAME,
    Key: chave,
    Body: buffer,
    ContentType: "image/webp",
    CacheControl: "public, max-age=31536000, immutable",
  }));
  return `${process.env.R2_PUBLIC_URL}/${chave}`;
}

// Só apaga arquivos da pasta visoes/ (proteção contra apagar outra coisa do bucket).
async function apagarDoR2(chaves) {
  const lista = (Array.isArray(chaves) ? chaves : [])
    .filter((c) => typeof c === "string" && c.startsWith("visoes/"));
  await Promise.all(
    lista.map((Key) => s3.send(new DeleteObjectCommand({ Bucket: process.env.R2_BUCKET_NAME, Key })))
  );
}

// ─────────────────────────────────────────────────────────────
// Enviar (qualquer pessoa logada)
// ─────────────────────────────────────────────────────────────
async function enviar(usuario, corpo, res) {
  const banco = db();

  const teatroId = texto(corpo.teatroId, 120);
  const teatroNome = texto(corpo.teatroNome, 150);
  const musicalId = texto(corpo.musicalId, 200);
  const sala = texto(corpo.sala, 60); // só nos teatros com mais de uma sala
  const setor = texto(corpo.setor, 40);
  const fileira = texto(corpo.fileira, 10);
  const assento = texto(corpo.assento, 10);
  const avaliacao = AVALIACOES.includes(corpo.avaliacao) ? corpo.avaliacao : "";
  const comentario = texto(corpo.comentario, MAX_COMENTARIO);

  if (!teatroId || !/^[\p{L}\p{N}-]+$/u.test(teatroId) || !teatroNome) {
    return erro(res, 400, "Teatro inválido.");
  }
  if (!musicalId || musicalId.includes("/")) return erro(res, 400, "Escolha o musical.");
  if (!setor) return erro(res, 400, "Informe o setor.");
  if (!avaliacao) return erro(res, 400, "Escolha a avaliação da visão.");
  if (corpo.confirmouRegras !== true) return erro(res, 400, "Confirme as regras da foto.");
  if (typeof corpo.imagemBase64 !== "string" || !corpo.imagemBase64) {
    return erro(res, 400, "A foto é obrigatória.");
  }

  // Limite de envios por pessoa nas últimas 24 horas.
  // (Filtra no código para não precisar de índice composto no Firestore.)
  const umDiaAtras = Date.now() - 24 * 3600 * 1000;
  const minhas = await banco.collection("visoes").where("userId", "==", usuario.uid).get();
  const recentes = minhas.docs.filter((d) => {
    const criado = d.get("criadoEm");
    return criado && typeof criado.toMillis === "function" && criado.toMillis() > umDiaAtras;
  }).length;
  if (recentes >= LIMITE_POR_DIA) {
    return erro(res, 429, `Você já enviou ${LIMITE_POR_DIA} visões nas últimas 24 horas. Tente de novo amanhã.`);
  }

  // O título do musical vem do banco, não do navegador.
  const musicalSnap = await banco.collection("musicais").doc(musicalId).get();
  if (!musicalSnap.exists) return erro(res, 400, "Musical não encontrado.");
  const musicalTitulo = musicalSnap.get("titulo") || "";

  const usuarioSnap = await banco.collection("usuarios").doc(usuario.uid).get();
  const dadosUsuario = usuarioSnap.exists ? usuarioSnap.data() : {};
  const userNome = dadosUsuario.nomeCustom || dadosUsuario.nome || usuario.name || "Anônimo";
  const userFoto = dadosUsuario.fotoCustom || dadosUsuario.foto || "";

  // Foto
  const base64 = corpo.imagemBase64.replace(/^data:image\/[a-z0-9+.-]+;base64,/i, "");
  const original = Buffer.from(base64, "base64");
  if (original.length > MAX_BYTES_FOTO) {
    return erro(res, 413, "A foto ficou grande demais. Tente outra.");
  }

  let meta;
  try {
    meta = await sharp(original).metadata();
  } catch {
    return erro(res, 400, "Não conseguimos ler essa foto. Tente outra.");
  }
  if (!meta.width || !meta.height || Math.max(meta.width, meta.height) < 400) {
    return erro(res, 400, "A foto está pequena demais.");
  }

  // Sem .withMetadata(): o sharp descarta os dados do celular (inclusive localização).
  const [grande, pequena] = await Promise.all([
    sharp(original).rotate()
      .resize({ width: 1200, height: 1200, fit: "inside", withoutEnlargement: true })
      .webp({ quality: 80 }).toBuffer(),
    sharp(original).rotate()
      .resize({ width: 480, height: 480, fit: "inside", withoutEnlargement: true })
      .webp({ quality: 78 }).toBuffer(),
  ]);

  const sufixo = Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  const base = `visoes/${paraPasta(teatroId)}/${sufixo}`;
  const chavesR2 = [`${base}-1200.webp`, `${base}-480.webp`];

  const [fotoGrande, fotoPequena] = await Promise.all([
    subirParaR2(grande, chavesR2[0]),
    subirParaR2(pequena, chavesR2[1]),
  ]);

  const ref = banco.collection("visoes").doc();
  try {
    await ref.set({
      teatroId,
      teatroNome,
      musicalId,
      musicalTitulo,
      sala,
      setor,
      fileira,
      assento,
      avaliacao,
      comentario,
      fotoGrande,
      fotoPequena,
      chavesR2,
      userId: usuario.uid,
      userNome,
      userFoto,
      status: "pendente",
      criadoEm: FieldValue.serverTimestamp(),
    });
  } catch (e) {
    // Se a gravação falhar, não deixa foto solta no R2.
    await apagarDoR2(chavesR2).catch(() => {});
    throw e;
  }

  return res.status(200).json({ ok: true, id: ref.id });
}

// ─────────────────────────────────────────────────────────────
// Aprovar (só admin). soFoto = true apaga o comentário e aprova a foto.
// ─────────────────────────────────────────────────────────────
async function aprovar(usuario, corpo, res, soFoto) {
  if (!ADMINS.includes(usuario.uid)) return erro(res, 403, "Só admin pode aprovar.");

  const visaoId = texto(corpo.visaoId, 100);
  if (!visaoId) return erro(res, 400, "Visão inválida.");

  const banco = db();
  const ref = banco.collection("visoes").doc(visaoId);
  const snap = await ref.get();
  if (!snap.exists) return erro(res, 404, "Essa visão não existe mais.");
  const dados = snap.data();

  const mudancas = { status: "aprovado", aprovadoEm: FieldValue.serverTimestamp() };
  if (soFoto) mudancas.comentario = "";
  await ref.update(mudancas);

  // Avisa a pessoa pelo sino do site (só na primeira aprovação).
  if (dados.status !== "aprovado" && dados.userId) {
    await banco.collection("notificacoes").doc(dados.userId).collection("itens").add({
      tipo: "comunicado",
      texto: `Sua visão da plateia foi aprovada: ${dados.teatroNome}. Obrigado por ajudar!`,
      link: `/teatro/${dados.teatroId}`,
      lida: false,
      data: FieldValue.serverTimestamp(),
    }).catch(() => {});
  }

  return res.status(200).json({ ok: true });
}

// ─────────────────────────────────────────────────────────────
// Recusar / apagar uma visão (admin ou o próprio autor)
// ─────────────────────────────────────────────────────────────
async function apagar(usuario, corpo, res) {
  const visaoId = texto(corpo.visaoId, 100);
  if (!visaoId) return erro(res, 400, "Visão inválida.");

  const ref = db().collection("visoes").doc(visaoId);
  const snap = await ref.get();
  if (!snap.exists) return res.status(200).json({ ok: true }); // já tinha sido apagada
  const dados = snap.data();

  if (dados.userId !== usuario.uid && !ADMINS.includes(usuario.uid)) {
    return erro(res, 403, "Você só pode apagar as suas próprias visões.");
  }

  await apagarDoR2(dados.chavesR2);
  await ref.delete();
  return res.status(200).json({ ok: true });
}

// ─────────────────────────────────────────────────────────────
// Apagar todas as visões da pessoa (usado na exclusão de conta, LGPD)
// ─────────────────────────────────────────────────────────────
async function apagarTodasMinhas(usuario, res) {
  const snap = await db().collection("visoes").where("userId", "==", usuario.uid).get();
  for (const d of snap.docs) {
    await apagarDoR2(d.get("chavesR2")).catch(() => {});
    await d.ref.delete();
  }
  return res.status(200).json({ ok: true, apagadas: snap.size });
}

module.exports = async (req, res) => {
  if (req.method !== "POST") return erro(res, 405, "Use POST.");

  if (!process.env.R2_ACCESS_KEY_ID || !process.env.R2_SECRET_ACCESS_KEY) {
    return erro(res, 500, "Credenciais do R2 não configuradas na Vercel.");
  }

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
      case "enviar":
        return await enviar(usuario, corpo, res);
      case "aprovar":
        return await aprovar(usuario, corpo, res, false);
      case "aprovarSoFoto":
        return await aprovar(usuario, corpo, res, true);
      case "recusar":
      case "apagar":
        return await apagar(usuario, corpo, res);
      case "apagarTodasMinhas":
        return await apagarTodasMinhas(usuario, res);
      default:
        return erro(res, 400, "Ação desconhecida.");
    }
  } catch (e) {
    console.error("api/visoes:", e);
    return res.status(500).json({ erro: "Algo deu errado no servidor. Tente de novo.", detalhe: String(e) });
  }
};
