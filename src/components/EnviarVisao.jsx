// src/components/EnviarVisao.jsx
// Formulário (janela) para enviar a visão de um lugar do teatro.
// Obrigatórios: musical, sala (só nos teatros com "salas" no teatros.js), setor, fileira e assento (a não ser que o lugar não
// tenha numeração), foto, avaliação e a confirmação das regras da foto.

import { useEffect, useMemo, useState } from "react";
import { AVALIACOES, MAX_COMENTARIO, enviarVisao, reduzirFoto } from "../visoesApi";

const rotulo = {
  display: "block",
  fontSize: 14,
  fontWeight: 700,
  color: "#1a1a1a",
  marginBottom: 6,
};

const campo = {
  width: "100%",
  padding: "10px 12px",
  fontSize: 16, // 16 evita o zoom automático do iPhone
  border: "1px solid #d6d6d0",
  borderRadius: 8,
  boxSizing: "border-box",
  fontFamily: "var(--fonte-corpo)",
  background: "#fff",
  color: "#1a1a1a",
};

const bloco = { marginBottom: 18 };

function maiorAno(m) {
  const anos = [...(m.anosNesteTeatro || [])].sort();
  return anos[anos.length - 1] || "";
}

export default function EnviarVisao({ teatro, musicais, visoesExistentes, onFechar, onEnviado }) {
  const [musicalId, setMusicalId] = useState("");
  const [sala, setSala] = useState("");
  const [setor, setSetor] = useState("");
  const [fileira, setFileira] = useState("");
  const [assento, setAssento] = useState("");
  const [semNumeracao, setSemNumeracao] = useState(false);
  const [avaliacao, setAvaliacao] = useState("");
  const [comentario, setComentario] = useState("");
  const [foto, setFoto] = useState("");
  const [preparandoFoto, setPreparandoFoto] = useState(false);
  const [confirmou, setConfirmou] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState("");

  // Trava a rolagem da página enquanto a janela está aberta; Esc fecha.
  useEffect(() => {
    const anterior = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const aoTeclar = (e) => { if (e.key === "Escape" && !enviando) onFechar(); };
    document.addEventListener("keydown", aoTeclar);
    return () => {
      document.body.style.overflow = anterior;
      document.removeEventListener("keydown", aoTeclar);
    };
  }, [onFechar, enviando]);

  const salas = Array.isArray(teatro.salas) ? teatro.salas : [];

  // Musicais deste teatro, os mais recentes primeiro.
  const opcoesMusicais = useMemo(
    () => [...(musicais || [])].sort(
      (a, b) => maiorAno(b).localeCompare(maiorAno(a)) || (a.titulo || "").localeCompare(b.titulo || "", "pt-BR")
    ),
    [musicais]
  );

  // Sugestões de setor a partir das visões já aprovadas neste teatro
  // (no palco variável, só as do musical escolhido; com salas, só as da sala escolhida).
  const setoresSugeridos = useMemo(() => {
    let base = visoesExistentes || [];
    if (teatro.palcoVariavel) base = base.filter((v) => v.musicalId === musicalId);
    if (salas.length) base = base.filter((v) => v.sala === sala);
    const vistos = new Map();
    base.forEach((v) => {
      const s = (v.setor || "").trim();
      if (s && !vistos.has(s.toLowerCase())) vistos.set(s.toLowerCase(), s);
    });
    return [...vistos.values()].sort((a, b) => a.localeCompare(b, "pt-BR"));
  }, [visoesExistentes, musicalId, teatro.palcoVariavel, salas.length, sala]);

  async function escolherFoto(e) {
    const arquivo = e.target.files && e.target.files[0];
    if (!arquivo) return;
    setErro("");
    setPreparandoFoto(true);
    try {
      setFoto(await reduzirFoto(arquivo));
    } catch {
      setFoto("");
      setErro("Não conseguimos abrir essa foto. Tente uma foto em JPG ou PNG.");
    }
    setPreparandoFoto(false);
  }

  const faltando = [];
  if (!musicalId) faltando.push("musical");
  if (salas.length && !sala) faltando.push("sala");
  if (!setor.trim()) faltando.push("setor");
  if (!semNumeracao && (!fileira.trim() || !assento.trim())) faltando.push("fileira e assento");
  if (!foto) faltando.push("foto");
  if (!avaliacao) faltando.push("avaliação");
  if (!confirmou) faltando.push("confirmação das regras");
  const pronto = faltando.length === 0 && !enviando && !preparandoFoto;

  async function enviar() {
    if (!pronto) return;
    setEnviando(true);
    setErro("");
    try {
      await enviarVisao({
        teatroId: teatro.id,
        teatroNome: teatro.nomeOficial,
        musicalId,
        sala: salas.length ? sala : "",
        setor: setor.trim(),
        fileira: semNumeracao ? "" : fileira.trim(),
        assento: semNumeracao ? "" : assento.trim(),
        avaliacao,
        comentario: comentario.trim(),
        confirmouRegras: confirmou,
        imagemBase64: foto,
      });
      onEnviado();
    } catch (e) {
      setErro(e.message);
      setEnviando(false);
    }
  }

  return (
    <div
      onClick={() => { if (!enviando) onFechar(); }}
      style={{
        position: "fixed", inset: 0, zIndex: 1500,
        background: "rgba(0,0,0,0.55)",
        display: "flex", alignItems: "center", justifyContent: "center",
        padding: 16,
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-labelledby="titulo-enviar-visao"
        style={{
          background: "#fff",
          borderRadius: 12,
          width: "100%",
          maxWidth: 520,
          maxHeight: "92vh",
          overflowY: "auto",
          padding: "22px 20px",
          boxSizing: "border-box",
          fontFamily: "var(--fonte-corpo)",
        }}
      >
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 12, marginBottom: 4 }}>
          <h2 id="titulo-enviar-visao" style={{ fontFamily: "var(--fonte-titulo)", fontSize: 22, color: "#0a2c59", margin: 0 }}>
            Enviar minha visão
          </h2>
          <button
            onClick={onFechar}
            disabled={enviando}
            style={{ background: "none", border: "none", fontSize: 14, color: "#555", cursor: "pointer", padding: 4 }}
          >
            Fechar
          </button>
        </div>
        <p style={{ fontSize: 14, color: "#666", margin: "0 0 20px" }}>{teatro.nomeOficial}</p>

        {opcoesMusicais.length === 0 ? (
          <p style={{ fontSize: 15, color: "#555" }}>
            Este teatro ainda não tem musicais no acervo do MCDb, então ainda não dá para enviar visões aqui.
          </p>
        ) : (
          <>
            {/* Musical */}
            <div style={bloco}>
              <label htmlFor="visao-musical" style={rotulo}>Qual musical você assistiu?</label>
              <select id="visao-musical" value={musicalId} onChange={(e) => setMusicalId(e.target.value)} style={campo}>
                <option value="">Escolha o musical</option>
                {opcoesMusicais.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.titulo}{m.anosNesteTeatro && m.anosNesteTeatro.length ? ` (${m.anosNesteTeatro.join(", ")})` : ""}
                  </option>
                ))}
              </select>
            </div>

            {/* Sala (só nos teatros com mais de uma) */}
            {salas.length > 0 && (
              <div style={bloco}>
                <label htmlFor="visao-sala" style={rotulo}>Em qual sala?</label>
                <select id="visao-sala" value={sala} onChange={(e) => setSala(e.target.value)} style={campo}>
                  <option value="">Escolha a sala</option>
                  {salas.map((s) => <option key={s} value={s}>{s}</option>)}
                </select>
              </div>
            )}

            {/* Lugar */}
            <div style={bloco}>
              <label htmlFor="visao-setor" style={rotulo}>Setor</label>
              <input
                id="visao-setor"
                list="visao-setores-sugeridos"
                value={setor}
                onChange={(e) => setSetor(e.target.value)}
                maxLength={40}
                placeholder="Ex.: Plateia, Balcão, Frisa"
                style={campo}
              />
              <datalist id="visao-setores-sugeridos">
                {setoresSugeridos.map((s) => <option key={s} value={s} />)}
              </datalist>
            </div>

            <div style={{ ...bloco, display: "flex", gap: 12 }}>
              <div style={{ flex: 1 }}>
                <label htmlFor="visao-fileira" style={rotulo}>Fileira</label>
                <input
                  id="visao-fileira"
                  value={fileira}
                  onChange={(e) => setFileira(e.target.value)}
                  maxLength={10}
                  disabled={semNumeracao}
                  placeholder="Ex.: F"
                  style={{ ...campo, opacity: semNumeracao ? 0.5 : 1 }}
                />
              </div>
              <div style={{ flex: 1 }}>
                <label htmlFor="visao-assento" style={rotulo}>Assento</label>
                <input
                  id="visao-assento"
                  value={assento}
                  onChange={(e) => setAssento(e.target.value)}
                  maxLength={10}
                  disabled={semNumeracao}
                  placeholder="Ex.: 12"
                  style={{ ...campo, opacity: semNumeracao ? 0.5 : 1 }}
                />
              </div>
            </div>
            <label style={{ display: "flex", gap: 8, alignItems: "center", fontSize: 14, color: "#333", margin: "-8px 0 18px", cursor: "pointer" }}>
              <input type="checkbox" checked={semNumeracao} onChange={(e) => setSemNumeracao(e.target.checked)} />
              Este lugar não tem fileira nem número
            </label>

            {/* Foto */}
            <div style={bloco}>
              <span style={rotulo}>Foto da sua visão</span>
              <div
                style={{
                  background: "#f7f5ee",
                  borderLeft: "4px solid #F5C518",
                  borderRadius: 6,
                  padding: "10px 14px",
                  fontSize: 14,
                  color: "#333",
                  lineHeight: 1.5,
                  marginBottom: 10,
                }}
              >
                Tire a foto antes do espetáculo começar ou no intervalo, nunca durante a apresentação.
                Não use zoom: a foto tem que mostrar o palco do jeito que você via do seu lugar. Não mostre o rosto de ninguém. Cabeças de costas, na frente, tudo bem: é isso que
                mostra se alguém atrapalha a visão.
              </div>
              <input type="file" accept="image/*" onChange={escolherFoto} style={{ fontSize: 15 }} />
              {preparandoFoto && <p style={{ fontSize: 14, color: "#888", margin: "8px 0 0" }}>Preparando a foto...</p>}
              {foto && !preparandoFoto && (
                <img
                  src={foto}
                  alt="Prévia da foto"
                  style={{ width: "100%", maxHeight: 260, objectFit: "contain", background: "#1a1a1a", borderRadius: 8, marginTop: 10, display: "block" }}
                />
              )}
            </div>

            {/* Avaliação */}
            <div style={bloco}>
              <span style={rotulo}>Como é a visão deste lugar?</span>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(100px, 1fr))", gap: 8 }}>
                {AVALIACOES.map((a) => {
                  const ativo = avaliacao === a.valor;
                  return (
                    <button
                      key={a.valor}
                      type="button"
                      onClick={() => setAvaliacao(a.valor)}
                      aria-pressed={ativo}
                      style={{
                        padding: "10px 8px",
                        borderRadius: 8,
                        border: ativo ? `2px solid ${a.cor}` : "1px solid #d6d6d0",
                        background: ativo ? a.fundo : "#fff",
                        color: ativo ? a.cor : "#333",
                        fontSize: 15,
                        fontWeight: 700,
                        cursor: "pointer",
                        fontFamily: "var(--fonte-corpo)",
                      }}
                    >
                      {a.rotulo}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Comentário */}
            <div style={bloco}>
              <label htmlFor="visao-comentario" style={rotulo}>
                Comentário <span style={{ fontWeight: 400, color: "#888" }}>(opcional)</span>
              </label>
              <textarea
                id="visao-comentario"
                value={comentario}
                onChange={(e) => setComentario(e.target.value.slice(0, MAX_COMENTARIO))}
                maxLength={MAX_COMENTARIO}
                rows={3}
                placeholder="Ex.: dá para ver o palco inteiro, mas a coluna da esquerda tapa um pouco a lateral."
                style={{ ...campo, resize: "vertical" }}
              />
              <div style={{ display: "flex", justifyContent: "space-between", gap: 12, fontSize: 13, color: "#777", marginTop: 6 }}>
                <span>Este espaço é sobre o lugar onde você sentou, não sobre o espetáculo.</span>
                <span style={{ flexShrink: 0 }}>{comentario.length}/{MAX_COMENTARIO}</span>
              </div>
            </div>

            {/* Confirmação */}
            <label style={{ display: "flex", gap: 10, alignItems: "flex-start", fontSize: 14, color: "#333", lineHeight: 1.5, marginBottom: 18, cursor: "pointer" }}>
              <input
                type="checkbox"
                checked={confirmou}
                onChange={(e) => setConfirmou(e.target.checked)}
                style={{ marginTop: 3, flexShrink: 0 }}
              />
              Confirmo que a foto foi tirada antes do espetáculo começar ou no intervalo, nunca durante a
              apresentação, sem zoom, e que não mostra o rosto de ninguém.
            </label>

            {erro && (
              <p style={{ fontSize: 14, color: "#9b2f22", background: "#fbe6e2", padding: "10px 14px", borderRadius: 8, margin: "0 0 14px" }}>
                {erro}
              </p>
            )}

            <button
              onClick={enviar}
              disabled={!pronto}
              style={{
                width: "100%",
                background: pronto ? "#0a2c59" : "#b9c3d1",
                color: "#fff",
                border: "none",
                borderRadius: 8,
                padding: "12px 16px",
                fontSize: 16,
                fontWeight: 700,
                cursor: pronto ? "pointer" : "default",
                fontFamily: "var(--fonte-corpo)",
              }}
            >
              {enviando ? "Enviando..." : "Enviar"}
            </button>
            {faltando.length > 0 && !enviando && (
              <p style={{ fontSize: 13, color: "#888", margin: "8px 0 0", textAlign: "center" }}>
                Falta: {faltando.join(", ")}
              </p>
            )}
            <p style={{ fontSize: 13, color: "#888", margin: "10px 0 0", textAlign: "center" }}>
              Sua visão passa por aprovação antes de aparecer no site.
            </p>
          </>
        )}
      </div>
    </div>
  );
}
