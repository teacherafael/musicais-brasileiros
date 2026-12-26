// src/pages/Teatros.jsx
// Lista de todos os teatros do teatros.js, agrupados por cidade, com busca.
// A contagem de musicais usa o mesmo índice da Home (1 leitura).

import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { lerIndiceHome } from "../indiceHome";
import { teatros } from "../data/teatros";
import { carregarTeatros, useTeatros } from "../teatrosBanco";

// Para a busca: ignora acento e maiúscula.
const paraBusca = (s) =>
  (s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").trim().toLowerCase();

// Mesma lógica de Teatro.jsx para saber em quais teatros um musical passou.
function nomesDosTeatros(musical) {
  const fonte = (musical.teatros && musical.teatros.length > 0)
    ? musical.teatros
    : musical.teatro
      ? [{ teatros: [musical.teatro] }]
      : [];
  return fonte.flatMap((item) => item.teatros || []);
}

export default function Teatros() {
  const { versao } = useTeatros();
  const [busca, setBusca] = useState("");
  const [contagem, setContagem] = useState({});
  const [carregando, setCarregando] = useState(true);

  useEffect(() => {
    document.title = "Teatros | MCDb";
    let ativo = true;

    (async () => {
      const [indice] = await Promise.all([lerIndiceHome().catch(() => null), carregarTeatros()]);
      const itens = indice ? indice.itens : [];

      const idPorNome = new Map();
      teatros.forEach((t) => {
        [t.nomeOficial, ...t.aliases].forEach((n) => {
          if (n) idPorNome.set(n.trim().toLowerCase(), t.id);
        });
      });

      const total = {};
      itens.forEach((m) => {
        const ids = new Set(
          nomesDosTeatros(m)
            .map((n) => idPorNome.get((n || "").trim().toLowerCase()))
            .filter(Boolean)
        );
        ids.forEach((id) => { total[id] = (total[id] || 0) + 1; });
      });

      if (ativo) {
        setContagem(total);
        setCarregando(false);
      }
    })();

    return () => {
      ativo = false;
      document.title = "MCDb — Musical Cast Database";
    };
  }, []);

  const grupos = useMemo(() => {
    const termo = paraBusca(busca);
    const filtrados = teatros.filter((t) =>
      !termo ||
      [t.nomeOficial, ...t.aliases, t.bairro, t.cidade].some((c) => paraBusca(c).includes(termo))
    );

    const porCidade = new Map();
    filtrados.forEach((t) => {
      const cidade = t.cidade || "Outras cidades";
      if (!porCidade.has(cidade)) porCidade.set(cidade, []);
      porCidade.get(cidade).push(t);
    });

    return [...porCidade.entries()]
      .map(([cidade, lista]) => ({
        cidade,
        lista: lista.sort((a, b) => (contagem[b.id] || 0) - (contagem[a.id] || 0) || a.nomeOficial.localeCompare(b.nomeOficial, "pt-BR")),
      }))
      // Cidades com mais teatros primeiro (São Paulo e Rio no topo)
      .sort((a, b) => b.lista.length - a.lista.length || a.cidade.localeCompare(b.cidade, "pt-BR"));
  }, [busca, contagem, versao]);

  return (
    <div style={{ maxWidth: 900, margin: "40px auto", padding: "0 20px" }}>
      <Link to="/" style={{ color: "#0a2c59", fontSize: 14, textDecoration: "none" }}>
        ← Voltar para a Home
      </Link>

      <h1 style={{ fontFamily: "var(--fonte-titulo)", fontSize: 32, color: "#0a2c59", margin: "12px 0 6px" }}>
        Teatros
      </h1>
      <p style={{ color: "#555", fontSize: 16, lineHeight: 1.6, margin: "0 0 20px" }}>
        Os teatros do acervo do MCDb, com os musicais que passaram por cada um e a visão da plateia
        enviada pelo público.
      </p>

      <input
        type="search"
        value={busca}
        onChange={(e) => setBusca(e.target.value)}
        placeholder="Buscar teatro, bairro ou cidade"
        aria-label="Buscar teatro"
        style={{
          width: "100%",
          padding: "12px 14px",
          fontSize: 16,
          border: "1px solid #d6d6d0",
          borderRadius: 8,
          boxSizing: "border-box",
          marginBottom: 28,
          fontFamily: "var(--fonte-corpo)",
        }}
      />

      {grupos.length === 0 && (
        <p style={{ color: "#888" }}>Nenhum teatro encontrado.</p>
      )}

      {grupos.map((g) => (
        <section key={g.cidade} style={{ marginBottom: 32 }}>
          <h2
            style={{
              fontFamily: "var(--fonte-titulo)",
              fontSize: 22,
              color: "#0a2c59",
              borderBottom: "1px solid #e8e8e4",
              paddingBottom: 8,
              margin: "0 0 14px",
            }}
          >
            {g.cidade}{" "}
            <span style={{ fontSize: 15, color: "#999", fontWeight: 400 }}>({g.lista.length})</span>
          </h2>

          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(240px, 1fr))", gap: 12 }}>
            {g.lista.map((t) => {
              const total = contagem[t.id] || 0;
              return (
                <Link
                  key={t.id}
                  to={`/teatro/${t.id}`}
                  style={{
                    display: "block",
                    background: "#fff",
                    border: "1px solid #e8e8e4",
                    borderRadius: 10,
                    padding: "14px 16px",
                    textDecoration: "none",
                    color: "inherit",
                  }}
                >
                  <div style={{ fontWeight: 700, fontSize: 15, color: "#1a1a1a", lineHeight: 1.3 }}>
                    {t.nomeOficial}
                  </div>
                  {t.bairro && <div style={{ fontSize: 14, color: "#777", marginTop: 2 }}>{t.bairro}</div>}
                  <div style={{ fontSize: 13, color: "#b8960a", fontWeight: 700, marginTop: 6 }}>
                    {carregando ? " " : total === 1 ? "1 musical" : `${total} musicais`}
                  </div>
                </Link>
              );
            })}
          </div>
        </section>
      ))}
    </div>
  );
}
