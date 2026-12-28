/*
Cargas en curso. La carga se procesa en segundo plano: la página la
inicia, consulta el avance cada pocos segundos y al terminar pide el
resultado. Si la página se cierra, la carga sigue en el servidor y al
volver a abrirla se retoma el avance.

Se guarda en memoria: si el backend se reinicia, la carga se detiene
(lo ya creado queda guardado; al subir el mismo archivo otra vez esos
NIT salen como duplicados y se sigue con los que faltan).
*/

const cargas = new Map();

// Tiempo que se conserva el resultado después de terminar
const CONSERVAR_MS = 2 * 60 * 60 * 1000;


export function idValido(id){

    return typeof id === "string" && /^[A-Za-z0-9-]{8,64}$/.test(id);

}


// Carga que se está procesando ahora (solo una a la vez), o null
export function cargaEnCurso(){

    for(const [id, carga] of cargas){

        if(!carga.terminado){
            return { id, ...resumen(carga) };
        }

    }

    return null;

}


export function iniciarProgreso(id, { total, base, nombreArchivo }){

    cargas.set(id, {
        total,
        base,
        nombreArchivo,
        inicio:Date.now(),
        procesados:0,
        creados:0,
        duplicados:0,
        omitidos:0,
        errores:0,
        terminado:false,
        cancelar:false,
        cancelado:false,
        resultado:null,
        error:null
    });

}


export function actualizarProgreso(id, datos){

    const actual = cargas.get(id);

    if(actual){
        Object.assign(actual, datos);
    }

}


export function pedirCancelacion(id){

    const actual = cargas.get(id);

    if(!actual || actual.terminado){
        return false;
    }

    actual.cancelar = true;

    return true;

}


export function debeCancelar(id){

    return Boolean(cargas.get(id)?.cancelar);

}


export function terminarProgreso(id, { resultado = null, error = null } = {}){

    actualizarProgreso(id, {
        terminado:true,
        fin:Date.now(),
        cancelado:Boolean(resultado?.cancelado),
        resultado,
        error
    });

    setTimeout(()=>cargas.delete(id), CONSERVAR_MS).unref();

}


// Avance sin el resultado completo (que puede ser grande)
function resumen(carga){

    const { resultado, cancelar, ...resto } = carga;

    return {
        ...resto,
        cancelando:cancelar && !carga.terminado,
        // Para calcular el tiempo restante en la página
        transcurridoMs:(carga.fin || Date.now()) - carga.inicio
    };

}


export function obtenerProgreso(id){

    const carga = cargas.get(id);

    return carga ? resumen(carga) : null;

}


export function obtenerResultado(id){

    return cargas.get(id)?.resultado || null;

}
