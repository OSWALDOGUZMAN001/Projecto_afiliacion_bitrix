import { readFileSync } from "node:fs";

import {
    EMPRESA,
    CONTACTO,
    CARGO_CONTACTO
} from "../config/mapeoRelacionados.js";

import {
    buscarEntidadBitrix,
    crearEntidadBitrix
} from "./bitrixService.js";

import {
    convertirValor,
    buscarOpcionLista
} from "./mapeoService.js";


// Campos de Contactos y Empresas en Bitrix, con las opciones de las listas
const CAMPOS_RELACIONADOS = JSON.parse(
    readFileSync(
        new URL("../config/camposRelacionados.json", import.meta.url),
        "utf-8"
    )
);


function camposDe(config){

    const campos = new Map(
        CAMPOS_RELACIONADOS[config.entidad].map(c=>[c.codigo, c])
    );


    // Validar al arrancar que el mapeo use campos reales
    for(const codigo of [
        ...Object.values(config.campos),
        ...Object.keys(config.fijos),
        config.asesor
    ]){

        if(!campos.has(codigo)){

            throw new Error(
                `El campo ${codigo} no existe en ${config.entidad} (camposRelacionados.json)`
            );

        }

    }

    return campos;

}


const CAMPOS_EMPRESA = camposDe(EMPRESA);

const CAMPOS_CONTACTO = camposDe(CONTACTO);




// Arma los campos UF_ de la entidad a partir de los datos de la fila.
// Los campos de lista se traducen al ID de la opcion.

function camposPersonalizados(config, campos, datos, asesor, aviso){

    const fields = { ...config.fijos };


    for(const [clave, codigo] of Object.entries(config.campos)){

        const valor = datos[clave];

        if(!valor){
            continue;
        }


        const campo = campos.get(codigo);


        if(campo.tipo === "enumeration"){

            const id = buscarOpcionLista(valor, campo.opciones || []);

            if(id){
                fields[codigo] = id;
            }
            else{
                aviso(campo.nombre, valor, "No existe esa opción en la lista de Bitrix; el campo se dejó vacío");
            }

            continue;

        }


        const convertido = convertirValor(String(valor), campo.tipo);

        if(convertido !== null){
            fields[codigo] = convertido;
        }

    }


    fields[config.asesor] = asesor.nombre;

    return fields;

}




// "Juan Carlos Pérez Gómez" -> NAME "Juan Carlos", LAST_NAME "Pérez Gómez"
// 3 palabras: 1 nombre + 2 apellidos. 2 palabras: 1 + 1.

function separarNombre(nombreCompleto){

    const palabras = nombreCompleto.trim().split(/\s+/);

    if(palabras.length === 1){
        return { NAME:palabras[0], LAST_NAME:"" };
    }

    const cantidadNombres = palabras.length >= 4 ? 2 : 1;

    return {
        NAME:palabras.slice(0, cantidadNombres).join(" "),
        LAST_NAME:palabras.slice(cantidadNombres).join(" ")
    };

}


function multicampo(valor){

    return valor ? [ { VALUE:valor, VALUE_TYPE:"WORK" } ] : undefined;

}


function sinVacios(objeto){

    return Object.fromEntries(
        Object.entries(objeto).filter(([, v])=>v !== undefined && v !== null && v !== "")
    );

}




/*
Crea (o reutiliza si ya existe) la Empresa y el Contacto del
representante legal en Bitrix, para vincularlos al elemento del SPA.

Nunca detiene la carga: si algo falta o falla queda en advertencias.

Devuelve { companyId, contactId, empresa, contacto, advertencias }
empresa / contacto: "Creada" | "Existente" | "Creado" | "Existente" | "" (no se pudo)
*/

export async function vincularEmpresaYContacto(datos, asesor){

    const advertencias = [];

    const aviso = (campo, valor, motivo)=>advertencias.push({ campo, valor, motivo });

    const resultado = {
        companyId:null,
        contactId:null,
        empresa:"",
        contacto:""
    };

    const responsable = asesor.bitrixResponsableId
        ? { ASSIGNED_BY_ID:asesor.bitrixResponsableId }
        : {};



    // ===== EMPRESA (por NIT) =====

    try{

        resultado.companyId = await buscarEntidadBitrix("company", {
            [EMPRESA.campos.nit]:datos.nit
        });


        if(resultado.companyId){

            resultado.empresa = "Existente";

        }
        else{

            resultado.companyId = await crearEntidadBitrix("company", sinVacios({

                TITLE:datos.razonSocial || `NIT ${datos.nit}`,

                PHONE:multicampo(datos.telefono1 || datos.celular),

                EMAIL:multicampo(datos.email),

                ADDRESS:datos.direccion,

                ...responsable,

                ...camposPersonalizados(EMPRESA, CAMPOS_EMPRESA, datos, asesor, aviso)

            }));

            resultado.empresa = "Creada";

        }

    }
    catch(error){

        aviso("Empresa", datos.nit, `No se pudo crear la empresa en Bitrix: ${error.message}`);

    }



    // ===== CONTACTO (representante legal, por número de documento) =====

    const faltantes = [
        [ "representanteLegal", "Representante legal" ],
        [ "documentoRepLegal", "Documento del representante legal" ]
    ].filter(([clave])=>!datos[clave]);


    if(faltantes.length){

        aviso(
            "Contacto",
            datos.representanteLegal || "",
            `La sábana no trae ${faltantes.map(([, n])=>n).join(" ni ")}; no se creó el contacto`
        );

        return { ...resultado, advertencias };

    }


    for(const [clave, nombre] of [ [ "celular", "Celular" ], [ "email", "Correo" ] ]){

        if(!datos[clave] && !(clave === "celular" && datos.telefono1)){
            aviso("Contacto", datos.representanteLegal, `La sábana no trae ${nombre} del representante legal`);
        }

    }


    try{

        const documento = convertirValor(
            datos.documentoRepLegal,
            CAMPOS_CONTACTO.get(CONTACTO.campos.documentoRepLegal).tipo
        ) ?? datos.documentoRepLegal;


        resultado.contactId = await buscarEntidadBitrix("contact", {
            [CONTACTO.campos.documentoRepLegal]:documento
        });


        if(resultado.contactId){

            resultado.contacto = "Existente";

        }
        else{

            resultado.contactId = await crearEntidadBitrix("contact", sinVacios({

                ...separarNombre(datos.representanteLegal),

                POST:CARGO_CONTACTO,

                PHONE:multicampo(datos.celular || datos.telefono1),

                EMAIL:multicampo(datos.email),

                COMPANY_ID:resultado.companyId,

                ...responsable,

                ...camposPersonalizados(CONTACTO, CAMPOS_CONTACTO, datos, asesor, aviso)

            }));

            resultado.contacto = "Creado";

        }

    }
    catch(error){

        aviso("Contacto", datos.representanteLegal, `No se pudo crear el contacto en Bitrix: ${error.message}`);

    }


    return { ...resultado, advertencias };

}
