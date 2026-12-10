// src/visoesApi.js
// Funções compartilhadas da "Visão da plateia":
// reduzir a foto no navegador e conversar com a função /api/visoes.
// ATENÇÃO: a /api/visoes só funciona no site publicado, não no localhost.

import { auth } from "./firebase";

export const MAX_COMENTARIO = 180;

export const AVALIACOES = [
  { valor: "otima", rotulo: "Ótima", cor: "#1f6b43", fundo: "#e3f2e9" },
  { valor: "boa", rotulo: "Boa", cor: "#0a2c59", fundo: "#e6ecf5" },
  { valor: "parcial", rotulo: "Parcial", cor: "#7a5c00", fundo: "#fcf0c8" },
  { valor: "ruim", rotulo: "Ruim", cor: "#9b2f22", fundo: "#fbe6e2" },
];

export function infoAvaliacao(valor) {
  return AVALIACOES.find((a) => a.valor === valor) || AVALIACOES[1];
}

// "dez/2026"
export function mesAno(ts) {
  const d = ts && typeof ts.toDate === "function" ? ts.toDate() : null;
  if (!d) return "";
  return d
    .toLocaleDateString("pt-BR", { month: "short", year: "numeric" })
    .replace(".", "")
    .replace(" de ", "/");
}

export function milis(ts) {
  return ts && typeof ts.toMillis === "function" ? ts.toMillis() : 0;
}

// Texto "Sala 2 · Plateia" (a sala só aparece nos teatros com mais de uma)
export function textoSetor(visao) {
  return [visao.sala, visao.setor].filter(Boolean).join(" · ");
}

// Texto "Fileira F · Assento 12" (vazio se o lugar não tem numeração)
export function textoLugar(visao) {
  return [
    visao.fileira && `Fileira ${visao.fileira}`,
    visao.assento && `Assento ${visao.assento}`,
  ].filter(Boolean).join(" · ");
}

function carregarImagem(url) {
  return new Promise((ok, falha) => {
    const img = new Image();
    img.onload = () => ok(img);
    img.onerror = () => falha(new Error("formato"));
    img.src = url;
  });
}

function desenhar(img, ladoMaximo, qualidade) {
  const escala = Math.min(1, ladoMaximo / Math.max(img.naturalWidth, img.naturalHeight));
  const largura = Math.round(img.naturalWidth * escala);
  const altura = Math.round(img.naturalHeight * escala);
  const canvas = document.createElement("canvas");
  canvas.width = largura;
  canvas.height = altura;
  canvas.getContext("2d").drawImage(img, 0, 0, largura, altura);
  return canvas.toDataURL("image/jpeg", qualidade);
}

// Reduz a foto do celular antes de enviar (a Vercel recusa pedidos acima de 4,5 MB).
// Devolve um "data:image/jpeg;base64,...".
export async function reduzirFoto(arquivo) {
  const url = URL.createObjectURL(arquivo);
  try {
    const img = await carregarImagem(url);
    let resultado = desenhar(img, 1600, 0.85);
    // Se ainda ficou pesada (acima de ~3 MB), tenta menor.
    if (resultado.length * 0.75 > 3 * 1024 * 1024) {
      resultado = desenhar(img, 1280, 0.75);
    }
    return resultado;
  } finally {
    URL.revokeObjectURL(url);
  }
}

async function chamar(corpo) {
  const usuario = auth.currentUser;
  if (!usuario) throw new Error("Entre com a sua conta para continuar.");
  const token = await usuario.getIdToken();

  let resposta;
  try {
    resposta = await fetch("/api/visoes", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(corpo),
    });
  } catch {
    throw new Error("Sem conexão. Confira a internet e tente de novo.");
  }

  const dados = await resposta.json().catch(() => ({}));
  if (!resposta.ok) {
    if (resposta.status === 413) throw new Error("A foto ficou grande demais. Tente outra.");
    throw new Error(dados.erro || "Não foi possível concluir agora. Tente de novo.");
  }
  return dados;
}

export const enviarVisao = (dados) => chamar({ acao: "enviar", ...dados });

// acao: "aprovar" | "aprovarSoFoto" | "recusar" | "apagar"
export const moderarVisao = (acao, visaoId) => chamar({ acao, visaoId });

export const apagarVisao = (visaoId) => chamar({ acao: "apagar", visaoId });

// Para a exclusão de conta (LGPD): apaga todas as visões e fotos da pessoa.
export const apagarTodasMinhasVisoes = () => chamar({ acao: "apagarTodasMinhas" });
