import prisma from "../utils/prisma.js";

import {
    crearElementoBitrix,
    obtenerUsuariosBitrix,
    urlElemento
} from "./bitrixService.js";

import { vincularEmpresaYContacto } from "./relacionadosService.js";

import {
    resolverColumnas,
    mapearFila,
    tieneExclusion,
    buscarOpcionLista,
    nombreCampo,
    normalizar,
    limpiar,
    opcionesLista,
    CAMPO_NOMBRE_ASESOR
} from "./mapeoService.js";

import {
    BASES,
    GRUPOS_ASESORES,
    CAMPO_BASE_DATOS,
    CAMPO_ORIGEN
} from "../config/mapeoCampos.js";


function armarElemento(datos, camposBitrix, asesor, base){

    return {

        // Razón Social -> Nombre del elemento
        title:
        datos.razonSocial || `AFILIACIÓN - ${datos.nit}`,

        // Responsable: solo si el asesor tiene ID de Bitrix cargado;
        // si no, Bitrix deja como responsable al dueño del webhook
        ...(asesor.bitrixResponsableId
            ? { assignedById:asesor.bitrixResponsableId }
            : {}),

        ...camposBitrix,

        // Base de carga (CCB-PROPIOS / CCB-MAILING)
        [CAMPO_BASE_DATOS]:
        base,

        [CAMPO_ORIGEN]:
        BASES[base].origen,

        [CAMPO_NOMBRE_ASESOR]:
        asesor.nombre

    };

}




function numeroEntero(valor){

    const numero = parseInt(String(valor).replace(/\D/g, ""), 10);

    return Number.isFinite(numero) ? numero : null;

}




// "Paola Garcia" coincide con "Paola Marcela Garcia Lopez":
// el primer nombre es igual y las demás palabras del nombre
// más corto están todas en el más largo.

function coincideNombre(nombreA, nombreB){

    const [primeroA, ...restoA] = normalizar(nombreA).split(" ");

    const [primeroB, ...restoB] = normalizar(nombreB).split(" ");

    if(!primeroA || primeroA !== primeroB){
        return false;
    }

    const [corto, largo] = restoA.length <= restoB.length
        ? [restoA, restoB]
        : [restoB, restoA];

    return corto.length > 0 && corto.every(palabra=>largo.includes(palabra));

}




// El asesor puede venir como ID ("3") o como nombre.
// En la tabla se guarda primer nombre y primer apellido ("Paola Garcia").
// Devuelve { asesor } o { error }.

function buscarAsesor(valor, asesores){

    const texto = limpiar(valor);

    if(/^\d+$/.test(texto)){
        return { asesor:asesores.find(a=>a.id === Number(texto)) };
    }


    const exacto = asesores.find(a=>normalizar(a.nombre) === normalizar(texto));

    if(exacto){
        return { asesor:exacto };
    }


    const candidatos = asesores.filter(a=>coincideNombre(texto, a.nombre));


    if(candidatos.length > 1){

        return {
            error:`El asesor "${texto}" coincide con varios: ${candidatos.map(a=>a.nombre).join(", ")}`
        };

    }


    return { asesor:candidatos[0] };

}




// Busca un usuario activo de Bitrix por nombre. Devuelve { usuario } o { error }.

async function buscarUsuarioBitrix(nombre){

    let usuarios;

    try{
        usuarios = await obtenerUsuariosBitrix();
    }
    catch(error){
        return { error:error.message };
    }


    const candidatos = usuarios.filter(
        u=>coincideNombre(nombre, `${u.NAME || ""} ${u.LAST_NAME || ""}`)
    );


    if(candidatos.length === 0){
        return { error:`No hay un usuario activo en Bitrix llamado "${nombre}"` };
    }

    if(candidatos.length > 1){

        return {
            error:`"${nombre}" coincide con varios usuarios de Bitrix: ${candidatos.map(u=>`${u.NAME} ${u.LAST_NAME} (${u.ID})`).join(", ")}`
        };

    }


    return { usuario:candidatos[0] };

}




