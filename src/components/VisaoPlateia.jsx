// src/components/VisaoPlateia.jsx
// Faixa "Visão da plateia" na página do teatro: fotos aprovadas da visão de cada
// lugar, enviadas pelo público. Teatro fixo: agrupa por setor.
// Teatro com palcoVariavel (teatros.js): agrupa por musical.
// Teatro com "salas" (teatros.js): o grupo mostra a sala junto com o setor.
// "Procurar pelo meu lugar": filtra as visões já carregadas (nenhuma leitura extra)
// e mostra primeiro a mesma fileira, depois as vizinhas, por proximidade do assento.
// Quem chega pelo link /teatro/ID?enviar=1 (página Teatros) cai direto no formulário;
// se não estiver logado, vê antes o convite para entrar com o Google.

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { collection, getDocs, query, where } from "firebase/firestore";
import { onAuthStateChanged } from "firebase/auth";
import { auth, db } from "../firebase";
import EnviarVisao from "./EnviarVisao";
import { apagarVisao, infoAvaliacao, mesAno, milis, textoLugar, textoSetor } from "../visoesApi";

const maisRecentesPrimeiro = (a, b) => milis(b.criadoEm) - milis(a.criadoEm);

const botaoPrincipal = {
  background: "#F5C518",
  color: "#1a1a1a",
  border: "none",
  borderRadius: 8,
  padding: "12px 18px",
  fontSize: 16,
  fontWeight: 700,
  cursor: "pointer",
  fontFamily: "var(--fonte-corpo)",
};

const botaoTexto = {
  background: "none",
  border: "none",
  padding: 0,
  fontSize: 13,
  color: "#9b2f22",
  cursor: "pointer",
  textAlign: "left",
  fontFamily: "var(--fonte-corpo)",
};

// Até quantas fileiras de distância contam como "vizinhas" na busca.
const MAX_FILEIRAS_VIZINHAS = 2;

const campoBusca = {
  padding: "10px 12px",
  fontSize: 16, // 16 evita o zoom automático do iPhone
  border: "1px solid #d6d6d0",
  borderRadius: 8,
  boxSizing: "border-box",
  fontFamily: "var(--fonte-corpo)",
  background: "#fff",
  color: "#1a1a1a",
};

