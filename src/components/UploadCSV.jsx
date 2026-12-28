import { useEffect, useState } from "react";

import Papa from "papaparse";


import { API_BASE } from "../lib/api.js";

const API_URL = `${API_BASE}/api/companies`;

// Valor del selector de asignación para "Asesor específico"
const ASESOR_ESPECIFICO = "__asesor__";


// base: "CCB-PROPIOS" o "CCB-MAILING"
export default function UploadCSV({ base }) {


    const [archivo, setArchivo] = useState(null);

    const [empresas, setEmpresas] = useState([]);

    const [asesorId, setAsesorId] = useState("");

    const [resultado, setResultado] = useState(null);

    const [procesando, setProcesando] = useState(false);

    // Avance de la carga en curso: { total, procesados, creados, ... }
    const [progreso, setProgreso] = useState(null);

    // ID de la carga que se procesa en el servidor (se consulta su avance)
    const [idCarga, setIdCarga] = useState(null);


    // Al abrir la página: si hay una carga de esta base en proceso, se retoma
    useEffect(()=>{

        fetch(`${API_URL}/en-curso`)
            .then(r=>r.json())
            .then(c=>{

                if(c.id && c.base === base){
                    setProcesando(true);
                    setProgreso(c);
                    setIdCarga(c.id);
                }

            })
            .catch(()=>{});

    }, [base]);


    // Mientras hay una carga en el servidor: avance cada 2 s y,
    // al terminar, el resultado completo
    useEffect(()=>{

        if(!idCarga){
            return;
        }


        let activo = true;

        let pidiendoResultado = false;


        async function consultar(){

            if(pidiendoResultado){
                return;
            }

            try{

                const avance = await (await fetch(`${API_URL}/progreso/${idCarga}`)).json();

                if(!activo){
                    return;
                }


                if(avance.encontrado === false){

                    setResultado({
                        success:false,
                        error:"La carga ya no está en el servidor (puede que se haya reiniciado). " +
                            "Vuelva a subir el archivo: los NIT ya creados saldrán como duplicados y se seguirá con los que faltan."
                    });

                    terminarSeguimiento();

                    return;

                }


                setProgreso(avance);


                if(avance.terminado){

                    pidiendoResultado = true;

                    const data = await (await fetch(`${API_URL}/progreso/${idCarga}/resultado`)).json();

                    if(!activo){
                        return;
                    }

                    setResultado(data);

                    if(data.success){
                        window.dispatchEvent(
                            new CustomEvent("carga-finalizada", { detail:{ base } })
                        );
                    }

                    terminarSeguimiento();

                }

            }
            catch{
                // Sin conexión momentánea: se intenta en la siguiente consulta
                pidiendoResultado = false;
            }

        }


        consultar();

        const intervalo = setInterval(consultar, 2000);

        return ()=>{
            activo = false;
            clearInterval(intervalo);
        };

    }, [idCarga]);

    // Asignación de asesores:
    // grupo = nombre del grupo (reparto automático) o ASESOR_ESPECIFICO
    const [grupos, setGrupos] = useState([]);

    const [grupo, setGrupo] = useState("");

    // Asesores registrados, para sugerir nombres en "Asesor específico"
    const [asesores, setAsesores] = useState([]);


    useEffect(()=>{

        fetch(`${API_URL}/grupos`)
            .then(r=>r.json())
            .then(d=>setGrupos(d.grupos || []))
            .catch(()=>setGrupos([]));

        fetch(`${API_BASE}/api/asesores`)
            .then(r=>r.json())
            .then(d=>setAsesores(Array.isArray(d) ? d.filter(a=>a.activo !== false) : []))
            .catch(()=>setAsesores([]));

    }, [base]);



    // ==================================
    // LIMPIAR TEXTO CSV
    // ==================================

    function limpiarTexto(valor){

        if(!valor)
            return "";

        return String(valor)
            .replace(/�/g,"")
            .trim();

    }





    // ==================================
    // FECHA EXCEL -> dd/mm/aaaa
    // ==================================

    function textoCelda(valor){

        if(valor instanceof Date){

            return valor.toLocaleDateString(
                "es-CO",
                { timeZone:"UTC" }
            );

        }

        return limpiarTexto(valor);

    }







    // ==================================
    // FILAS -> OBJETOS
    // El encabezado es la fila que tiene la columna "Identificación",
    // sin importar en qué posición esté
    // ==================================

    function esEncabezadoNit(texto){

        const normalizado = String(texto ?? "")
            .normalize("NFD")
            .replace(/[\u0300-\u036f]/g, "")
            .toLowerCase()
            .trim();

        return normalizado === "identificacion" || normalizado === "nit";

    }


    function filasAObjetos(filas){


        const indiceEncabezado = filas
            .slice(0, 20)
            .findIndex(fila=>fila.some(esEncabezadoNit));


        if(indiceEncabezado === -1)
            return null;


        const headers = filas[indiceEncabezado]
            .map(h=>textoCelda(h).replace(/^\uFEFF/, ""));


        return filas

            .slice(indiceEncabezado + 1)

            .map(fila=>{

                let objeto = {};

                headers.forEach((header,index)=>{

                    if(header)
                        objeto[header] = textoCelda(fila[index]);

                });

                return objeto;

            })

            .filter(objeto=>Object.values(objeto).some(Boolean));

    }







    // ==================================
    // LEER ARCHIVO (Excel o CSV)
    // ==================================

    async function leerArchivo(file){


        let filas;


        if(/\.xlsx$/i.test(file.name)){


            // Se carga solo en el navegador y solo al leer un Excel
            const { default:readExcelFile } = await import("read-excel-file/browser");


            // Numeros como texto: el NIT no pierde ceros ni precision
            const hojas = await readExcelFile(
                file,
                { parseNumber:(valor)=>valor }
            );


            // Primera hoja que tenga la columna "Identificación"
            const hoja = hojas.find(
                h=>h.data.slice(0, 20).some(fila=>fila.some(esEncabezadoNit))
            );


            console.log(
                "HOJA LEIDA:",
                hoja?.sheet
            );


            filas = hoja ? hoja.data : [];



            // La base CCB propia no trae columna "asesor": el asesor
            // viene en la hoja FILTRO como "Generado por | NOMBRE"
            if(!asesorId){

                for(const h of hojas){

                    const fila = h.data.find(
                        f=>limpiarTexto(f[0]).toLowerCase() === "generado por"
                    );

                    if(fila && limpiarTexto(fila[1])){

                        setAsesorId(limpiarTexto(fila[1]));

                        // Se propone ese asesor si aún no se eligió asignación
                        setGrupo(actual=>actual || ASESOR_ESPECIFICO);

                        break;

                    }

                }

            }

        }
        else if(/\.csv$/i.test(file.name)){


            // Excel en español guarda los CSV en ANSI (Windows-1252):
            // si no es UTF-8 valido se lee como ANSI para no perder las tildes
            const bytes = await file.arrayBuffer();

            let texto;

            try{
                texto = new TextDecoder("utf-8", { fatal:true }).decode(bytes);
            }
            catch{
                texto = new TextDecoder("windows-1252").decode(bytes);
            }


            // Papaparse detecta ";" o "," y respeta comillas
            filas = Papa.parse(texto,{
                skipEmptyLines:"greedy"
            }).data;

        }
        else{

            alert(
                "Formato no soportado. Guarde el archivo como Excel (.xlsx) o CSV"
            );

            setEmpresas([]);

            return;

        }



        const datos = filasAObjetos(filas);


        if(!datos){

            alert(
                'No se encontró la columna "Identificación" en el archivo'
            );

            setEmpresas([]);

            return;

        }


        console.log(
            "DATOS LEIDOS:",
            datos
        );


        setEmpresas(datos);


    }







    // ==================================
    // SELECCIONAR ARCHIVO
    // ==================================

    function seleccionarArchivo(e){


        const file =
            e.target.files[0];



        if(!file)
            return;



        setArchivo(file);

        setEmpresas([]);

        leerArchivo(file);

        setResultado(null);


    }








    // ==================================
    // ENVIAR BACKEND
    // ==================================

    async function procesarArchivo(){



        if(
            !archivo ||
            empresas.length===0
        ){

            alert(
                "Debe seleccionar un archivo Excel o CSV"
            );

            return;

        }


        if(!grupo){

            alert(
                "Seleccione a quién se asigna la carga: un grupo de asesores o un asesor específico"
            );

            return;

        }


        if(grupo === ASESOR_ESPECIFICO && !asesorId.trim()){

            alert(
                "Escriba el nombre o ID del asesor"
            );

            return;

        }





        // Identificador de esta carga para consultar su avance
        const idProgreso =
            Date.now().toString(36) + Math.random().toString(36).slice(2, 10);


        // Formato compacto: los nombres de columna van una sola vez
        // (un archivo de 8000 filas pasa de ~15 MB a ~6 MB)
        const columnas = [ ...new Set(empresas.flatMap(e=>Object.keys(e))) ];

        const filas = empresas.map(e=>columnas.map(c=>e[c] ?? ""));


        setResultado(null);

        setProcesando(true);

        setProgreso({ total:empresas.length, procesados:0 });


        try{

            const response = await fetch(API_URL, {

                method:"POST",

                headers:{ "Content-Type":"application/json" },

                body:JSON.stringify({

                    nombreArchivo:archivo.name,

                    base,

                    idProgreso,

                    // Grupo: reparto automático entre sus asesores
                    grupo:grupo !== ASESOR_ESPECIFICO ? grupo : null,

                    // Asesor específico para toda la carga
                    asesorId:grupo === ASESOR_ESPECIFICO ? asesorId.trim() : null,

                    columnas,

                    filas

                })

            });


            const data = response.status === 413
                ? { success:false, error:"El archivo es demasiado grande para enviarlo de una vez" }
                : await response.json();


            if(!data.success){

                setResultado(data);

                terminarSeguimiento();

                return;

            }


            // La carga sigue en el servidor: se consulta su avance
            setIdCarga(data.idProgreso);

        }
        catch(error){

            console.error(error);

            setResultado({
                success:false,
                error:"No se pudo conectar con el servidor"
            });

            terminarSeguimiento();

        }

    }



    function terminarSeguimiento(){

        setIdCarga(null);

        setProcesando(false);

        setProgreso(null);

    }



    async function detenerCarga(){

        if(!idCarga || !confirm("¿Detener la carga? Lo que ya se creó en Bitrix se conserva.")){
            return;
        }

        try{
            await fetch(`${API_URL}/progreso/${idCarga}/cancelar`, { method:"POST" });
        }
        catch{
            alert("No se pudo conectar con el servidor");
        }

    }









    return (


<div className="upload-card">



<h2>
Carga {base}
</h2>



<p>
Importa un archivo Excel (.xlsx) o CSV para crear los registros en Bitrix24 (FIDELIZACIÓN · AFILIACIONES). El NIT se valida contra las dos bases.
</p>





<div className="upload-zone">



<input

type="file"

accept=".xlsx,.csv"

onChange={seleccionarArchivo}

/>



<div>

⬆️

<h3>
Arrastra tu archivo Excel o CSV aquí
</h3>


<span>
o haz clic para seleccionar uno
</span>


</div>


</div>








{

archivo &&


<div className="file-success">

✅ Archivo seleccionado:

<b>
{archivo.name}
</b>

({empresas.length} registros)

</div>


}








{

empresas.length > 0 &&


<>


<h3>
Vista previa
</h3>



<div className="table-container">


<table>


<thead>


<tr>


{

Object.keys(empresas[0])

.map(campo=>(

<th key={campo}>
{campo}
</th>

))


}


</tr>


</thead>




<tbody>


{

empresas

.slice(0,5)

.map(

(empresa,index)=>(


<tr key={index}>


{

Object.values(empresa)

.map(

(valor,i)=>(


<td key={i}>

{valor}

</td>


)

)


}


</tr>


)

)


}



</tbody>


</table>



</div>





<label className="asesor-field">

Asignar la carga a

<select

value={grupo}

onChange={e=>setGrupo(e.target.value)}

>

<option value="">Seleccione un grupo o un asesor</option>

{grupos.map(g=>(

<option key={g.nombre} value={g.nombre}>

{g.nombre} (reparto automático): {g.asesores.join(", ")}

</option>

))}

<option value={ASESOR_ESPECIFICO}>Asesor específico (toda la carga a una persona)</option>

</select>

</label>


{grupo === ASESOR_ESPECIFICO && (

<label className="asesor-field">

Asesor (nombre o ID; si no está registrado se busca en Bitrix)

<input

type="text"

list={`asesores-${base}`}

value={asesorId}

onChange={e=>setAsesorId(e.target.value)}

placeholder="Ej: Daniel Angel"

/>

<datalist id={`asesores-${base}`}>

{asesores.map(a=>(

<option key={a.id} value={a.nombre} />

))}

</datalist>

</label>

)}





<button

onClick={procesarArchivo}

disabled={procesando}


>


{

procesando

?

"Procesando..."

:

"Procesar afiliaciones"


}



</button>



{procesando && progreso && (
    <BarraProgreso
        progreso={progreso}
        onDetener={idCarga ? detenerCarga : null}
    />
)}



</>


}









{

resultado &&


<div className="result-card">


<h3>
Resultado de la importación
</h3>



{

resultado.success

?

<ResumenCarga resultado={resultado.resultado} />

:

<p>

❌ {resultado.error}

</p>


}


</div>


}




</div>



);


}