// "Paola Marcela" + "García López" -> "Paola García"

function nombreCorto(usuario){

    const nombre = limpiar(usuario.NAME).split(/\s+/)[0];

    const apellido = limpiar(usuario.LAST_NAME).split(/\s+/)[0];

    return `${nombre} ${apellido}`.trim();

}




/*
Reparto automático entre los asesores de un grupo.
Cada registro va al asesor del grupo con menos empresas creadas
(sumando las dos bases y las cargas anteriores); en empate, el primero
de la lista. Así el reparto queda parejo aunque se suban varias sábanas.
*/

async function crearReparto(grupo, asesores){

    const grupos = GRUPOS_ASESORES;

    if(!grupos[grupo]){

        throw new Error(
            `Seleccione el grupo de asesores: ${Object.keys(grupos).join(" o ")}`
        );

    }


    const ids = grupos[grupo];

    const faltantes = ids.filter(id=>!asesores.some(a=>a.id === id));

    if(faltantes.length){

        throw new Error(
            `Los asesores con ID ${faltantes.join(", ")} del grupo ${grupo} no están registrados o están inactivos (ejecute npm run seed)`
        );

    }


    const conteos = await prisma.empresa.groupBy({
        by:[ "asesorId" ],
        where:{ asesorId:{ in:ids }, estado:"CREADO" },
        _count:{ _all:true }
    });

    const total = new Map(ids.map(id=>[ id, 0 ]));

    for(const c of conteos){
        total.set(c.asesorId, c._count._all);
    }

    // Asignados en esta carga
    const enCarga = new Map(ids.map(id=>[ id, 0 ]));


    return {

        grupo,

        // Asesor al que le toca el siguiente registro
        siguiente(){

            const id = ids.reduce((menor, id)=>total.get(id) < total.get(menor) ? id : menor);

            return asesores.find(a=>a.id === id);

        },

        // Se cuenta solo cuando el registro se creó en Bitrix
        contar(id){

            total.set(id, total.get(id) + 1);

            enCarga.set(id, enCarga.get(id) + 1);

        },

        resumen(){

            return ids.map(id=>({
                asesor:asesores.find(a=>a.id === id).nombre,
                asignados:enCarga.get(id),
                total:total.get(id)
            }));

        }

    };

}




/*
empresas:          filas del archivo tal como vienen (columna -> valor)
asesorPorDefecto:  asesor específico (ID o nombre) para toda la carga
grupo:             grupo de asesores para repartir la carga
                   (si no viene ninguno de los dos, se usa la columna "asesor")
alAvanzar:         se llama después de cada fila con el avance (barra de progreso)
*/