// Transforma a fileira em algo comparável: número (1, 2, 3...) ou letra (A=1, B=2... Z=26, AA=27).
// Fileiras com outro formato (ex.: "F1", "Camarote") só batem quando são iguais.
function lerFileira(f) {
  const s = (f || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim().toUpperCase();
  if (/^\d+$/.test(s)) return { tipo: "numero", valor: parseInt(s, 10), texto: s };
  if (/^[A-Z]{1,3}$/.test(s)) {
    let valor = 0;
    for (const letra of s) valor = valor * 26 + (letra.charCodeAt(0) - 64);
    return { tipo: "letra", valor, texto: s };
  }
  return { tipo: "outro", valor: null, texto: s };
}

function distanciaFileira(a, b) {
  if (!a.texto || !b.texto) return Infinity;
  if (a.texto === b.texto) return 0;
  if (a.tipo !== "outro" && a.tipo === b.tipo) return Math.abs(a.valor - b.valor);
  return Infinity;
}

function distanciaAssento(assentoDaVisao, assentoBuscado) {
  const a = (assentoDaVisao || "").trim();
  const b = (assentoBuscado || "").trim();
  if (!b) return 0;
  if (/^\d+$/.test(a) && /^\d+$/.test(b)) return Math.abs(parseInt(a, 10) - parseInt(b, 10));
  return a.toUpperCase() === b.toUpperCase() ? 0 : 999;
}

const faixa = {
  display: "flex",
  gap: 14,
  overflowX: "auto",
  paddingBottom: 8,
  scrollSnapType: "x mandatory",
};

export default function VisaoPlateia({ teatro, musicais }) {
  const [usuario, setUsuario] = useState(null);
  const [loginConferido, setLoginConferido] = useState(false);
  const [parametros, setParametros] = useSearchParams();
  const querEnviar = parametros.get("enviar") === "1";
  const secaoRef = useRef(null);
  const [aprovadas, setAprovadas] = useState([]);
  const [minhasPendentes, setMinhasPendentes] = useState([]);
  const [carregando, setCarregando] = useState(true);
  const [formAberto, setFormAberto] = useState(false);
  const [fotoAberta, setFotoAberta] = useState(null);
  const [confirmandoId, setConfirmandoId] = useState(null);
  const [mensagem, setMensagem] = useState(null); // { tipo: "ok" | "erro", texto }
  const [buscaFileira, setBuscaFileira] = useState("");
  const [buscaAssento, setBuscaAssento] = useState("");
  const [buscaSala, setBuscaSala] = useState("");

  const salas = Array.isArray(teatro.salas) ? teatro.salas : [];

  useEffect(() => onAuthStateChanged(auth, (u) => {
    setUsuario(u);
    setLoginConferido(true);
  }), []);

  // O pedido de envio fica no endereço (?enviar=1), então sobrevive ao login.
  useEffect(() => {
    if (!querEnviar || !loginConferido) return;
    if (usuario) {
      setMensagem(null);
      setFormAberto(true);
      setParametros((p) => {
        const novo = new URLSearchParams(p);
        novo.delete("enviar");
        return novo;
      }, { replace: true });
    } else {
      secaoRef.current?.scrollIntoView({ block: "start" });
    }
  }, [querEnviar, loginConferido, usuario, setParametros]);

  // O login mora no Header.jsx, que escuta este aviso.
  const entrar = () => window.dispatchEvent(new Event("mcdb:entrar"));

  function pedirEnvio() {
    if (usuario) {
      setMensagem(null);
      setFormAberto(true);
      return;
    }
    setParametros((p) => {
      const novo = new URLSearchParams(p);
      novo.set("enviar", "1");
      return novo;
    }, { replace: true });
    entrar();
  }

  const carregarAprovadas = useCallback(async () => {
    setCarregando(true);
    try {
      const snap = await getDocs(query(
        collection(db, "visoes"),
        where("teatroId", "==", teatro.id),
        where("status", "==", "aprovado")
      ));
      setAprovadas(snap.docs.map((d) => ({ id: d.id, ...d.data() })).sort(maisRecentesPrimeiro));
    } catch (e) {
      console.error("Erro ao carregar visões:", e);
      setAprovadas([]);
    }
    setCarregando(false);
  }, [teatro.id]);

  // As pendentes só aparecem para quem enviou.
  const carregarMinhas = useCallback(async () => {
    if (!usuario) {
      setMinhasPendentes([]);
      return;
    }
    try {
      const snap = await getDocs(query(
        collection(db, "visoes"),
        where("teatroId", "==", teatro.id),
        where("userId", "==", usuario.uid)
      ));
      setMinhasPendentes(
        snap.docs
          .map((d) => ({ id: d.id, ...d.data() }))
          .filter((v) => v.status === "pendente")
          .sort(maisRecentesPrimeiro)
      );
    } catch (e) {
      console.error("Erro ao carregar suas visões:", e);
    }
  }, [teatro.id, usuario]);

  useEffect(() => { carregarAprovadas(); }, [carregarAprovadas]);
  useEffect(() => { carregarMinhas(); }, [carregarMinhas]);

  const grupos = useMemo(() => {
    const mapa = new Map();
    aprovadas.forEach((v) => {
      const titulo = teatro.palcoVariavel ? (v.musicalTitulo || "Outros") : (textoSetor(v) || "Outros");
      const chave = titulo.trim().toLowerCase();
      if (!mapa.has(chave)) mapa.set(chave, { titulo, itens: [] });
      mapa.get(chave).itens.push(v);
    });
    const lista = [...mapa.values()];
    if (teatro.palcoVariavel) {
      lista.sort((a, b) => maisRecentesPrimeiro(a.itens[0], b.itens[0]));
    } else {
      lista.sort((a, b) => a.titulo.localeCompare(b.titulo, "pt-BR"));
    }
    return lista;
  }, [aprovadas, teatro.palcoVariavel]);

  // Busca "Procurar pelo meu lugar"
  const fileiraBuscada = buscaFileira.trim().toUpperCase();
  const resultadoBusca = useMemo(() => {
    if (!fileiraBuscada) return null;
    const alvo = lerFileira(fileiraBuscada);
    const itens = aprovadas
      .filter((v) => !buscaSala || v.sala === buscaSala)
      .map((v) => ({
        visao: v,
        df: distanciaFileira(lerFileira(v.fileira), alvo),
        da: distanciaAssento(v.assento, buscaAssento),
      }))
      .filter((x) => x.df <= MAX_FILEIRAS_VIZINHAS)
      .sort((a, b) => a.df - b.df || a.da - b.da || maisRecentesPrimeiro(a.visao, b.visao));
    return {
      mesma: itens.filter((x) => x.df === 0).map((x) => x.visao),
      vizinhas: itens.filter((x) => x.df > 0).map((x) => x.visao),
    };
  }, [aprovadas, fileiraBuscada, buscaAssento, buscaSala]);

  const temFileiras = aprovadas.some((v) => v.fileira);

  function limparBusca() {
    setBuscaFileira("");
    setBuscaAssento("");
    setBuscaSala("");
  }

  async function confirmarApagar(id) {
    try {
      await apagarVisao(id);
      setAprovadas((l) => l.filter((v) => v.id !== id));
      setMinhasPendentes((l) => l.filter((v) => v.id !== id));
      setMensagem(null);
    } catch (e) {
      setMensagem({ tipo: "erro", texto: e.message });
    }
    setConfirmandoId(null);
  }

  function cartao(v, { pendente = false, mostrarMusical = false } = {}) {
    return (
      <CartaoVisao
        key={v.id}
        visao={v}
        pendente={pendente}
        mostrarMusical={mostrarMusical}
        ehMinha={!!usuario && usuario.uid === v.userId}
        confirmando={confirmandoId === v.id}
        onAbrirFoto={() => setFotoAberta(v)}
        onPedirApagar={() => setConfirmandoId(v.id)}
        onConfirmarApagar={() => confirmarApagar(v.id)}
        onCancelar={() => setConfirmandoId(null)}
      />
    );
  }

  const vazio = !carregando && grupos.length === 0 && minhasPendentes.length === 0;

  return (
    <section ref={secaoRef} style={{ marginBottom: 40, scrollMarginTop: 90 }}>
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 12,
          flexWrap: "wrap",
          borderBottom: "1px solid #e8e8e4",
          paddingBottom: 10,
          marginBottom: 16,
        }}
      >
        <h2 style={{ fontFamily: "var(--fonte-titulo)", fontSize: 24, color: "#0a2c59", margin: 0 }}>
          Visão da plateia
        </h2>
        <button onClick={pedirEnvio} style={botaoPrincipal}>
          Enviar foto do meu lugar
        </button>
      </div>

      {querEnviar && loginConferido && !usuario && (
        <div style={{ background: "#0f4f5c", color: "#fff", borderRadius: 10, padding: "18px 20px", margin: "0 0 20px" }}>
          <p style={{ fontSize: 18, lineHeight: 1.45, margin: "0 0 14px" }}>
            Para enviar a sua foto, entre com a sua conta Google. O formulário abre em seguida.
          </p>
          <button onClick={entrar} style={botaoPrincipal}>Entrar com Google</button>
        </div>
      )}

      {teatro.palcoVariavel && (
        <p style={{ fontSize: 14, color: "#666", margin: "0 0 16px", lineHeight: 1.5 }}>
          A plateia deste teatro muda a cada espetáculo, então as visões estão separadas por musical.
        </p>
      )}

      {mensagem && (
        <p
          style={{
            fontSize: 14,
            margin: "0 0 16px",
            padding: "10px 14px",
            borderRadius: 8,
            background: mensagem.tipo === "ok" ? "#e3f2e9" : "#fbe6e2",
            color: mensagem.tipo === "ok" ? "#1f6b43" : "#9b2f22",
          }}
        >
          {mensagem.texto}
        </p>
      )}

      {minhasPendentes.length > 0 && (
        <div style={{ marginBottom: 20 }}>
          <h3 style={{ fontSize: 16, color: "#1a1a1a", margin: "0 0 4px", fontWeight: 700 }}>
            Aguardando aprovação
          </h3>
          <p style={{ fontSize: 13, color: "#888", margin: "0 0 10px" }}>Só você vê estas.</p>
          <div style={faixa}>
            {minhasPendentes.map((v) => cartao(v, { pendente: true, mostrarMusical: true }))}
          </div>
        </div>
      )}

      {!carregando && temFileiras && (
        <div
          style={{
            background: "#fff",
            border: "1px solid #e8e8e4",
            borderRadius: 10,
            padding: "14px 16px",
            marginBottom: 20,
          }}
        >
          <div style={{ fontWeight: 700, fontSize: 16, color: "#1a1a1a", marginBottom: 4 }}>
            Procurar pelo meu lugar
          </div>
          <p style={{ fontSize: 14, color: "#666", margin: "0 0 10px" }}>
            Digite a fileira do seu ingresso para ver as visões mais próximas.
          </p>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
            {salas.length > 0 && (
              <select
                value={buscaSala}
                onChange={(e) => setBuscaSala(e.target.value)}
                aria-label="Sala"
                style={{ ...campoBusca, flex: "1 1 180px" }}
              >
                <option value="">Todas as salas</option>
                {salas.map((s) => <option key={s} value={s}>{s}</option>)}
              </select>
            )}
            <input
              value={buscaFileira}
              onChange={(e) => setBuscaFileira(e.target.value)}
              maxLength={10}
              placeholder="Fileira"
              aria-label="Fileira"
              style={{ ...campoBusca, flex: "1 1 90px", minWidth: 0 }}
            />
            <input
              value={buscaAssento}
              onChange={(e) => setBuscaAssento(e.target.value)}
              maxLength={10}
              placeholder="Assento (opcional)"
              aria-label="Assento"
              style={{ ...campoBusca, flex: "1 1 140px", minWidth: 0 }}
            />
            {(buscaFileira || buscaAssento || buscaSala) && (
              <button
                onClick={limparBusca}
                style={{ ...botaoTexto, color: "#0a2c59", fontSize: 14, fontWeight: 700, padding: "8px 4px" }}
              >
                Ver todas
              </button>
            )}
          </div>
        </div>
      )}

      {carregando ? (
        <p style={{ color: "#aaa" }}>Carregando...</p>
      ) : resultadoBusca ? (
        resultadoBusca.mesma.length === 0 && resultadoBusca.vizinhas.length === 0 ? (
          <p style={{ color: "#888", fontSize: 15, margin: 0 }}>
            Ainda não tem visão perto da fileira {fileiraBuscada}. Quando alguém enviar, ela aparece aqui.
          </p>
        ) : (
          <>
            {resultadoBusca.mesma.length > 0 && (
              <div style={{ marginBottom: 20 }}>
                <h3 style={{ fontSize: 16, color: "#1a1a1a", margin: "0 0 10px", fontWeight: 700 }}>
                  Fileira {fileiraBuscada}{" "}
                  <span style={{ color: "#999", fontWeight: 400 }}>({resultadoBusca.mesma.length})</span>
                </h3>
                <div style={faixa}>
                  {resultadoBusca.mesma.map((v) => cartao(v, { mostrarMusical: true }))}
                </div>
              </div>
            )}
            {resultadoBusca.vizinhas.length > 0 && (
              <div style={{ marginBottom: 20 }}>
                <h3 style={{ fontSize: 16, color: "#1a1a1a", margin: "0 0 10px", fontWeight: 700 }}>
                  Fileiras vizinhas{" "}
                  <span style={{ color: "#999", fontWeight: 400 }}>({resultadoBusca.vizinhas.length})</span>
                </h3>
                <div style={faixa}>
                  {resultadoBusca.vizinhas.map((v) => cartao(v, { mostrarMusical: true }))}
                </div>
              </div>
            )}
          </>
        )
      ) : vazio ? (
        <p style={{ color: "#888", fontSize: 15, margin: 0 }}>
          Ainda ninguém mostrou a visão deste teatro. Seja o primeiro.
        </p>
      ) : (
        grupos.map((g) => (
          <div key={g.titulo} style={{ marginBottom: 20 }}>
            <h3 style={{ fontSize: 16, color: "#1a1a1a", margin: "0 0 10px", fontWeight: 700 }}>
              {g.titulo}{" "}
              <span style={{ color: "#999", fontWeight: 400 }}>({g.itens.length})</span>
            </h3>
            <div style={faixa}>
              {g.itens.map((v) => cartao(v, { mostrarMusical: !teatro.palcoVariavel }))}
            </div>
          </div>
        ))
      )}

      {formAberto && (
        <EnviarVisao
          teatro={teatro}
          musicais={musicais}
          visoesExistentes={aprovadas}
          onFechar={() => setFormAberto(false)}
          onEnviado={() => {
            setFormAberto(false);
            setMensagem({ tipo: "ok", texto: "Recebemos a sua visão! Ela aparece aqui depois de aprovada." });
            carregarMinhas();
          }}
        />
      )}

      {fotoAberta && <FotoAmpliada visao={fotoAberta} onFechar={() => setFotoAberta(null)} />}
    </section>
  );
}

