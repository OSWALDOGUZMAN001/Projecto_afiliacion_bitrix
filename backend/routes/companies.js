import { procesarEmpresas, gruposDisponibles } from "../src/services/uploadService.js";
import prisma from "../src/utils/prisma.js";
import { BASES } from "../src/config/mapeoCampos.js";
import {
    idValido,
    cargaEnCurso,
    iniciarProgreso,
    actualizarProgreso,
    terminarProgreso,
    obtenerProgreso,
    obtenerResultado,
    pedirCancelacion,
    debeCancelar
} from "../src/services/progresoService.js";


export default async function companiesRoutes(app){


    // Resumen de la ultima carga + total historico de empresas creadas.
    // ?base=CCB-PROPIOS filtra por base; sin base, todas.

    app.get("/resumen", async(request)=>{

        const base = BASES[request.query.base] ? request.query.base : undefined;


        const [ultimaCarga, totalCreadas] = await Promise.all([

            prisma.carga.findFirst({
                where:{ base },
                orderBy:{ id:"desc" }
            }),

            prisma.empresa.count({
                where:{ estado:"CREADO", baseDatos:base }
            })

        ]);

        return { ultimaCarga, totalCreadas };

    });



    // Grupos de asesores para el reparto automático

    app.get("/grupos", async()=>{

        const grupos = gruposDisponibles();

        const ids = Object.values(grupos).flat();

        const asesores = await prisma.asesor.findMany({
            where:{ id:{ in:ids } }
        });

        return {
            grupos:Object.entries(grupos).map(([nombre, miembros])=>({
                nombre,
                asesores:miembros.map(
                    id=>asesores.find(a=>a.id === id)?.nombre || `ID ${id} (no registrado)`
                )
            }))
        };

    });



    // ==================================
    // CARGA EN SEGUNDO PLANO
    // ==================================


    // Carga que se está procesando (para retomar el avance al abrir la página)

    app.get("/en-curso", async()=>{

        return cargaEnCurso() || { enCurso:false };

    });



    // Avance de una carga (sin el detalle de filas)

    app.get("/progreso/:id", async(request)=>{

        const progreso = idValido(request.params.id)
            ? obtenerProgreso(request.params.id)
            : null;

        return progreso || { encontrado:false };

    });



    // Resultado completo de una carga terminada

    app.get("/progreso/:id/resultado", async(request, reply)=>{

        const id = request.params.id;

        const progreso = idValido(id) ? obtenerProgreso(id) : null;


        if(!progreso){
            return reply.code(404).send({ success:false, error:"La carga ya no está disponible" });
        }

        if(!progreso.terminado){
            return reply.code(409).send({ success:false, error:"La carga todavía está en proceso" });
        }

        if(progreso.error){
            return { success:false, error:progreso.error };
        }

        return { success:true, resultado:obtenerResultado(id) };

    });



    // Detener una carga: termina la fila actual y para; lo creado se conserva

    app.post("/progreso/:id/cancelar", async(request)=>{

        const ok = idValido(request.params.id) && pedirCancelacion(request.params.id);

        return { success:ok };

    });



    /*
    Iniciar una carga.
    Filas en formato compacto { columnas:[...], filas:[[...], ...] }
    (más liviano para archivos grandes) o como lista de objetos en "empresas".
    Con idProgreso la carga sigue en segundo plano y se responde de inmediato;
    sin él, se espera a que termine (como antes).
    */

    app.post("/", async(request)=>{

        const {
            nombreArchivo,
            asesorId,
            base,
            grupo,
            columnas,
            filas
        } = request.body || {};


        const idProgreso = idValido(request.body?.idProgreso)
            ? request.body.idProgreso
            : null;


        const empresas = Array.isArray(columnas) && Array.isArray(filas)
            ? filas.map(valores=>Object.fromEntries(
                columnas.map((columna, i)=>[ columna, valores[i] ?? "" ])
            ))
            : request.body?.empresas;



        if(!BASES[base]){

            return {
                success:false,
                error:`Base de carga no válida. Use: ${Object.keys(BASES).join(" o ")}`
            };

        }


        if(!Array.isArray(empresas) || empresas.length === 0){

            return {
                success:false,
                error:"El archivo no tiene registros"
            };

        }



        const procesar = (alAvanzar, cancelar)=>procesarEmpresas(
            nombreArchivo,
            empresas,
            asesorId,
            base,
            grupo,
            alAvanzar,
            cancelar
        );



        // ----- Sin idProgreso: se espera el resultado -----

        if(!idProgreso){

            try{
                return { success:true, resultado:await procesar() };
            }
            catch(error){
                console.error(error);
                return { success:false, error:error.message };
            }

        }



        // ----- Con idProgreso: en segundo plano, una carga a la vez -----

        const enCurso = cargaEnCurso();

        if(enCurso){

            return {
                success:false,
                error:`Ya hay una carga en proceso (${enCurso.base}, "${enCurso.nombreArchivo}": ` +
                    `${enCurso.procesados} de ${enCurso.total}). Espere a que termine o deténgala.`,
                enCurso
            };

        }


        iniciarProgreso(idProgreso, {
            total:empresas.length,
            base,
            nombreArchivo
        });


        procesar(
            avance=>actualizarProgreso(idProgreso, avance),
            ()=>debeCancelar(idProgreso)
        )
            .then(resultado=>terminarProgreso(idProgreso, { resultado }))
            .catch(error=>{
                console.error(error);
                terminarProgreso(idProgreso, { error:error.message });
            });


        return { success:true, enProceso:true, idProgreso };

    });


}
