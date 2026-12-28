/*
Avance de las cargas en curso, para la barra de progreso de la página.
Se guarda en memoria: la página lo consulta cada segundo mientras espera.
*/

const cargas = new Map();

// Tiempo que se conserva el avance después de terminar
const CONSERVAR_MS = 10 * 60 * 1000;


export function idValido(id){

    return typeof id === "string" && /^[A-Za-z0-9-]{8,64}$/.test(id);

}


export function iniciarProgreso(id, total){

    cargas.set(id, {
        total,
        procesados:0,
        creados:0,
        duplicados:0,
        omitidos:0,
        errores:0,
        terminado:false
    });

}


export function actualizarProgreso(id, datos){

    const actual = cargas.get(id);

    if(actual){
        Object.assign(actual, datos);
    }

}


export function terminarProgreso(id){

    actualizarProgreso(id, { terminado:true });

    setTimeout(()=>cargas.delete(id), CONSERVAR_MS).unref();

}


export function obtenerProgreso(id){

    return cargas.get(id) || null;

}
