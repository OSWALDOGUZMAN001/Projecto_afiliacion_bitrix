import { useEffect, useState } from "react";

import StatsCard from "./StatsCard";


import { API_BASE } from "../lib/api.js";

const API_URL = `${API_BASE}/api/companies/resumen`;


// base: "CCB-PROPIOS" o "CCB-MAILING"
export default function Dashboard({ base }) {

  const [resumen, setResumen] = useState(null);

  const [error, setError] = useState(false);


  async function cargarResumen() {

    try {

      const response = await fetch(`${API_URL}?base=${encodeURIComponent(base)}`);

      setResumen(await response.json());

      setError(false);

    } catch {

      setError(true);

    }

  }


  useEffect(() => {

    cargarResumen();

    // UploadCSV avisa cuando termina una importacion de esta base
    function alTerminarCarga(evento) {

      if (evento.detail?.base === base) {
        cargarResumen();
      }

    }

    window.addEventListener("carga-finalizada", alTerminarCarga);

    return () => window.removeEventListener("carga-finalizada", alTerminarCarga);

  }, []);


  const carga = resumen?.ultimaCarga;

  const valor = (numero) => (carga ? numero : "-");


  return (
    <>

      <div className="grid">

        <StatsCard
          title="Empresas cargadas"
          value={valor(carga?.totalRegistros)}
          icon="🏢"
        />

        <StatsCard
          title="Creadas Bitrix"
          value={valor(carga?.creados)}
          icon="✓"
          type="success"
        />

        <StatsCard
          title="Omitidas y duplicadas"
          value={valor((carga?.omitidos ?? 0) + (carga?.duplicados ?? 0))}
          icon="⏳"
          type="warning"
        />

        <StatsCard
          title="Errores"
          value={valor(carga?.errores)}
          icon="×"
          type="danger"
        />

      </div>


      <p className="dashboard-info">

        {
          error
            ? "No se pudo conectar con el servidor"
            : carga
              ? `Última carga: ${carga.nombreArchivo} · ${new Date(carga.fechaCarga).toLocaleString("es-CO")} · Total creadas en ${base}: ${resumen.totalCreadas}`
              : `Aún no se ha realizado ninguna carga en ${base}`
        }

      </p>

    </>
  );
}
