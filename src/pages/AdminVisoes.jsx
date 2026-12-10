// src/pages/AdminVisoes.jsx
// Moderação da "Visão da plateia" (rota /admin-visoes).
// Quem não é admin recebe "permissão negada" do Firestore ao ler as pendentes,
// e a aprovação em si só acontece na /api/visoes, que confere o admin no servidor.

import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { collection, getDocs, query, where } from "firebase/firestore";
import { onAuthStateChanged } from "firebase/auth";
import { auth, db } from "../firebase";
import { infoAvaliacao, mesAno, milis, moderarVisao, textoLugar, textoSetor } from "../visoesApi";

const botao = (fundo, cor = "#fff") => ({
  background: fundo,
  color: cor,
  border: "none",
  borderRadius: 8,
  padding: "10px 14px",
  fontSize: 14,
  fontWeight: 700,
  cursor: "pointer",
  fontFamily: "var(--fonte-corpo)",
});

export default function AdminVisoes() {
  const [usuario, setUsuario] = useState(undefined); // undefined = verificando login
  const [aba, setAba] = useState("pendente");
  const [lista, setLista] = useState([]);
  const [estado, setEstado] = useState("carregando"); // carregando | ok | negado | erro
  const [liberado, setLiberado] = useState(false);
  const [ocupadoId, setOcupadoId] = useState(null);
  const [confirmandoId, setConfirmandoId] = useState(null);
  const [erro, setErro] = useState("");

  useEffect(() => onAuthStateChanged(auth, (u) => setUsuario(u)), []);

  useEffect(() => {
    document.title = "Visões da plateia | Admin MCDb";
    return () => { document.title = "MCDb — Musical Cast Database"; };
  }, []);

  const carregar = useCallback(async () => {
    if (!usuario) return;
    if (aba !== "pendente" && !liberado) return;
    setEstado("carregando");
    setErro("");
    try {
      const snap = await getDocs(query(collection(db, "visoes"), where("status", "==", aba)));
      const itens = snap.docs
        .map((d) => ({ id: d.id, ...d.data() }))
        .sort((a, b) =>
          aba === "pendente"
            ? milis(a.criadoEm) - milis(b.criadoEm) // pendentes: mais antigas primeiro
            : milis(b.criadoEm) - milis(a.criadoEm)
        );
      setLista(itens);
      setEstado("ok");
      if (aba === "pendente") setLiberado(true);
    } catch (e) {
      setEstado(e && e.code === "permission-denied" ? "negado" : "erro");
    }
  }, [usuario, aba, liberado]);

  useEffect(() => { carregar(); }, [carregar]);

  async function agir(acao, visao) {
    setOcupadoId(visao.id);
    setErro("");
    try {
      await moderarVisao(acao, visao.id);
      setLista((l) => l.filter((v) => v.id !== visao.id));
    } catch (e) {
      setErro(e.message);
    }
    setOcupadoId(null);
    setConfirmandoId(null);
  }

  const caixa = { maxWidth: 900, margin: "40px auto", padding: "0 20px" };

  if (usuario === undefined) return <div style={caixa}><p style={{ color: "#aaa" }}>Carregando...</p></div>;
  if (!usuario) return <div style={caixa}><p>Entre com a conta de admin para ver esta página.</p></div>;
  if (estado === "negado") return <div style={caixa}><p>Acesso restrito aos admins.</p></div>;

  return (
    <div style={caixa}>
      <h1 style={{ fontFamily: "var(--fonte-titulo)", fontSize: 30, color: "#0a2c59", margin: "0 0 16px" }}>
        Visões da plateia
      </h1>

      <div style={{ display: "flex", gap: 8, marginBottom: 20 }}>
        {[
          { valor: "pendente", texto: "Pendentes" },
          { valor: "aprovado", texto: "Aprovadas" },
        ].map((a) => (
          <button
            key={a.valor}
            onClick={() => { setConfirmandoId(null); setAba(a.valor); }}
            style={aba === a.valor ? botao("#0a2c59") : botao("#eceae3", "#1a1a1a")}
          >
            {a.texto}
            {aba === a.valor && estado === "ok" ? ` (${lista.length})` : ""}
          </button>
        ))}
      </div>

      {erro && (
        <p style={{ fontSize: 14, color: "#9b2f22", background: "#fbe6e2", padding: "10px 14px", borderRadius: 8 }}>
          {erro}
        </p>
      )}

      {estado === "carregando" && <p style={{ color: "#aaa" }}>Carregando...</p>}
      {estado === "erro" && <p style={{ color: "#9b2f22" }}>Não foi possível carregar. Recarregue a página.</p>}
      {estado === "ok" && lista.length === 0 && (
        <p style={{ color: "#888" }}>
          {aba === "pendente" ? "Nenhuma visão esperando aprovação." : "Nenhuma visão aprovada ainda."}
        </p>
      )}

      {estado === "ok" && lista.map((v) => {
        const aval = infoAvaliacao(v.avaliacao);
        const lugar = textoLugar(v);
        const ocupado = ocupadoId === v.id;
        return (
          <div
            key={v.id}
            style={{
              display: "flex",
              flexWrap: "wrap",
              gap: 18,
              background: "#fff",
              border: "1px solid #e8e8e4",
              borderRadius: 12,
              padding: 16,
              marginBottom: 16,
              opacity: ocupado ? 0.5 : 1,
            }}
          >
            <a href={v.fotoGrande} target="_blank" rel="noreferrer" style={{ flex: "1 1 300px", maxWidth: 420 }}>
              <img
                src={v.fotoGrande}
                alt="Foto enviada"
                style={{ width: "100%", borderRadius: 8, display: "block", background: "#1a1a1a" }}
              />
            </a>

            <div style={{ flex: "1 1 260px", display: "flex", flexDirection: "column", gap: 8, fontSize: 15, color: "#333" }}>
              <div>
                <Link to={`/teatro/${v.teatroId}`} style={{ fontWeight: 700, color: "#0a2c59" }}>{v.teatroNome}</Link>
                <div style={{ color: "#555" }}>{v.musicalTitulo}</div>
              </div>
              <div>
                <strong>{textoSetor(v)}</strong>
                {lugar && ` · ${lugar}`}
              </div>
              <div>
                <span
                  style={{
                    background: aval.fundo, color: aval.cor,
                    fontSize: 13, fontWeight: 700, padding: "3px 10px", borderRadius: 99,
                  }}
                >
                  {aval.rotulo}
                </span>
              </div>
              {v.comentario ? (
                <p style={{ margin: 0, background: "#f7f5ee", padding: "10px 12px", borderRadius: 8, lineHeight: 1.45 }}>
                  “{v.comentario}”
                </p>
              ) : (
                <p style={{ margin: 0, color: "#999", fontSize: 14 }}>Sem comentário.</p>
              )}
              <div style={{ fontSize: 13, color: "#888" }}>
                {mesAno(v.criadoEm)} · <Link to={`/perfil/${v.userId}`} style={{ color: "#888" }}>{v.userNome}</Link>
              </div>

              <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginTop: "auto", paddingTop: 8 }}>
                {aba === "pendente" && (
                  <>
                    <button disabled={ocupado} onClick={() => agir("aprovar", v)} style={botao("#1f6b43")}>
                      Aprovar tudo
                    </button>
                    {v.comentario && (
                      <button disabled={ocupado} onClick={() => agir("aprovarSoFoto", v)} style={botao("#0a2c59")}>
                        Aprovar só a foto
                      </button>
                    )}
                  </>
                )}

                {confirmandoId === v.id ? (
                  <>
                    <button
                      disabled={ocupado}
                      onClick={() => agir(aba === "pendente" ? "recusar" : "apagar", v)}
                      style={botao("#9b2f22")}
                    >
                      {aba === "pendente" ? "Confirmar recusa" : "Confirmar exclusão"}
                    </button>
                    <button onClick={() => setConfirmandoId(null)} style={botao("#eceae3", "#1a1a1a")}>
                      Cancelar
                    </button>
                  </>
                ) : (
                  <button disabled={ocupado} onClick={() => setConfirmandoId(v.id)} style={botao("#fbe6e2", "#9b2f22")}>
                    {aba === "pendente" ? "Recusar" : "Apagar"}
                  </button>
                )}
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}
