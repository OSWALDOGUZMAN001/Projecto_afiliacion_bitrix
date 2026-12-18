import { useState } from "react";

import Dashboard from "./Dashboard";
import UploadCSV from "./UploadCSV";


// Las dos bases de carga. Ambas validan el NIT contra la misma base de datos.
const BASES = [
  { id: "CCB-PROPIOS", descripcion: "Base propia" },
  { id: "CCB-MAILING", descripcion: "Base mailing" }
];


export default function PanelBases() {

  const [activa, setActiva] = useState(BASES[0].id);


  return (
    <>

      <div className="tabs-bases" role="tablist">

        {
          BASES.map(base => (

            <button
              key={base.id}
              role="tab"
              aria-selected={activa === base.id}
              className={`tab-base ${activa === base.id ? "activa" : ""}`}
              onClick={() => setActiva(base.id)}
            >
              <strong>{base.id}</strong>
              <span>{base.descripcion}</span>
            </button>

          ))
        }

      </div>


      {
        // Las dos secciones quedan montadas para no perder el archivo
        // ni el resultado al cambiar de pestaña
        BASES.map(base => (

          <section
            key={base.id}
            hidden={activa !== base.id}
            className="seccion-base"
          >

            <Dashboard base={base.id} />

            <div className="card upload-section">
              <UploadCSV base={base.id} />
            </div>

          </section>

        ))
      }

    </>
  );
}
