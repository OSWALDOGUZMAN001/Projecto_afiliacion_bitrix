import axios from "axios";

import { DESTINO_BITRIX } from "../config/mapeoCampos.js";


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




// Enlace para abrir el elemento del SPA en Bitrix
// https://portal.bitrix24.es/crm/type/163/details/123/

export function urlElemento(id){

    try{
        return new URL(urlBitrix("")).origin +
            `/crm/type/${DESTINO_BITRIX.entityTypeId}/details/${id}/`;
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




/*
Crea un elemento en el SPA (crm.item.add).
fields usa los nombres estandar en camelCase (title, categoryId, assignedById)
y los campos personalizados con su codigo original (UF_CRM_...),
por eso se envia useOriginalUfNames = "Y".
*/

export async function crearElementoBitrix(fields){


    console.log(
        "========== DATOS ENVIADOS BITRIX =========="
    );

    console.log(
        JSON.stringify(fields, null, 2)
    );


    try{

        const response = await axios.post(

            urlBitrix("crm.item.add.json"),

            {
                entityTypeId:DESTINO_BITRIX.entityTypeId,
                useOriginalUfNames:"Y",
                fields:{
                    categoryId:DESTINO_BITRIX.categoryId,
                    ...fields
                }
            }

        );


        const id = response.data.result?.item?.id;


        if(!id){

            throw new Error(
                response.data.error_description ||
                "No se pudo crear el elemento en Bitrix"
            );

        }


        return id;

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




// ==================================
// EMPRESAS Y CONTACTOS DEL CRM
// ==================================

// tipo: "company" | "contact"

async function llamarBitrix(metodo, datos){

    try{

        const response = await axios.post(urlBitrix(`${metodo}.json`), datos);

        if(response.data.error){
            throw new Error(response.data.error_description || response.data.error);
        }

        return response.data;

    }
    catch(error){

        throw new Error(
            error.response?.data?.error_description ||
            error.response?.data?.error ||
            error.message
        );

    }

}


// Devuelve el ID del primer registro que cumple el filtro, o null

// "900.313.728-1", "0009003137281", 9003137281 -> "9003137281"
function soloDigitos(valor){

    return String(valor ?? "")
        .replace(/\.0+$/, "")
        .replace(/\D/g, "")
        .replace(/^0+/, "");

}


/*
Busca un registro cuyo campo sea EXACTAMENTE el documento indicado
(se comparan solo los dígitos). Devuelve su ID o null.

Se pide a Bitrix con "=" (igual), y además se revisa cada resultado:
si Bitrix devolviera otros registros (filtro aproximado o ignorado),
no se vinculan.
*/

export async function buscarEntidadBitrix(tipo, campo, valor){

    const buscado = soloDigitos(valor);

    if(!buscado){
        return null;
    }


    const { result } = await llamarBitrix(`crm.${tipo}.list`, {
        filter:{ [`=${campo}`]:valor },
        select:[ "ID", campo ],
        order:{ ID:"ASC" }
    });


    const encontrado = (result || []).find(
        r=>soloDigitos(Array.isArray(r[campo]) ? r[campo][0] : r[campo]) === buscado
    );

    return encontrado ? Number(encontrado.ID) : null;

}


// fields en formato de crm.company.add / crm.contact.add
// (TITLE, NAME, PHONE: [{ VALUE, VALUE_TYPE }], UF_CRM_...)

export async function crearEntidadBitrix(tipo, fields){

    console.log(`========== ${tipo.toUpperCase()} ENVIADO BITRIX ==========`);

    console.log(JSON.stringify(fields, null, 2));

    const { result } = await llamarBitrix(`crm.${tipo}.add`, {
        fields,
        params:{ REGISTER_SONET_EVENT:"N" }
    });

    if(!result){
        throw new Error(`No se pudo crear el ${tipo === "company" ? "empresa" : "contacto"} en Bitrix`);
    }

    return Number(result);

}