// Caixa de destaque para fileira e assento (estilo ingresso).
function CaixaLugar({ rotulo, valor }) {
  return (
    <div
      style={{
        background: "#F5C518",
        borderRadius: 8,
        padding: "6px 12px 7px",
        minWidth: 58,
        textAlign: "center",
      }}
    >
      <div
        style={{
          fontSize: 12,
          fontWeight: 700,
          letterSpacing: "0.06em",
          textTransform: "uppercase",
          color: "#0a2c59",
        }}
      >
        {rotulo}
      </div>
      <div style={{ fontFamily: "var(--fonte-titulo)", fontSize: 26, lineHeight: 1.1, color: "#1a1a1a" }}>
        {valor}
      </div>
    </div>
  );
}

function CartaoVisao({
  visao, pendente, mostrarMusical, ehMinha, confirmando,
  onAbrirFoto, onPedirApagar, onConfirmarApagar, onCancelar,
}) {
  const aval = infoAvaliacao(visao.avaliacao);
  const temNumeracao = !!(visao.fileira || visao.assento);

  return (
    <div
      style={{
        flex: "0 0 250px",
        scrollSnapAlign: "start",
        background: "#fff",
        border: "1px solid #e8e8e4",
        borderRadius: 10,
        overflow: "hidden",
        display: "flex",
        flexDirection: "column",
      }}
    >
      <button
        onClick={onAbrirFoto}
        aria-label="Ver foto ampliada"
        style={{ padding: 0, border: "none", background: "#1a1a1a", cursor: "zoom-in", display: "block", position: "relative" }}
      >
        <img
          src={visao.fotoPequena}
          alt={`Visão de ${textoSetor(visao)}`}
          loading="lazy"
          style={{ width: "100%", aspectRatio: "4/3", objectFit: "cover", display: "block" }}
        />
        {pendente && (
          <span
            style={{
              position: "absolute", top: 8, left: 8,
              background: "#F5C518", color: "#1a1a1a",
              fontSize: 12, fontWeight: 700, padding: "3px 8px", borderRadius: 99,
            }}
          >
            Aguardando aprovação
          </span>
        )}
      </button>

      <div style={{ padding: "12px 14px 14px", display: "flex", flexDirection: "column", gap: 8, flex: 1 }}>
        {/* Fileira e assento em destaque, avaliação à direita */}
        <div style={{ display: "flex", alignItems: "flex-start", gap: 8, flexWrap: "wrap" }}>
          {temNumeracao ? (
            <>
              {visao.fileira && <CaixaLugar rotulo="Fileira" valor={visao.fileira} />}
              {visao.assento && <CaixaLugar rotulo="Assento" valor={visao.assento} />}
            </>
          ) : (
            <div
              style={{
                background: "#eceae3", color: "#333",
                borderRadius: 8, padding: "8px 12px",
                fontSize: 14, fontWeight: 700,
              }}
            >
              Lugar sem numeração
            </div>
          )}
          <span
            style={{
              marginLeft: "auto",
              background: aval.fundo, color: aval.cor,
              fontSize: 13, fontWeight: 700, padding: "4px 10px", borderRadius: 99,
              whiteSpace: "nowrap",
            }}
          >
            {aval.rotulo}
          </span>
        </div>

        {/* Sala e setor */}
        <div style={{ fontSize: 15, fontWeight: 700, color: "#1a1a1a" }}>{textoSetor(visao)}</div>

        {visao.comentario && (
          <p style={{ fontSize: 14, color: "#333", lineHeight: 1.45, margin: 0 }}>
            “{visao.comentario}”
          </p>
        )}

        <div style={{ marginTop: "auto", paddingTop: 4, fontSize: 13, color: "#888", lineHeight: 1.4 }}>
          {mostrarMusical && visao.musicalTitulo && <div>{visao.musicalTitulo}</div>}
          <div>
            {mesAno(visao.criadoEm)}
            {visao.userNome && (
              <>
                {" · "}
                <Link to={`/perfil/${visao.userId}`} style={{ color: "#888" }}>{visao.userNome}</Link>
              </>
            )}
          </div>
        </div>

        {ehMinha && (
          confirmando ? (
            <div style={{ display: "flex", gap: 14, alignItems: "center", fontSize: 13 }}>
              <span style={{ color: "#555" }}>Apagar mesmo?</span>
              <button onClick={onConfirmarApagar} style={{ ...botaoTexto, fontWeight: 700 }}>Sim</button>
              <button onClick={onCancelar} style={{ ...botaoTexto, color: "#555" }}>Não</button>
            </div>
          ) : (
            <button onClick={onPedirApagar} style={botaoTexto}>
              {pendente ? "Cancelar envio" : "Apagar minha visão"}
            </button>
          )
        )}
      </div>
    </div>
  );
}