// ==================================
// RESUMEN DE LA CARGA
// ==================================

function ResumenCarga({ resultado }){


    const { resumen } = resultado;


    return (

<>


{resultado.cancelado && (

<p className="aviso-detenida">
Carga detenida: se procesaron {resultado.procesados.toLocaleString("es-CO")} de {resultado.total.toLocaleString("es-CO")} registros.
Lo creado se conserva; para seguir, suba el mismo archivo y los ya cargados saldrán como duplicados.
</p>

)}


<div className="result-grid">


<div className="result-item">
<span>Creados</span>
<strong>{resumen.creados}</strong>
</div>


<div className="result-item">
<span>Omitidos (Identificación en trámite)</span>
<strong>{resumen.omitidos}</strong>
</div>


<div className="result-item">
<span>Duplicados</span>
<strong>{resumen.duplicados}</strong>
</div>


<div className="result-item">
<span>Errores</span>
<strong>{resumen.errores}</strong>
</div>


</div>




<TablaDetalle

titulo="Duplicados (ya cargados en esta u otra base)"

filas={resultado.duplicados}

columnas={[
    ["fila","Fila"],
    ["nit","NIT"],
    ["razonSocial","Razón social"],
    ["asesor","Asesor"],
    ["base","Base"],
    ["mensaje","Mensaje"]
]}

/>



<TablaDetalle

titulo="Omitidos"

filas={resultado.omitidos}

columnas={[
    ["fila","Fila"],
    ["nit","NIT"],
    ["razonSocial","Razón social"],
    ["motivo","Motivo"]
]}

/>



<TablaDetalle

titulo="Errores"

filas={resultado.errores}

columnas={[
    ["fila","Fila"],
    ["nit","NIT"],
    ["razonSocial","Razón social"],
    ["motivo","Motivo"]
]}

/>



<TablaDetalle

titulo="Creados en Bitrix"

filas={resultado.creados}

columnas={[
    ["fila","Fila"],
    ["nit","NIT"],
    ["razonSocial","Razón social"],
    ["asesor","Asesor"],
    ["bitrixId","ID Bitrix"],
    ["empresa","Empresa"],
    ["contacto","Contacto"],
    ["enlace","Ver en Bitrix"]
]}

/>



<TablaDetalle

titulo={`Reparto ${resultado.grupo || ""}`}

filas={resultado.reparto || []}

columnas={[
    ["asesor","Asesor"],
    ["asignados","Asignados en esta carga"],
    ["total","Total asignado (ambas bases)"]
]}

/>



<TablaDetalle

titulo="Asesores actualizados desde Bitrix"

filas={resultado.asesoresBitrix}

columnas={[
    ["asesor","Asesor"],
    ["bitrixResponsableId","ID usuario Bitrix"],
    ["accion","Acción"]
]}

/>



<TablaDetalle

titulo="Advertencias (registro creado con campos vacíos)"

filas={resultado.advertencias}

columnas={[
    ["fila","Fila"],
    ["nit","NIT"],
    ["campo","Campo Bitrix"],
    ["valor","Valor del archivo"],
    ["motivo","Motivo"]
]}

/>



{

resultado.columnas.noMapeadas.length > 0 &&


<details className="detalle-carga">

<summary>
Columnas del archivo que no se envían a Bitrix ({resultado.columnas.noMapeadas.length})
</summary>

<p>
{resultado.columnas.noMapeadas.join(", ")}
</p>

</details>

}


</>

    );

}