export async function procesarEmpresas(

    nombreArchivo,

    empresas,

    asesorPorDefecto,

    base,

    grupo,

    alAvanzar = ()=>{}

){


    const creados = [];

    const omitidos = [];

    const duplicados = [];

    const errores = [];

    const advertencias = [];



    const columnas = Object.keys(empresas[0] || {});

    const { mapeadas, ignoradas, noMapeadas } = resolverColumnas(columnas);



    const asesores = await prisma.asesor.findMany({
        where:{ activo:true }
    });


    // Reparto automático entre los asesores del grupo elegido
    const reparto = grupo
        ? await crearReparto(grupo, asesores)
        : null;


    // Asesores creados o completados con datos de Bitrix en esta carga
    const asesoresBitrix = [];

    // Asesores sin responsable en Bitrix ya avisados (una advertencia por asesor)
    const avisadosSinResponsable = new Set();



    const carga = await prisma.carga.create({

        data:{

            nombreArchivo,

            base,

            totalRegistros:
            empresas.length

        }

    });




    for(const [index, fila] of empresas.entries()){


        // Fila 1 del archivo son los encabezados
        const numeroFila = index + 2;

        const { datos, camposBitrix, valoresLista } = mapearFila(fila, mapeadas);

        const registro = {
            fila:numeroFila,
            nit:datos.nit || "",
            razonSocial:datos.razonSocial || ""
        };


        try{


            // 1. Identificacion en tramite: no se sube

            if(tieneExclusion(fila, datos)){

                omitidos.push({
                    ...registro,
                    nit:datos.nitOriginal || "",
                    motivo:"Identificación en trámite"
                });

                continue;

            }



            // 2. NIT obligatorio

            if(!datos.nit){

                errores.push({
                    ...registro,
                    motivo:"Registro sin Identificación (NIT)"
                });

                continue;

            }



            // 3. NIT ya cargado anteriormente

            const existe = await prisma.empresa.findUnique({

                where:{ nit:datos.nit },

                include:{ asesor:true }

            });


            if(existe){

                const nombreAsesor =
                    existe.asesor?.nombre || "Sin asesor registrado";

                duplicados.push({
                    ...registro,
                    asesor:nombreAsesor,
                    base:existe.baseDatos || "",
                    mensaje:`El documento ya ha sido cargado - Asesor: ${nombreAsesor}` +
                        (existe.baseDatos ? ` - Base: ${existe.baseDatos}` : "")
                });

                continue;

            }



            // 4. Asesor asignado: reparto del grupo, el asesor específico
            //    elegido al subir o, si no se eligió, la columna de la sábana

            const valorAsesor = reparto
                ? ""
                : limpiar(asesorPorDefecto) || datos.asesor || "";

            let { asesor, error:errorAsesor } = reparto
                ? { asesor:reparto.siguiente() }
                : buscarAsesor(valorAsesor, asesores);


            // No está en la tabla: se busca en Bitrix y se crea el asesor

            if(!asesor && !errorAsesor && valorAsesor && !/^\d+$/.test(valorAsesor)){

                const { usuario, error } = await buscarUsuarioBitrix(valorAsesor);


                if(usuario){

                    const { _max } = await prisma.asesor.aggregate({ _max:{ id:true } });

                    asesor = await prisma.asesor.create({
                        data:{
                            id:(_max.id || 0) + 1,
                            nombre:nombreCorto(usuario),
                            bitrixResponsableId:Number(usuario.ID)
                        }
                    });

                    asesores.push(asesor);

                    asesoresBitrix.push({
                        asesor:asesor.nombre,
                        bitrixResponsableId:asesor.bitrixResponsableId,
                        accion:"Creado desde Bitrix"
                    });

                }
                else{

                    errorAsesor =
                        `El asesor "${valorAsesor}" no está registrado. ${error}`;

                }

            }


            if(!asesor){

                errores.push({
                    ...registro,
                    motivo: errorAsesor || (valorAsesor
                        ? `El asesor "${valorAsesor}" no está registrado`
                        : "Registro sin asesor asignado")
                });

                continue;

            }




            // Asesor sin ID de Bitrix: se busca por nombre y se guarda el ID

            if(!asesor.bitrixResponsableId && !avisadosSinResponsable.has(asesor.id)){

                const { usuario, error } = await buscarUsuarioBitrix(asesor.nombre);


                if(usuario){

                    const actualizado = await prisma.asesor.update({
                        where:{ id:asesor.id },
                        data:{ bitrixResponsableId:Number(usuario.ID) }
                    });

                    asesores[asesores.indexOf(asesor)] = actualizado;

                    asesor = actualizado;

                    asesoresBitrix.push({
                        asesor:asesor.nombre,
                        bitrixResponsableId:asesor.bitrixResponsableId,
                        accion:"ID de Bitrix asignado"
                    });

                }
                else{

                    avisadosSinResponsable.add(asesor.id);

                    advertencias.push({
                        ...registro,
                        campo:"Responsable",
                        valor:asesor.nombre,
                        motivo:`${error}. Sus negociaciones quedan a nombre del dueño del webhook`
                    });

                }

            }




            // 5. Campos de lista: texto -> ID de la opcion en Bitrix

            for(const [codigo, valor] of Object.entries(valoresLista)){

                const id = buscarOpcionLista(valor, opcionesLista(codigo));

                if(id){

                    camposBitrix[codigo] = id;

                }
                else{

                    advertencias.push({
                        ...registro,
                        campo:nombreCampo(codigo),
                        valor,
                        motivo:"No existe esa opción en la lista de Bitrix; el campo se dejó vacío"
                    });

                }

            }



            // 6. Empresa y contacto (representante legal) en Bitrix.
            //    Si falla algo queda como advertencia y se sigue con el SPA.

            const relacionados = await vincularEmpresaYContacto(datos, asesor);

            for(const aviso of relacionados.advertencias){
                advertencias.push({ ...registro, ...aviso });
            }



            // 7. Crear elemento en el SPA, vinculado a la empresa y al contacto

            const bitrixId = await crearElementoBitrix({

                ...armarElemento(datos, camposBitrix, asesor, base),

                ...(relacionados.companyId
                    ? { companyId:relacionados.companyId }
                    : {}),

                ...(relacionados.contactId
                    ? { contactIds:[ relacionados.contactId ] }
                    : {})

            });



            // 8. Guardar localmente solo si Bitrix la creo

            await prisma.empresa.create({

                data:{

                    nit:datos.nit,

                    razonSocial:datos.razonSocial || "",

                    direccion:datos.direccion,

                    barrio:datos.barrio,

                    localidad:datos.localidad || datos.ciudad,

                    celular1:datos.celular,

                    telefono:datos.telefono1,

                    celular2:datos.telefono2,

                    celular3:datos.telefono3,

                    email:datos.email,

                    codigoCiiu:datos.codigoCiiu,

                    // Base en la que se cargó: CCB-PROPIOS / CCB-MAILING
                    baseDatos:base,

                    representanteLegal:datos.representanteLegal,

                    trabajadores:
                    datos.trabajadores ? numeroEntero(datos.trabajadores) : null,

                    asesorId:asesor.id,

                    estado:"CREADO",

                    bitrixId:String(bitrixId),

                    fechaBitrix:new Date()

                }

            });


            reparto?.contar(asesor.id);


            creados.push({
                ...registro,
                asesor:asesor.nombre,
                bitrixId:String(bitrixId),
                enlace:urlElemento(bitrixId),
                empresa:relacionados.empresa || "No creada",
                contacto:relacionados.contacto || "No creado"
            });


        }
        catch(error){

            console.error(
                "ERROR EMPRESA",
                error.message
            );

            errores.push({
                ...registro,
                motivo:error.message
            });

        }
        finally{

            // También corre en los "continue" (omitidos, duplicados, errores)
            alAvanzar({
                procesados:index + 1,
                creados:creados.length,
                duplicados:duplicados.length,
                omitidos:omitidos.length,
                errores:errores.length
            });

        }

    }




    await prisma.carga.update({

        where:{ id:carga.id },

        data:{

            creados:creados.length,

            omitidos:omitidos.length,

            duplicados:duplicados.length,

            errores:errores.length

        }

    });




    return {

        cargaId:carga.id,

        base,

        grupo:reparto?.grupo || null,

        reparto:reparto?.resumen() || [],

        total:empresas.length,

        resumen:{

            creados:creados.length,

            omitidos:omitidos.length,

            duplicados:duplicados.length,

            errores:errores.length

        },

        creados,

        omitidos,

        duplicados,

        errores,

        advertencias,

        asesoresBitrix,

        columnas:{

            mapeadas:Object.entries(mapeadas).map(
                ([columna, destino])=>({
                    columna,
                    campo:destino.clave,
                    bitrix:destino.bitrix
                })
            ),

            ignoradas,

            noMapeadas

        }

    };

}
