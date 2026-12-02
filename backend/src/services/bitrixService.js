import axios from "axios";


// URL del webhook entrante.
// Ejemplo: https://comfacundi.bitrix24.es/rest/USUARIO/TOKEN/
// Temporal: pegar aqui la URL real SOLO en la copia local.
// El repositorio es publico: no hacer commit con el token real.
// Si existe BITRIX_WEBHOOK en .env, tiene prioridad.

const BITRIX_WEBHOOK = "PEGAR_AQUI_URL_WEBHOOK";


function urlBitrix(metodo){

    const webhook = process.env.BITRIX_WEBHOOK || BITRIX_WEBHOOK;

    if(!webhook.startsWith("https://")){

        throw new Error(
            "Falta la URL del webhook de Bitrix en backend/src/services/bitrixService.js"
        );

    }

    return webhook.replace(/\/?$/, "/") + metodo;

}




// Enlace para abrir la negociacion en Bitrix
// https://portal.bitrix24.es/crm/deal/details/123/

export function urlNegociacion(id){

    try{
        return new URL(urlBitrix("")).origin + `/crm/deal/details/${id}/`;
    }
    catch{
        return "";
    }

}




// ==================================
// USUARIOS DE BITRIX
// ==================================

// Usuarios activos del portal; se guardan 30 minutos para no
// consultarlos en cada fila. Requiere el permiso "user" en el webhook.

const DURACION_CACHE_USUARIOS = 30 * 60 * 1000;

let cacheUsuarios = null;


export async function obtenerUsuariosBitrix(){

    if(cacheUsuarios && Date.now() - cacheUsuarios.fecha < DURACION_CACHE_USUARIOS){
        return cacheUsuarios.usuarios;
    }


    const usuarios = [];

    let start = 0;


    try{

        // Maximo 100 paginas de 50 usuarios
        for(let pagina = 0; pagina < 100 && start !== undefined; pagina++){

            const response = await axios.post(

                urlBitrix("user.get.json"),

                {
                    FILTER:{ ACTIVE:true },
                    start
                }

            );

            usuarios.push(...(response.data.result || []));

            start = response.data.next;

        }

    }
    catch(error){

        const codigo = error.response?.data?.error;

        throw new Error(
            codigo === "insufficient_scope"
                ? 'El webhook de Bitrix no tiene permiso de "Usuarios (user)"'
                : error.response?.data?.error_description || error.message
        );

    }


    cacheUsuarios = { usuarios, fecha:Date.now() };

    return usuarios;

}




// Opciones de los campos tipo lista: { codigo: [{ ID, VALUE }] }

export async function obtenerOpcionesListas(codigos){

    const response = await axios.get(
        urlBitrix("crm.deal.fields.json")
    );


    const campos = response.data.result || {};

    const opciones = {};


    for(const codigo of codigos){
        opciones[codigo] = campos[codigo]?.items || [];
    }


    return opciones;

}




export async function crearNegociacionBitrix(fields){


    console.log(
        "========== DATOS ENVIADOS BITRIX =========="
    );

    console.log(
        JSON.stringify(fields, null, 2)
    );


    try{

        const response = await axios.post(

            urlBitrix("crm.deal.add.json"),

            { fields }

        );


        if(!response.data.result){

            throw new Error(
                response.data.error_description ||
                "No se pudo crear negociación"
            );

        }


        return response.data.result;

    }
    catch(error){

        const detalle =
            error.response?.data?.error_description ||
            error.response?.data?.error ||
            error.message;


        console.error(
            "ERROR BITRIX",
            error.response?.data || error.message
        );


        throw new Error(detalle);

    }

}