// Filas que se muestran en pantalla; el resto se descarga en CSV
const MAX_FILAS_TABLA = 300;


// Descarga la lista completa como CSV (se abre en Excel, separado por ;)
function descargarCSV(titulo, filas, columnas){

    const celda = v=>`"${String(v ?? "").replace(/"/g, '""')}"`;

    const contenido = [
        columnas.map(([, nombre])=>celda(nombre)).join(";"),
        ...filas.map(f=>columnas.map(([clave])=>celda(f[clave])).join(";"))
    ].join("\r\n");

    // BOM para que Excel lea bien las tildes
    const blob = new Blob([ "\uFEFF" + contenido ], { type:"text/csv;charset=utf-8" });

    const enlace = document.createElement("a");

    enlace.href = URL.createObjectURL(blob);

    enlace.download = `${titulo.replace(/[^\wáéíóúñÁÉÍÓÚÑ -]+/g, "").trim() || "detalle"}.csv`;

    enlace.click();

    URL.revokeObjectURL(enlace.href);

}


function TablaDetalle({ titulo, filas, columnas }){


    if(!filas || filas.length === 0)
        return null;


    const visibles = filas.slice(0, MAX_FILAS_TABLA);


    return (

<div className="detalle-carga">


<h4>
{titulo} ({filas.length.toLocaleString("es-CO")})
</h4>


<p className="detalle-acciones">

{filas.length > MAX_FILAS_TABLA && (
    <span>Se muestran los primeros {MAX_FILAS_TABLA}. </span>
)}

<button type="button" onClick={()=>descargarCSV(titulo, filas, columnas)}>
Descargar lista completa (CSV)
</button>

</p>


<div className="table-container">

<table>

<thead>
<tr>
{
columnas.map(([clave,nombre])=>(
<th key={clave}>{nombre}</th>
))
}
</tr>
</thead>


<tbody>
{
visibles.map((fila,index)=>(
<tr key={index}>
{
columnas.map(([clave])=>(
<td key={clave}>
{
clave === "enlace" && fila[clave]
?
<a href={fila[clave]} target="_blank" rel="noreferrer">Abrir</a>
:
fila[clave]
}
</td>
))
}
</tr>
))
}
</tbody>

</table>

</div>


</div>

    );

}