function FotoAmpliada({ visao, onFechar }) {
  useEffect(() => {
    const aoTeclar = (e) => { if (e.key === "Escape") onFechar(); };
    document.addEventListener("keydown", aoTeclar);
    return () => document.removeEventListener("keydown", aoTeclar);
  }, [onFechar]);

  const lugar = textoLugar(visao);

  return (
    <div
      onClick={onFechar}
      role="dialog"
      aria-modal="true"
      style={{
        position: "fixed", inset: 0, zIndex: 2000,
        background: "rgba(0,0,0,0.88)",
        display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center",
        padding: 16,
      }}
    >
      <button
        onClick={onFechar}
        style={{
          position: "absolute", top: 14, right: 16,
          background: "rgba(255,255,255,0.15)", color: "#fff", border: "none",
          borderRadius: 8, padding: "8px 14px", fontSize: 14, fontWeight: 700, cursor: "pointer",
        }}
      >
        Fechar
      </button>
      <img
        src={visao.fotoGrande}
        alt={`Visão de ${textoSetor(visao)}`}
        style={{ maxWidth: "100%", maxHeight: "78vh", objectFit: "contain", borderRadius: 6 }}
      />
      <div style={{ color: "#fff", marginTop: 12, textAlign: "center", lineHeight: 1.4 }}>
        {lugar && <div style={{ fontSize: 22, fontWeight: 700, color: "#F5C518" }}>{lugar}</div>}
        <div style={{ fontSize: 16, fontWeight: 700 }}>{textoSetor(visao)}</div>
        {visao.musicalTitulo && <div style={{ color: "#ccc", fontSize: 14 }}>{visao.musicalTitulo}</div>}
      </div>
    </div>
  );
}