// "1 h 25 min", "12 min", "menos de 1 min"
function formatoTiempo(ms){

    const minutos = Math.round(ms / 60000);

    if(minutos < 1){
        return "menos de 1 min";
    }

    const horas = Math.floor(minutos / 60);

    return horas
        ? `${horas} h ${minutos % 60} min`
        : `${minutos} min`;

}




// Barra de avance mientras el servidor crea los registros en Bitrix

function BarraProgreso({ progreso, onDetener }){

    const { total, procesados = 0, transcurridoMs } = progreso;

    const porcentaje = total ? Math.floor(procesados * 100 / total) : 0;

    // Tiempo restante según el ritmo hasta ahora (desde el 5.º registro)
    const restante = transcurridoMs && procesados >= 5 && procesados < total
        ? transcurridoMs / procesados * (total - procesados)
        : null;


    return (

<div className="progreso-carga" role="status" aria-live="polite">


<div className="progreso-texto">

<span>

{progreso.cancelando
    ? "Deteniendo la carga..."
    : procesados === 0
        ? "Preparando la carga..."
        : procesados < total
            ? `${procesados.toLocaleString("es-CO")} de ${total.toLocaleString("es-CO")} registros procesados`
            : "Terminando..."}

</span>

<strong>{porcentaje}%</strong>

</div>


<div
className="progreso-barra"
role="progressbar"
aria-valuemin={0}
aria-valuemax={100}
aria-valuenow={porcentaje}
>

<div className="progreso-relleno" style={{ width:`${porcentaje}%` }} />

</div>


{procesados > 0 && (

<div className="progreso-detalle">

<span>Creados: {progreso.creados}</span>

<span>Duplicados: {progreso.duplicados}</span>

<span>Omitidos: {progreso.omitidos}</span>

<span>Errores: {progreso.errores}</span>

{restante !== null && <span>Tiempo restante aprox.: {formatoTiempo(restante)}</span>}

</div>

)}


<small>
La carga se procesa en el servidor: puede cerrar o recargar esta página y,
al volver a abrirla, verá el avance.
</small>


{onDetener && !progreso.cancelando && (

<button type="button" className="boton-detener" onClick={onDetener}>
Detener carga
</button>

)}


</div>

    );

}

